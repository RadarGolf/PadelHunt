import { test } from "node:test";
import assert from "node:assert/strict";
import { coinLine, nth, nthWord, tierAt } from "../visit.ts";

test("visits read as words, then numbers", () => {
  assert.equal(nthWord(4), "Fourth");
  assert.equal(nthWord(11), "11th");
  assert.equal(nthWord(22), "22nd");
  assert.equal(nth(113), "113th");
});

test("the coin line says what changed or what's next", () => {
  assert.equal(coinLine(1), "2 more turn this coin silver.");
  assert.equal(coinLine(3), "Your coin has turned silver.");
  assert.equal(coinLine(4), "One more turns this coin gold.");
  assert.equal(coinLine(5), "Your coin has turned gold.");
  assert.equal(coinLine(6), null);
  assert.equal(tierAt(4), "silver");
});
