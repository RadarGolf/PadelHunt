import { describe, expect, it } from "vitest";
import { hashPhone, normaliseUkMobile, twilioConfig } from "@/lib/phone";

describe("normaliseUkMobile", () => {
  it.each([
    ["07700 900123", "+447700900123"],
    ["+44 7700 900123", "+447700900123"],
    ["447700900123", "+447700900123"],
    ["(07700) 900-123", "+447700900123"],
  ])("%s", (input, out) => expect(normaliseUkMobile(input)).toBe(out));
  it("rejects landlines and junk", () => {
    expect(normaliseUkMobile("020 7946 0000")).toBeNull();
    expect(normaliseUkMobile("0770090012")).toBeNull();
    expect(normaliseUkMobile("hello")).toBeNull();
  });
});

describe("hashPhone", () => {
  it("is stable and secret-dependent", () => {
    expect(hashPhone("+447700900123", "a")).toBe(hashPhone("+447700900123", "a"));
    expect(hashPhone("+447700900123", "a")).not.toBe(hashPhone("+447700900123", "b"));
  });
});

describe("twilioConfig", () => {
  it("is off until every value is set", () => {
    expect(twilioConfig({ TWILIO_ACCOUNT_SID: "x" })).toBeNull();
    expect(
      twilioConfig({ TWILIO_ACCOUNT_SID: "a", TWILIO_AUTH_TOKEN: "b", TWILIO_VERIFY_SID: "c", PHONE_HASH_SECRET: "d" }),
    ).not.toBeNull();
  });
});
