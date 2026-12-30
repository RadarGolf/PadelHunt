import { createHmac } from "node:crypto";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const { contractStop, createBillingPortal, createCheckout, formEncode, planStatus, setRenewal, verifyWebhook } = await import("@/lib/stripe");

const secret = "whsec_test";
const sign = (payload: string, t: number, s = secret) =>
  `t=${t},v1=${createHmac("sha256", s).update(`${t}.${payload}`).digest("hex")}`;

describe("verifyWebhook", () => {
  const payload = JSON.stringify({ type: "checkout.session.completed", data: { object: { id: "cs_1" } } });
  it("accepts a genuine event", () => {
    expect(verifyWebhook(payload, sign(payload, 1000), secret, 1010)).toMatchObject({ type: "checkout.session.completed" });
  });
  it("rejects a wrong secret, an edited body, an old timestamp or no header", () => {
    expect(verifyWebhook(payload, sign(payload, 1000, "other"), secret, 1010)).toBeNull();
    expect(verifyWebhook(payload + " ", sign(payload, 1000), secret, 1010)).toBeNull();
    expect(verifyWebhook(payload, sign(payload, 1000), secret, 2000)).toBeNull();
    expect(verifyWebhook(payload, null, secret, 1010)).toBeNull();
    expect(verifyWebhook(payload, "t=1000,v1=zz", secret, 1010)).toBeNull();
  });
});

describe("stripe helpers", () => {
  it("form-encodes bracketed keys and skips empty values", () => {
    expect(formEncode({ "line_items[0][quantity]": 1, mode: "subscription", x: undefined })).toBe(
      "line_items%5B0%5D%5Bquantity%5D=1&mode=subscription",
    );
  });
  it("maps Stripe statuses to plan statuses", () => {
    expect(planStatus("active")).toBe("active");
    expect(planStatus("past_due")).toBe("past_due");
    expect(planStatus("canceled")).toBe("cancelled");
    expect(planStatus("incomplete")).toBe("pending");
  });
});

describe("founding contract payments", () => {
  type Call = { method: string; path: string; body: URLSearchParams };
  /** Stands in for Stripe: answers from `replies` by path, 404 otherwise, and keeps every call. */
  function fakeStripe(replies: Record<string, unknown>) {
    const calls: Call[] = [];
    vi.stubEnv("STRIPE_SECRET_KEY", "sk_test_x");
    vi.stubGlobal("fetch", async (url: string, init: { method: string; body?: string }) => {
      const path = new URL(url).pathname.replace("/v1/", "");
      calls.push({ method: init.method, path, body: new URLSearchParams(init.body ?? "") });
      const reply = replies[`${init.method} ${path}`];
      return new Response(JSON.stringify(reply ?? { error: { message: "none" } }), { status: reply ? 200 : 404 });
    });
    return calls;
  }
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });
  const base = {
    clubId: 7, clubName: "Northgate", prices: { basicMonthPence: 2500, goldMonthPence: 5000 }, foundingOpen: true,
    email: "a@b.test", successUrl: "https://x.test/ok", cancelUrl: "https://x.test/no",
  };
  const ok = { "POST coupons": {}, "POST checkout/sessions": { url: "https://pay" } };

  it("monthly: full price with 3 free months, and the card always taken", async () => {
    const calls = fakeStripe(ok);
    await createCheckout({ ...base, tier: "basic", billing: "month" });
    const coupon = calls.find((c) => c.method === "POST" && c.path === "coupons")!.body;
    expect(Object.fromEntries(coupon)).toMatchObject({ percent_off: "100", duration: "repeating", duration_in_months: "3" });
    const s = calls.find((c) => c.path === "checkout/sessions")!.body;
    expect(s.get("line_items[0][price_data][unit_amount]")).toBe("2500");
    expect(s.get("payment_method_collection")).toBe("always");
    expect(s.get("discounts[0][coupon]")).toBe(coupon.get("id"));
    expect(s.get("custom_text[submit][message]")).toContain("12-month contract");
    expect(s.get("metadata[founding]")).toBe("true");
  });
  it("up front: half off the first yearly payment only", async () => {
    const calls = fakeStripe(ok);
    await createCheckout({ ...base, tier: "gold", billing: "year" });
    const coupon = calls.find((c) => c.method === "POST" && c.path === "coupons")!.body;
    expect(Object.fromEntries(coupon)).toMatchObject({ amount_off: "30000", duration: "once" });
    expect(calls.find((c) => c.path === "checkout/sessions")!.body.get("line_items[0][price_data][unit_amount]")).toBe("60000");
  });
  it("flagship links keep their free year and get no founding coupon", async () => {
    const calls = fakeStripe(ok);
    await createCheckout({ ...base, tier: "gold", billing: "year", flagship: true });
    const s = calls.find((c) => c.path === "checkout/sessions")!.body;
    expect(s.get("subscription_data[trial_period_days]")).toBe("365");
    expect(s.get("discounts[0][coupon]")).toBeNull();
  });
  it("gives contract clubs a billing page they can't cancel from", async () => {
    const calls = fakeStripe({
      "GET billing_portal/configurations": { data: [] },
      "POST billing_portal/configurations": { id: "bpc_1" },
      "POST billing_portal/sessions": { url: "https://portal" },
    });
    await createBillingPortal("cus_1", "https://x.test", true);
    expect(calls[1]!.body.get("features[subscription_cancel][enabled]")).toBe("false");
    expect(calls[2]!.body.get("configuration")).toBe("bpc_1");
  });
  it("stops at the end of the contract year, never sooner", async () => {
    const at = (d: string) => Date.parse(d) / 1000;
    const sub = { id: "sub_1", customer: "c", status: "active", metadata: {}, start_date: at("2027-01-10T09:00:00Z") };
    expect(contractStop({ ...sub, current_period_end: at("2027-03-10T09:00:00Z") }, new Date("2027-02-20"))).toBe(at("2028-01-10T09:00:00Z"));
    expect(contractStop({ ...sub, current_period_end: at("2028-01-10T09:00:05Z") }, new Date("2027-12-20"))).toBe(at("2028-01-10T09:00:05Z"));
    const calls = fakeStripe({ "GET subscriptions/sub_1": sub, "POST subscriptions/sub_1": sub });
    await setRenewal("sub_1", true);
    expect(calls[0]!.body.get("cancel_at")).toBe("");
  });
});
