import assert from "node:assert/strict";
import { test } from "node:test";
import { CLOSE, MOST, REACH, fitRow, standing } from "../lineup.ts";
import { clubWords, crewWords, crownWords, evenLines, levelWords, questWords } from "../share-words.ts";

test("everyone in the group gets one spot, and never more than four in a row", () => {
  for (let n = 1; n <= MOST; n++) {
    const s = standing(n);
    assert.equal(s.length, n);
    assert.ok(s.filter((x) => !x.back).length <= 4 && s.filter((x) => x.back).length <= 4);
    assert.equal(new Set(s.map((x) => x.at)).size, n, `two hunters share a spot at ${n}`);
  }
  assert.equal(standing(12).length, MOST);
});

test("a group is one size, fits the screen, and no two faces touch", () => {
  for (const w of [320, 375, 402, 440])
    for (let n = 1; n <= MOST; n++) {
      const { h, step, shift } = fitRow(n, w, 420);
      const x = standing(n).map((s) => w / 2 + s.at * step + shift);
      assert.ok(h > 0 && h <= 420);
      assert.ok(Math.min(...x) - h * REACH.left >= -0.5, `${n} at ${w}: off the left`);
      assert.ok(Math.max(...x) + h * REACH.right <= w + 0.5, `${n} at ${w}: off the right`);
      if (n > 1) assert.ok(step >= h * CLOSE - 0.01, `${n} at ${w}: too close`);
    }
});

test("a new club", () => {
  assert.deepEqual(clubWords({ club: "Optimum Padel", visits: 1, clubs: 4, handle: "Sam" }), { top: "Bagged", name: "Optimum Padel", line: "My fourth club", sub: "@Sam" });
  assert.equal(clubWords({ club: "A", visits: null, clubs: 23, handle: null }).line, "My 23rd club");
  assert.equal(clubWords({ club: "A", visits: null, clubs: 23, handle: null }).sub, null);
});

test("going back says so, and names the metal when the coin turns", () => {
  const w = (visits: number | null) => clubWords({ club: "A", visits, handle: "Sam" });
  assert.deepEqual([w(2).top, w(2).line], ["Back at", "Second visit"]);
  assert.deepEqual([w(3).top, w(3).line], ["silver", "Third visit"]);
  assert.equal(w(4).top, "Back at");
  assert.equal(w(5).top, "gold");
  assert.equal(w(12).line, "12th visit");
  assert.deepEqual([w(null).top, w(null).line], ["Back at", null]);
});

test("a coin you already have", () => {
  const w = (visits: number) => clubWords({ club: "A", visits, handle: "Sam", kept: true });
  assert.deepEqual([w(1).top, w(1).line], ["Bagged", "One visit"]);
  assert.deepEqual([w(4).top, w(4).line], ["silver", "Four visits"]);
  assert.deepEqual([w(9).top, w(9).line], ["gold", "Nine visits"]);
});

test("quests, crews, Crowns and levels", () => {
  assert.equal(questWords({ title: "Night Owl", handle: "Sam" }).line, "Quest finished");
  assert.equal(questWords({ title: "Leeds", tier: "silver", handle: "Sam" }).line, "Silver coin");
  assert.equal(questWords({ title: "X", owners: 1, handle: null }).line, "The only hunter with it");
  assert.equal(questWords({ title: "X", tier: "gold", owners: 12, handle: null }).line, "Gold coin, one of 12 hunters with it");
  assert.equal(questWords({ title: "X", with: "Acme", handle: "Sam" }).line, "Quest finished, with Acme");
  assert.deepEqual(crewWords({ crew: "Us", club: "A" }), { top: "Bagged", under: "Together", line: "Us", sub: "at A" });
  assert.equal(crownWords({ month: "May", club: "A", visits: 9, margin: 2 }).sub, "9 visits, more than anyone");
  assert.equal(crownWords({ month: "May", club: "A", visits: 9, margin: 0 }).sub, "9 visits");
  assert.equal(levelWords({ clubs: 1, handle: "Sam" }).sub, "One club so far");
  assert.equal(levelWords({ clubs: 25, handle: "Sam" }).sub, "25 clubs so far");
});

test("long names split into two even lines", () => {
  assert.deepEqual(evenLines("Optimum Padel"), ["Optimum Padel"]);
  assert.deepEqual(evenLines("Rawdon Golf, Lawn Tennis & Padel Club"), ["Rawdon Golf, Lawn", "Tennis & Padel Club"]);
  for (const n of ["David Lloyd Leeds Moortown Racquets Club", "The Really Quite Long Padel Place"]) assert.equal(evenLines(n).join(" "), n);
});
