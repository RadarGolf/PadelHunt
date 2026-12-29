import { test } from "node:test";
import assert from "node:assert/strict";
import { coinLine, nth, nthWord, tierAt } from "../visit.ts";

test("visits read as words, then numbers", () => {
  assert.equal(nthWord(4), "Fourth");
  assert.equal(nthWord(11), "11th");
  assert.equal(nthWord(22), "22nd");
  assert.equal(nth(113), "113th");
});

test("the Coin line says what changed or what's next", () => {
  assert.equal(coinLine(1), "2 more turn this Coin silver.");
  assert.equal(coinLine(3), "Your Coin has turned silver.");
  assert.equal(coinLine(4), "One more turns this Coin gold.");
  assert.equal(coinLine(5), "Your Coin has turned gold.");
  assert.equal(coinLine(6), null);
  assert.equal(tierAt(4), "silver");
});
