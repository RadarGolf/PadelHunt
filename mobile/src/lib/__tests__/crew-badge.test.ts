import assert from "node:assert/strict";
import { test } from "node:test";
import { badgeAt, badgesAhead, BADGES, cleanInitials, facets, outline, SHAPES } from "../crew-badge.ts";

test("a new badge every 3 Levels, with a star for each Level between", () => {
  const at = (l: number) => [badgeAt(l).look.name, badgeAt(l).stars];
  assert.deepEqual(at(1), ["Iron", 0]);
  assert.deepEqual(at(3), ["Iron", 2]);
  assert.deepEqual(at(4), ["Bronze", 0]);
  assert.deepEqual(at(14), ["Ember", 1]);
  assert.deepEqual(at(28), ["Black Gold", 0]);
  assert.deepEqual(at(30), ["Black Gold", 2]);
  assert.deepEqual(at(99), ["Black Gold", 2]);
  assert.deepEqual(at(0), ["Iron", 0]);
});

test("the badges still to come", () => {
  assert.deepEqual(badgesAhead(1), [4, 7, 10, 13]);
  assert.deepEqual(badgesAhead(4), [7, 10, 13, 16]);
  assert.deepEqual(badgesAhead(24), [25, 28]);
  assert.deepEqual(badgesAhead(28), []);
});

test("initials are one to three capitals or numbers", () => {
  assert.equal(cleanInitials("d.b"), "DB");
  assert.equal(cleanInitials("été4x"), "ETE");
  assert.equal(cleanInitials("!?"), "");
});

test("every badge draws", () => {
  for (const b of BADGES) {
    const p = SHAPES[b.shape];
    assert.ok(!outline(p, 5).includes("NaN"));
    assert.equal(facets(p, 0.8, b.c).length, p.length);
  }
});
