import { describe, expect, it } from "vitest";
import { describeScan } from "@/lib/scan-result";

describe("describeScan", () => {
  it("celebrates a new club and counts the collection", () => {
    const m = describeScan({ result: "collected", club: "Rocket Padel", collection_count: 1, perk: null, flagged: false });
    expect(m).toMatchObject({ tone: "win", title: "Rocket Padel collected!" });
    expect(m.body).toContain("1 club in");
  });
  it("shows the desk code when location fails", () => {
    const m = describeScan({ result: "needs_staff", club: "X", reason: "too_far", short_code: "0427", distance_m: 900 });
    expect(m.tone).toBe("desk");
    expect(m.code).toBe("0427");
    expect(m.body).toMatch(/not at the club/);
  });
  it("mentions the double-check on flagged scans", () => {
    expect(describeScan({ result: "collected", club: "X", collection_count: 3, perk: null, flagged: true }).body).toMatch(/double-check/);
  });
  it("passes finished quests through", () => {
    const completed = [{ title: "First Blood", cadence: "achievement", badge: "First Blood", badge_tier: "bronze" as const, reward: null, reward_result: null }];
    expect(describeScan({ result: "collected", club: "X", collection_count: 1, perk: null, flagged: false, completed }).completed).toEqual(completed);
    expect(describeScan({ result: "visited", club: "X", collection_count: 1, perk: null, flagged: false, completed: [] }).completed).toBeUndefined();
  });
  it("handles bad codes and errors", () => {
    expect(describeScan({ result: "invalid_code" }).tone).toBe("error");
    expect(describeScan({ result: "error", message: "boom" }).body).toBe("boom");
  });
});
