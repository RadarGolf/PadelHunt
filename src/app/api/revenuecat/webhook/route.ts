import { timingSafeEqual } from "node:crypto";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * RevenueCat tells us about Hunter Pro purchases, renewals, cancellations and expiries here.
 * Set the webhook's Authorization header in RevenueCat to the value of REVENUECAT_WEBHOOK_AUTH.
 * The app logs players in to RevenueCat with their PadelHunt user id, so app_user_id is that id.
 */
function authorised(header: string | null, secret: string) {
  if (!header) return false;
  const a = Buffer.from(header.replace(/^Bearer\s+/i, ""));
  const b = Buffer.from(secret.replace(/^Bearer\s+/i, ""));
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function POST(request: Request) {
  const secret = process.env.REVENUECAT_WEBHOOK_AUTH;
  if (!secret) return new Response("Hunter Pro purchases are not set up", { status: 503 });
  if (!authorised(request.headers.get("authorization"), secret)) return new Response("Not allowed", { status: 401 });

  let body: { event?: Record<string, unknown> };
  try {
    body = await request.json();
  } catch {
    return new Response("Bad JSON", { status: 400 });
  }
  const event = body?.event;
  if (!event || typeof event !== "object" || typeof event.id !== "string") {
    return new Response("No event", { status: 400 });
  }

  const supabase = createAdminClient();
  const { data, error } = await supabase.rpc("apply_pro_event", { event: event as never });
  if (error) {
    console.error("RevenueCat webhook failed", event.type, error.message);
    return new Response("Try again", { status: 500 });
  }
  return Response.json({ received: true, ...((data as object | null) ?? {}) });
}
