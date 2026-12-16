import { describe, expect, it } from "vitest";
import { countsForCreator, creatorCounts, type ProRow } from "../pro-report";

const now = new Date("2027-06-01T12:00:00Z");
const row = (over: Partial<ProRow>): ProRow => ({
  user_id: Math.random().toString(),
  handle: null,
  status: "active",
  source: "app_store",
  period: "month",
  started_at: "2027-05-20T00:00:00Z",
  expires_at: null,
  will_renew: true,
  referral_code: "EWAN",
  paid_since: "2027-05-20T00:00:00Z",
  ...over,
});

describe("creator counts", () => {
  it("counts a yearly member once they've paid", () => {
    expect(countsForCreator(row({ period: "year" }), now)).toBe(true);
  });
  it("doesn't count anyone still in the free month", () => {
    expect(countsForCreator(row({ status: "trial", paid_since: null, period: "year" }), now)).toBe(false);
  });
  it("counts a monthly member only after 3 months", () => {
    expect(countsForCreator(row({}), now)).toBe(false);
    expect(countsForCreator(row({ started_at: "2027-02-20T00:00:00Z" }), now)).toBe(true);
  });
  it("ignores staff grants and sign-ups without a code", () => {
    expect(countsForCreator(row({ source: "staff", period: "year" }), now)).toBe(false);
    expect(countsForCreator(row({ referral_code: null, period: "year" }), now)).toBe(false);
  });
  it("groups by code, case-insensitively", () => {
    const out = creatorCounts(
      [row({ period: "year" }), row({ referral_code: "ewan" }), row({ referral_code: "JOE", status: "expired" })],
      now,
    );
    expect(out).toEqual([
      { code: "EWAN", counted: 1, pending: 1 },
      { code: "JOE", counted: 0, pending: 0 },
    ]);
  });
});
