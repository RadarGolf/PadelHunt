import assert from "node:assert/strict";
import { test } from "node:test";
import { questMetal } from "../questMetal.ts";

test("a quest without steps has no metal", () => {
  assert.equal(questMetal({ progress: 4, tierTargets: null }), undefined);
});

test("a city quest shows the highest step reached", () => {
  const t = [3, 7, 14];
  assert.equal(questMetal({ progress: 0, tierTargets: t }), undefined);
  assert.equal(questMetal({ progress: 3, tierTargets: t }), "bronze");
  assert.equal(questMetal({ progress: 8, tierTargets: t }), "silver");
  assert.equal(questMetal({ progress: 20, tierTargets: t }), "gold");
});
