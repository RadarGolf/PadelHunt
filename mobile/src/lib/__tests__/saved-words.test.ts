import assert from "node:assert/strict";
import { test } from "node:test";
import { goodFix, nameFromSlug, sameSaved, savedProblem, type SavedScan } from "../saved-words.ts";
import { describeScan, scanTrouble } from "../scan-result.ts";

const at = Date.parse("2026-12-28T18:00:00Z");
const scan: SavedScan = { uid: "u", slug: "padel-hub", code: "c", club: "Padel Hub", lat: 1, lng: 1, accuracy: 10, at };

test("only keeps a scan when it can prove where they were", () => {
  assert.equal(goodFix({ lat: 1, lng: 1, accuracy: 20, at: at - 5000 }, at), true);
  assert.equal(goodFix(null, at), false);
  assert.equal(goodFix({ lat: 1, lng: 1, accuracy: null, at }, at), false);
  assert.equal(goodFix({ lat: 1, lng: 1, accuracy: 400, at }, at), false);
  assert.equal(goodFix({ lat: 1, lng: 1, accuracy: 20, at: at - 10 * 60_000 }, at), false, "a place from the drive there won't do");
});

test("the same stand is kept once a day, for each player", () => {
  assert.ok(sameSaved(scan, { ...scan, at: at + 3_600_000 }));
  assert.ok(!sameSaved(scan, { ...scan, at: at + 86_400_000 }));
  assert.ok(!sameSaved(scan, { ...scan, uid: "someone else" }));
});

test("says why a saved scan didn't count", () => {
  assert.equal(savedProblem("collected"), null);
  assert.equal(savedProblem("already_today"), null, "it got through the first time");
  assert.match(savedProblem("too_late")!, /six hours/);
  assert.ok(savedProblem("not_partner"));
  assert.equal(nameFromSlug("padel-hub-leeds"), "Padel Hub Leeds");
});

test("tells the player their scan is safe, or what to do about it", () => {
  assert.equal(describeScan({ result: "saved", club: "Padel Hub" }).tone, "saved");
  assert.equal(scanTrouble({ result: "saved", club: "Padel Hub" }), null);
  assert.equal(describeScan({ result: "not_saved", club: "Padel Hub" }).tone, "error");
});
