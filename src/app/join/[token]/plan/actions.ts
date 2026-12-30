"use server";

import { redirect } from "next/navigation";
import { isBilling, isInviteToken, isPlanTier } from "@/lib/club-join";
import { getInvite, getPlanPrices } from "@/lib/club-join-data";
import { publicEnv } from "@/lib/env";
import { friendlyError } from "@/lib/forms";
import { createCheckout, stripeConfigured } from "@/lib/stripe";
import { createClient } from "@/lib/supabase/server";

export type PlanState = { error?: string; waiting?: boolean };

/** Saves the chosen plan, then hands over to Stripe Checkout. Back to the live page once paid. */
export async function choosePlan(_prev: PlanState, formData: FormData): Promise<PlanState> {
  const token = String(formData.get("token") ?? "");
  const flagship = formData.get("flagship") === "1";
  const tier = flagship ? "gold" : formData.get("tier");
  const billing = flagship ? "year" : formData.get("billing");
  if (!isInviteToken(token) || !isPlanTier(tier) || !isBilling(billing)) return { error: "Pick a plan." };
  const invite = await getInvite(token);
  if (!invite?.member) return { error: "Claim the club first." };
  if (flagship && !invite.flagship) return { error: "This offer isn't available on this link." };
  const supabase = await createClient();
  const { data: chosen, error } = flagship
    ? await supabase.rpc("choose_flagship_plan", { token })
    : await supabase.rpc("choose_club_plan", { target_club: invite.club.id, plan_tier: tier, plan_billing: billing, contract_agreed: formData.get("contract") === "1" });
  if (error) return { error: friendlyError(error, "We couldn't save your plan. Please try again.") };
  if (!stripeConfigured()) return { waiting: true };

  const [{ data: user }, prices, { data: sub }] = await Promise.all([
    supabase.auth.getUser(),
    getPlanPrices(supabase),
    supabase.from("club_subscriptions").select("stripe_customer_id").eq("club_id", invite.club.id).maybeSingle(),
  ]);
  const site = publicEnv.NEXT_PUBLIC_SITE_URL;
  let url: string;
  try {
    url = await createCheckout({
      clubId: invite.club.id,
      clubName: invite.club.name,
      tier,
      billing,
      prices,
      foundingOpen: Boolean((chosen as { founding?: boolean } | null)?.founding),
      flagship,
      email: user.user?.email ?? invite.email,
      customerId: sub?.stripe_customer_id,
      successUrl: `${site}/manage/${invite.club.slug}/live?paid=1`,
      cancelUrl: `${site}/join/${token}/plan`,
    });
  } catch (e) {
    console.error("Stripe checkout failed", e);
    return { error: "We couldn't open the payment page. Please try again in a minute." };
  }
  redirect(url);
}
