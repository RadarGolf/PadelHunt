import assert from "node:assert/strict";
import { test } from "node:test";
import { splitPrice, yearSaving } from "../price.ts";

test("splits a price label into the amount and the period", () => {
  assert.deepEqual(splitPrice("£4 a month"), ["£4", "a month"]);
  assert.deepEqual(splitPrice("£45"), ["£45", ""]);
});

test("works out what a year really saves", () => {
  assert.equal(yearSaving("£4 a month", "£45 a year"), "£3");
  assert.equal(yearSaving("£3.99 a month", "£44.99 a year"), "£2.89");
});

test("claims nothing when there is no saving or no pound price", () => {
  assert.equal(yearSaving("£4 a month", "£48 a year"), null);
  assert.equal(yearSaving("€4 a month", "€45 a year"), null);
  assert.equal(yearSaving("£ a month", "£45 a year"), null);
});
