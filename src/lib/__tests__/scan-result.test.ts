import { describe, expect, it } from "vitest";
import { describeScan } from "@/lib/scan-result";

describe("describeScan", () => {
  it("celebrates a new club and counts the collection", () => {
    const m = describeScan({
      result: "collected",
      club: "Rocket Padel",
      collection_count: 1,
      perk: null,
      flagged: false,
    });
    expect(m).toMatchObject({ tone: "win", title: "Rocket Padel collected!" });
    expect(m.body).toContain("1 club in");
  });
  it("shows the desk code when location fails", () => {
    const m = describeScan({
      result: "needs_staff",
      club: "X",
      reason: "too_far",
      short_code: "0427",
      distance_m: 900,
    });
    expect(m.tone).toBe("desk");
    expect(m.code).toBe("0427");
    expect(m.body).toMatch(/not at the club/);
  });
  it("mentions the double-check on flagged scans", () => {
    expect(
      describeScan({ result: "collected", club: "X", collection_count: 3, perk: null, flagged: true }).body,
    ).toMatch(/double-check/);
  });
  it("passes finished quests through", () => {
    const completed = [
      {
        title: "First Blood",
        cadence: "achievement",
        badge: "First Blood",
        badge_tier: "bronze" as const,
        reward: null,
        reward_result: null,
      },
    ];
    expect(
      describeScan({
        result: "collected",
        club: "X",
        collection_count: 1,
        perk: null,
        flagged: false,
        completed,
      }).completed,
    ).toEqual(completed);
    expect(
      describeScan({
        result: "visited",
        club: "X",
        collection_count: 1,
        perk: null,
        flagged: false,
        completed: [],
      }).completed,
    ).toBeUndefined();
  });
  it("shows XP and level-ups", () => {
    const m = describeScan({
      result: "collected",
      club: "X",
      collection_count: 1,
      perk: null,
      flagged: false,
      xp: 350,
      level: 2,
      level_up: 2,
      coins: 100,
    });
    expect(m.xp).toBe(350);
    expect(m.levelUp).toEqual({ level: 2, coins: 100 });
    const quiet = describeScan({
      result: "visited",
      club: "X",
      collection_count: 1,
      perk: null,
      flagged: true,
      xp: 0,
      level: 2,
      level_up: null,
      coins: 0,
    });
    expect(quiet.xp).toBeUndefined();
    expect(quiet.levelUp).toBeUndefined();
  });
  it("lists tiered quest steps reached", () => {
    const m = describeScan({
      result: "visited",
      club: "X",
      collection_count: 3,
      perk: null,
      flagged: false,
      steps: [{ title: "Club Collector", badge: "Club Collector", tier: "silver" }],
    });
    expect(m.steps).toEqual([{ title: "Club Collector", badge: "Club Collector", tier: "silver" }]);
    expect(
      describeScan({
        result: "visited",
        club: "X",
        collection_count: 1,
        perk: null,
        flagged: false,
        steps: [],
      }).steps,
    ).toBeUndefined();
  });
  it("handles bad codes and errors", () => {
    expect(describeScan({ result: "invalid_code" }).tone).toBe("error");
    expect(describeScan({ result: "error", message: "boom" }).body).toBe("boom");
  });
});
