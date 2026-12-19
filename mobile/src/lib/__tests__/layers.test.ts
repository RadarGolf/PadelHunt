import { test } from "node:test";
import assert from "node:assert/strict";
import { missingBodies, pickLayers, type Art } from "../layers.ts";

const art = (item_id: number, layer: string, extra: Partial<Art> = {}): Art => ({
  item_id, layer, build: "any", gender: "any", variant: "", part: "flat", tone: "", path: `${item_id}-${layer}`, opacity: 1, ...extra,
});

test("draws back to front and only the items worn", () => {
  const rows = [art(2, "hand"), art(1, "body"), art(3, "top"), art(9, "head")];
  const out = pickLayers(rows, new Set([1, 2, 3]), { build: "athletic", tone: "" });
  assert.deepEqual(out.map((a) => a.layer), ["body", "hand", "top"]);
});

test("prefers the body's own build, then any", () => {
  const rows = [art(3, "top", { path: "any" }), art(3, "top", { build: "broad", path: "broad" }), art(3, "top", { build: "athletic", path: "ath" })];
  assert.equal(pickLayers(rows, new Set([3]), { build: "broad", tone: "" })[0].path, "broad");
  assert.equal(pickLayers(rows.slice(0, 1), new Set([3]), { build: "broad", tone: "" })[0].path, "any");
});

test("uses the skin's coloured stand-in, the expression, and tucked hair under a hat", () => {
  const rows = [
    art(1, "body", { tone: "honey", path: "honey" }),
    art(1, "body", { tone: "ebony", path: "ebony" }),
    art(4, "mouth", { variant: "neutral", path: "calm" }),
    art(4, "mouth", { variant: "happy", path: "happy" }),
    art(5, "hairf", { path: "full" }),
    art(5, "hairf", { variant: "under_hat", path: "tucked" }),
  ];
  const out = pickLayers(rows, new Set([1, 4, 5]), { build: "athletic", tone: "ebony", expression: "happy", hat: true });
  assert.deepEqual(out.map((a) => a.path), ["ebony", "happy", "tucked"]);
  const plain = pickLayers(rows, new Set([4, 5]), { build: "athletic", tone: "", expression: "shocked" });
  assert.deepEqual(plain.map((a) => a.path), ["calm", "full"]);
});

test("fill sits under its line", () => {
  const rows = [art(5, "hairf", { part: "line", path: "line" }), art(5, "hairf", { part: "fill", path: "fill" })];
  assert.deepEqual(pickLayers(rows, new Set([5]), { build: "athletic", tone: "" }).map((a) => a.path), ["fill", "line"]);
});

test("prefers the file for the body's build and gender, and skips the other gender's", () => {
  const rows = [
    art(3, "top", { build: "athletic", gender: "female", path: "af" }),
    art(3, "top", { build: "athletic", gender: "male", path: "am" }),
    art(3, "top", { build: "broad", path: "b" }),
  ];
  assert.equal(pickLayers(rows, new Set([3]), { build: "athletic", gender: "male", tone: "" })[0].path, "am");
  assert.equal(pickLayers(rows, new Set([3]), { build: "broad", gender: "female", tone: "" })[0].path, "b");
  assert.equal(pickLayers(rows.slice(1, 2), new Set([3]), { build: "athletic", gender: "female", tone: "" }).length, 0);
});

test("the nose sits over the beard and the top over the racket hand", () => {
  const rows = [art(1, "nose"), art(2, "beard"), art(3, "top"), art(4, "hand"), art(5, "wrist"), art(6, "rack")];
  assert.deepEqual(pickLayers(rows, new Set([1, 2, 3, 4, 5, 6]), { build: "athletic", tone: "" }).map((a) => a.layer), ["rack", "hand", "wrist", "top", "beard", "nose"]);
});

test("an item is ready only when every body it fits has art", () => {
  const top = { slot: "top", gender: null };
  assert.deepEqual(missingBodies(top, [{ build: "athletic", gender: "female" }, { build: "broad", gender: "any" }]), ["athletic male"]);
  assert.deepEqual(missingBodies({ slot: "bottoms", gender: "female" }, [{ build: "athletic", gender: "female" }, { build: "broad", gender: "female" }]), []);
  assert.deepEqual(missingBodies({ slot: "headwear", gender: null }, [{ build: "any", gender: "any" }]), []);
});
