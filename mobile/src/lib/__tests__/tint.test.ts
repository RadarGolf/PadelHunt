import assert from "node:assert/strict";
import { test } from "node:test";
import { EMBER_TINT, tintFrom, whiteContrast } from "../tint.ts";

test("a missing or bad colour falls back to ember", () => {
  assert.deepEqual(tintFrom(null), EMBER_TINT);
  assert.deepEqual(tintFrom("teal"), EMBER_TINT);
});

test("white text stays readable on any brand colour", () => {
  for (const c of ["#FFFFFF", "#FFE600", "#7FE0D2", "#167B77", "#000000"]) {
    const t = tintFrom(c);
    assert.ok(whiteContrast(t.mid) >= 4.5, c);
    assert.ok(whiteContrast(t.deep) >= 4.5, c);
  }
});
