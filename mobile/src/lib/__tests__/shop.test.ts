import assert from "node:assert/strict";
import { test } from "node:test";
import { itemsOf, leftToBuy, outfit } from "../shop.ts";

const it = (id: number, slot: string, price: number, brand: string | null = "Volley Supply", stock_left: number | null = null) => ({ id, slot, price, brand, stock_left });

test("a brand's items match whatever the spacing or capitals", () => {
  const items = [it(1, "top", 300), it(2, "wrist", 150, " volley supply "), it(3, "top", 300, null), it(4, "top", 300, "Other")];
  assert.deepEqual(itemsOf(items, "Volley Supply").map((i) => i.id), [1, 2]);
});

test("an outfit has one piece for each part of the body", () => {
  assert.deepEqual(outfit([it(1, "top", 300), it(2, "top", 450), it(3, "wrist", 150)]).map((i) => i.id), [1, 3]);
});

test("the price of a look leaves out what you own and what has sold out", () => {
  const { need, price } = leftToBuy([it(1, "top", 300), it(2, "wrist", 150), it(3, "glasses", 300, "Volley Supply", 0)], new Set([1]));
  assert.deepEqual(need.map((i) => i.id), [2]);
  assert.equal(price, 150);
});
