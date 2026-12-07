import { createHmac } from "node:crypto";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const { formEncode, planStatus, verifyWebhook } = await import("@/lib/stripe");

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
