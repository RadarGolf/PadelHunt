import "server-only";
import { isBilling, isPlanTier } from "@/lib/club-join";
import { periodEnd, planStatus, type StripeSubscription } from "@/lib/stripe";
import { createAdminClient } from "@/lib/supabase/admin";

const iso = (seconds?: number | null) => (seconds ? new Date(seconds * 1000).toISOString() : undefined);

/** Records a subscription's state against its club. Club, plan and billing ride in Stripe metadata. */
export async function recordSubscription(sub: StripeSubscription): Promise<boolean> {
  const clubId = Number(sub.metadata?.club_id);
  const tier = sub.metadata?.tier;
  const billing = sub.metadata?.billing;
  if (!Number.isInteger(clubId) || !isPlanTier(tier) || !isBilling(billing)) return false;
  const end = periodEnd(sub);
  const { error } = await createAdminClient().rpc("apply_stripe_subscription", {
    target_club: clubId,
    plan_tier: tier,
    plan_billing: billing,
    new_status: planStatus(sub.status),
    customer_id: sub.customer,
    subscription_id: sub.id,
    period_end: iso(end),
    plan_started: iso(sub.start_date),
    plan_ends: iso(sub.cancel_at ?? (sub.cancel_at_period_end ? end : null)),
  });
  if (error) throw new Error(error.message);
  return true;
}
