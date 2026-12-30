import { updateTag } from "next/cache";
import { CLUBS_TAG } from "@/lib/data/clubs";
import { recordSubscription } from "@/lib/club-plan";
import { getSubscription, verifyWebhook, type StripeSubscription } from "@/lib/stripe";

type Event = {
  type: string;
  data: { object: { subscription?: string; customer?: string; id?: string; status?: string; metadata?: Record<string, string> } };
};

async function apply(sub: StripeSubscription) {
  if (await recordSubscription(sub)) updateTag(CLUBS_TAG);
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
