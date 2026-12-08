import { updateTag } from "next/cache";
import { CLUBS_TAG } from "@/lib/data/clubs";
import { isBilling, isPlanTier } from "@/lib/club-join";
import { getSubscription, planStatus, verifyWebhook, type StripeSubscription } from "@/lib/stripe";
import { createAdminClient } from "@/lib/supabase/admin";

type Event = {
  type: string;
  data: { object: { subscription?: string; customer?: string; id?: string; status?: string; metadata?: Record<string, string> } };
};

/** Records a subscription's state against its club. Club, plan and billing ride in Stripe metadata. */
async function apply(sub: StripeSubscription) {
  const clubId = Number(sub.metadata?.club_id);
  const tier = sub.metadata?.tier;
  const billing = sub.metadata?.billing;
  if (!Number.isInteger(clubId) || !isPlanTier(tier) || !isBilling(billing)) return;
  const end = sub.current_period_end ?? sub.items?.data?.[0]?.current_period_end;
  const supabase = createAdminClient();
  const { error } = await supabase.rpc("apply_stripe_subscription", {
    target_club: clubId,
    plan_tier: tier,
    plan_billing: billing,
    new_status: planStatus(sub.status),
    customer_id: sub.customer,
    subscription_id: sub.id,
    period_end: end ? new Date(end * 1000).toISOString() : undefined,
  });
  if (error) throw new Error(error.message);
  updateTag(CLUBS_TAG);
}

export async function POST(request: Request) {
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!secret) return new Response("Stripe is not set up", { status: 503 });
  const payload = await request.text();
  const event = verifyWebhook<Event>(payload, request.headers.get("stripe-signature"), secret);
  if (!event) return new Response("Bad signature", { status: 400 });

  try {
    const obj = event.data.object;
    if (event.type === "checkout.session.completed" && obj.subscription) {
      await apply(await getSubscription(obj.subscription));
    } else if (event.type.startsWith("customer.subscription.") && obj.id) {
      // Fetch it fresh so events arriving out of order can't roll a club back.
      await apply(await getSubscription(obj.id));
    }
  } catch (e) {
    console.error("Stripe webhook failed", event.type, e);
    return new Response("Try again", { status: 500 });
  }
  return Response.json({ received: true });
}
