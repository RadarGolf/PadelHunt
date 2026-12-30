import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { addMonths, contractYearEnd, FLAGSHIP_FREE_DAYS, FOUNDING_FREE_MONTHS, gbp, quote, type Billing, type PlanPrices, type PlanTier } from "@/lib/club-join";

/**
 * Club payments through Stripe Checkout, without the Stripe SDK (a few form-encoded calls).
 * Nothing here runs until STRIPE_SECRET_KEY and STRIPE_WEBHOOK_SECRET are set; until then the
 * plan page tells clubs we'll be in touch, and staff can set plans by hand in Admin > Club invites.
 *
 * Prices come from the admin settings, so no products or prices need setting up in Stripe.
 * The founding deal: the subscription is at full price and a coupon does the rest. Paid yearly, it
 * halves the first payment; paid monthly, it makes the first 3 payments free. Either way the card is
 * saved at sign-up, so later payments are taken without the club doing anything. It's a 12-month
 * contract, so these clubs get a billing page without a cancel button and stop the renewal from their
 * dashboard instead (setRenewal).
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

/** The founding coupon for a way of paying, made the first time it's needed. */
async function foundingCoupon(billing: Billing, amountOffPence: number): Promise<string> {
  const coupon: Params =
    billing === "year"
      ? {
          id: `padelhunt-founding-half-year-${amountOffPence}`,
          amount_off: amountOffPence,
          currency: "gbp",
          duration: "once",
          name: "Founding club: first year half price",
        }
      : {
          id: `padelhunt-founding-${FOUNDING_FREE_MONTHS}-months-free`,
          percent_off: 100,
          duration: "repeating",
          duration_in_months: FOUNDING_FREE_MONTHS,
          name: `Founding club: ${FOUNDING_FREE_MONTHS} months free`,
        };
  try {
    await stripe("GET", `coupons/${coupon.id}`);
  } catch {
    await stripe("POST", "coupons", coupon);
  }
  return String(coupon.id);
}

/** The contract in one line, shown by the pay button on Stripe's page. */
export function contractNote(billing: Billing, q: { today: number; renews: number }, now: Date): string {
  const on = (d: Date) =>
    d.toLocaleDateString("en-GB", { timeZone: "Europe/London", day: "numeric", month: "long", year: "numeric" });
  const end = on(addMonths(now, 12));
  return billing === "year"
    ? `This is a 12-month contract. You pay ${gbp(q.today)} today. It renews on ${end} at ${gbp(q.renews)} a year unless you stop it before then.`
    : `This is a 12-month contract. Your first ${FOUNDING_FREE_MONTHS} months are free, then ${gbp(q.renews)} is taken from your card every month from ${on(addMonths(now, FOUNDING_FREE_MONTHS))}. It renews for another 12 months on ${end} unless you stop it before then.`;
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
  // The card is always taken, also when nothing is due today.
  params.payment_method_collection = "always";
  if (flagship) {
    params["subscription_data[trial_period_days]"] = FLAGSHIP_FREE_DAYS;
  } else if (q.founding) {
    params["discounts[0][coupon]"] = await foundingCoupon(billing, q.renews - q.today);
    params["custom_text[submit][message]"] = contractNote(billing, q, new Date());
  }
  const session = await stripe<{ url: string }>("POST", "checkout/sessions", params);
  return session.url;
}

/** A billing page for clubs on a contract: invoices and card changes, but no cancel button. */
async function contractPortal(): Promise<string> {
  const { data } = await stripe<{ data: { id: string; metadata?: Record<string, string> }[] }>(
    "GET",
    "billing_portal/configurations",
    { active: true, limit: 100 },
  );
  const found = data.find((c) => c.metadata?.padelhunt === "contract");
  if (found) return found.id;
  const made = await stripe<{ id: string }>("POST", "billing_portal/configurations", {
    "metadata[padelhunt]": "contract",
    "features[invoice_history][enabled]": true,
    "features[payment_method_update][enabled]": true,
    "features[subscription_cancel][enabled]": false,
    "features[subscription_update][enabled]": false,
  });
  return made.id;
}

/** Stripe's own page for invoices and card changes, and for cancelling when there's no contract. */
export async function createBillingPortal(customerId: string, returnUrl: string, contract: boolean): Promise<string> {
  const s = await stripe<{ url: string }>("POST", "billing_portal/sessions", {
    customer: customerId,
    return_url: returnUrl,
    configuration: contract ? await contractPortal() : undefined,
  });
  return s.url;
}

export type StripeSubscription = {
  id: string;
  customer: string;
  status: string;
  metadata: Record<string, string>;
  start_date?: number;
  cancel_at?: number | null;
  cancel_at_period_end?: boolean;
  current_period_end?: number;
  items?: { data?: { current_period_end?: number }[] };
};

export function getSubscription(id: string) {
  return stripe<StripeSubscription>("GET", `subscriptions/${encodeURIComponent(id)}`);
}

/** When the time already paid for runs out. */
export function periodEnd(sub: StripeSubscription): number | undefined {
  return sub.current_period_end ?? sub.items?.data?.[0]?.current_period_end;
}

/** The day a contract stops if it isn't renewed, in Stripe's seconds. */
export function contractStop(sub: StripeSubscription, now: Date): number {
  if (!sub.start_date) throw new Error("Subscription has no start date");
  const end = Math.floor(contractYearEnd(new Date(sub.start_date * 1000), now).getTime() / 1000);
  // In the last paid period, use Stripe's own end so nothing is charged or refunded for odd seconds.
  const paidTo = periodEnd(sub);
  return paidTo && Math.abs(paidTo - end) < 2 * 86_400 ? paidTo : end;
}

/** Stops a contract at the end of its 12 months, or lets it renew again. */
export async function setRenewal(id: string, renew: boolean): Promise<StripeSubscription> {
  return stripe<StripeSubscription>("POST", `subscriptions/${encodeURIComponent(id)}`, {
    cancel_at: renew ? "" : contractStop(await getSubscription(id), new Date()),
    proration_behavior: "none",
  });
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
