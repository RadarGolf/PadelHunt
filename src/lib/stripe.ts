import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { FLAGSHIP_FREE_DAYS, quote, type Billing, type PlanPrices, type PlanTier } from "@/lib/club-join";

/**
 * Club payments through Stripe Checkout, without the Stripe SDK (a few form-encoded calls).
 * Nothing here runs until STRIPE_SECRET_KEY and STRIPE_WEBHOOK_SECRET are set; until then the
 * plan page tells clubs we'll be in touch, and staff can set plans by hand in Admin > Club invites.
 *
 * Prices come from the admin settings, so no products or prices need setting up in Stripe.
 * The founding deal: the subscription is at full price, and a one-off coupon takes the first
 * payment down to 30% off.
 * Founding Flagship: Gold yearly at full price with a free first year (a Stripe trial). The card is
 * saved now and nothing is taken until the year is up.
 */

export function stripeConfigured(): boolean {
  return Boolean(process.env.STRIPE_SECRET_KEY && process.env.STRIPE_WEBHOOK_SECRET);
}

type Params = Record<string, string | number | boolean | undefined>;

/** Stripe's API takes form-encoded bodies with bracketed keys, e.g. line_items[0][price]. */
export function formEncode(params: Params): string {
  return Object.entries(params)
    .filter(([, v]) => v !== undefined)
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`)
    .join("&");
}

async function stripe<T>(method: "GET" | "POST", path: string, params: Params = {}): Promise<T> {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) throw new Error("Stripe is not set up");
  const body = formEncode(params);
  const res = await fetch(`https://api.stripe.com/v1/${path}${method === "GET" && body ? `?${body}` : ""}`, {
    method,
    headers: {
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/x-www-form-urlencoded",
      "Stripe-Version": "2025-03-31.basil",
    },
    body: method === "POST" ? body : undefined,
    cache: "no-store",
  });
  const json = (await res.json()) as T & { error?: { message?: string; code?: string } };
  if (!res.ok) {
    const err = new Error(json.error?.message ?? `Stripe error ${res.status}`) as Error & { code?: string };
    err.code = json.error?.code;
    throw err;
  }
  return json;
}

/** A one-off coupon for the first founding payment, made the first time it's needed. */
async function foundingCoupon(amountOffPence: number): Promise<string> {
  const id = `padelhunt-founding-y1-30-${amountOffPence}`;
  try {
    await stripe("GET", `coupons/${id}`);
  } catch {
    await stripe("POST", "coupons", {
      id,
      amount_off: amountOffPence,
      currency: "gbp",
      duration: "once",
      name: "Founding club: 30% off your first year",
    });
  }
  return id;
}

export async function createCheckout(input: {
  clubId: number;
  clubName: string;
  tier: PlanTier;
  billing: Billing;
  prices: PlanPrices;
  foundingOpen: boolean;
  /** Founding Flagship: forces Gold yearly with a free first year. */
  flagship?: boolean;
  email: string;
  customerId?: string | null;
  successUrl: string;
  cancelUrl: string;
}): Promise<string> {
  const flagship = Boolean(input.flagship);
  const tier: PlanTier = flagship ? "gold" : input.tier;
  const billing: Billing = flagship ? "year" : input.billing;
  const q = quote(tier, billing, input.prices, flagship ? false : input.foundingOpen);
  const meta = { club_id: String(input.clubId), tier, billing, founding: String(q.founding), flagship: String(flagship) };
  const params: Params = {
    mode: "subscription",
    success_url: input.successUrl,
    cancel_url: input.cancelUrl,
    client_reference_id: String(input.clubId),
    "line_items[0][quantity]": 1,
    "line_items[0][price_data][currency]": "gbp",
    "line_items[0][price_data][unit_amount]": q.renews,
    "line_items[0][price_data][recurring][interval]": billing,
    "line_items[0][price_data][product_data][name]": `PadelHunt ${tier === "gold" ? "Gold" : "Basic"} · ${input.clubName}`,
    billing_address_collection: "auto",
    "tax_id_collection[enabled]": true,
    allow_promotion_codes: q.founding || flagship ? undefined : true,
  };
  for (const [k, v] of Object.entries(meta)) {
    params[`metadata[${k}]`] = v;
    params[`subscription_data[metadata][${k}]`] = v;
  }
  if (input.customerId) params.customer = input.customerId;
  else params.customer_email = input.email;
  if (flagship) {
    params["subscription_data[trial_period_days]"] = FLAGSHIP_FREE_DAYS;
    params.payment_method_collection = "always";
  } else if (q.founding && q.renews > q.today) params["discounts[0][coupon]"] = await foundingCoupon(q.renews - q.today);
  const session = await stripe<{ url: string }>("POST", "checkout/sessions", params);
  return session.url;
}

/** Stripe's own page for invoices, card changes and cancelling. */
export async function createBillingPortal(customerId: string, returnUrl: string): Promise<string> {
  const s = await stripe<{ url: string }>("POST", "billing_portal/sessions", { customer: customerId, return_url: returnUrl });
  return s.url;
}

export type StripeSubscription = {
  id: string;
  customer: string;
  status: string;
  metadata: Record<string, string>;
  current_period_end?: number;
  items?: { data?: { current_period_end?: number }[] };
};

export function getSubscription(id: string) {
  return stripe<StripeSubscription>("GET", `subscriptions/${encodeURIComponent(id)}`);
}

/** Our plan status from Stripe's subscription status. */
export function planStatus(stripeStatus: string): "active" | "past_due" | "cancelled" | "pending" {
  if (stripeStatus === "active" || stripeStatus === "trialing") return "active";
  if (stripeStatus === "past_due" || stripeStatus === "unpaid") return "past_due";
  if (stripeStatus === "canceled" || stripeStatus === "incomplete_expired" || stripeStatus === "paused") return "cancelled";
  return "pending";
}

/**
 * Checks the Stripe-Signature header (HMAC-SHA256 of "timestamp.payload"), allowing five minutes
 * of clock difference. Returns the parsed event, or null if it isn't genuinely from Stripe.
 */
export function verifyWebhook<T = unknown>(
  payload: string,
  header: string | null,
  secret: string,
  nowSeconds = Math.floor(Date.now() / 1000),
): T | null {
  if (!header || !secret) return null;
  const parts = header.split(",").map((p) => p.split("=") as [string, string]);
  const t = Number(parts.find(([k]) => k === "t")?.[1]);
  const sigs = parts.filter(([k]) => k === "v1").map(([, v]) => v);
  if (!Number.isFinite(t) || !sigs.length || Math.abs(nowSeconds - t) > 300) return null;
  const expected = createHmac("sha256", secret).update(`${t}.${payload}`, "utf8").digest();
  const ok = sigs.some((s) => {
    const given = Buffer.from(s, "hex");
    return given.length === expected.length && timingSafeEqual(given, expected);
  });
  if (!ok) return null;
  try {
    return JSON.parse(payload) as T;
  } catch {
    return null;
  }
}
