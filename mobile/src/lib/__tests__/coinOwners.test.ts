import assert from "node:assert/strict";
import { test } from "node:test";
import { hasCoin, oneOf, ownedBy, ownersOf, rarity, type OwnerRow } from "../coinOwners.ts";

const rows: OwnerRow[] = [
  { quest_id: 1, metal: null, owners: 12, hunters: 400 },
  { quest_id: 2, metal: "bronze", owners: 30, hunters: 400 },
  { quest_id: 2, metal: "silver", owners: 9, hunters: 400 },
];
const tiers = [3, 8, 20];

test("a finished coin reads 1 of its owners, with the share of hunters", () => {
  const o = ownersOf({ id: 1, progress: 5, completedAt: "2026-12-24" }, rows);
  assert.equal(oneOf(o), "1 of 12");
  assert.equal(rarity(o), "3% of hunters have this coin.");
});

test("a tiered coin counts the metal the player has", () => {
  assert.equal(ownersOf({ id: 2, progress: 9, tierTargets: tiers }, rows).owners, 9);
  assert.equal(ownersOf({ id: 2, progress: 3, tierTargets: tiers }, rows).owners, 30);
  assert.equal(ownersOf({ id: 2, progress: 1, tierTargets: tiers }, rows).owners, 30);
  assert.equal(hasCoin({ id: 2, progress: 1, tierTargets: tiers }), false);
  assert.equal(hasCoin({ id: 2, progress: 3, tierTargets: tiers }), true);
});

test("someone who has the coin is never 1 of 0", () => {
  const o = ownersOf({ id: 3, progress: 1, completedAt: "2026-12-24" }, rows);
  assert.equal(oneOf(o), "1 of 1");
  assert.equal(rarity(o), "You're the only hunter with this coin.");
});

test("small numbers skip the percentage, tiny shares don't round to nought", () => {
  assert.equal(rarity({ owners: 3, hunters: 6 }), "3 hunters have this coin.");
  assert.equal(rarity({ owners: 2, hunters: 5000 }), "Under 1% of hunters have this coin.");
  assert.equal(oneOf({ owners: 1234, hunters: 5000 }), "1 of 1,234");
});

test("a coin still being chased says who has it", () => {
  assert.equal(ownedBy({ owners: 0, hunters: 0 }), "Nobody has this coin yet. Be the first.");
  assert.equal(ownedBy({ owners: 1, hunters: 9 }, true), "1 hunter has it");
  assert.equal(ownedBy({ owners: 12, hunters: 400 }, true), "12 hunters have it");
});
