import { test } from "node:test";
import assert from "node:assert/strict";
import { describeScan, revealBeats } from "../scan-result.ts";

test("a plain repeat visit is one page, XP and all", () => {
  const msg = describeScan({ result: "visited", club: "Test Padel", collection_count: 3, perk: null, flagged: false, xp: 10 });
  assert.deepEqual(revealBeats(msg).map((b) => b.kind), ["club"]);
});

test("every earned beat shows once, best quest first, prizes last", () => {
  const msg = describeScan({
    result: "collected",
    club: "Test Padel",
    collection_count: 5,
    perk: null,
    flagged: false,
    xp: 350,
    level_up: 3,
    coins: 100,
    completed: [
      { slug: "a", title: "Bronze one", cadence: "permanent", badge: "A", badge_tier: "bronze", reward: null, reward_result: null },
      { slug: "b", title: "Gold one", cadence: "permanent", badge: "B", badge_tier: "gold", reward: null, reward_result: null },
    ],
    steps: [{ slug: "c", title: "Steps", badge: null, tier: "silver" }],
    prizes: [{ state: "held", title: "Free grips", retailer: "Shop", hold_until: "2027-01-15T00:00:00Z", level: 3 }],
  });
  const beats = revealBeats(msg);
  assert.deepEqual(beats.map((b) => b.kind), ["club", "quest", "quest", "step", "xp", "prize", "summary"]);
  assert.equal(beats[1]!.kind === "quest" && beats[1]!.quest.title, "Gold one");
});

test("a scan with crew mates gets a page of its own, just before the summary", () => {
  const crew = { name: "x", together: [{ handle: "amy", name: null, full_path: null }], quests: [] };
  const base = { result: "collected", club: "Club", collection_count: 2, perk: null, flagged: false, xp: 100 } as const;
  assert.deepEqual(revealBeats(describeScan({ ...base, crew })).map((b) => b.kind), ["club", "xp", "crew", "summary"]);
  assert.deepEqual(revealBeats(describeScan({ ...base, crew: { ...crew, together: [] } })).map((b) => b.kind), ["club", "xp", "summary"]);
  assert.deepEqual(revealBeats(describeScan({ ...base, crew: null })).map((b) => b.kind), ["club", "xp", "summary"]);
});
