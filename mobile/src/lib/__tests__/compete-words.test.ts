import { test } from "node:test";
import assert from "node:assert/strict";
import { filled, finishedIn, gapLine, isDecider, matchProblem, pairName, placeLine, prizeRows, resultLine, runLine, scoreReady, seasonGap, whoWon, winLine, winTitle, type Sets } from "../compete-words.ts";
import { agoShort } from "../when-words.ts";

const p = (handle: string, name: string, x: { me?: boolean; guest?: boolean } = {}) => ({ handle, name, ...x });
const you = p("you", "Sam", { me: true });
const jon = p("jon", "Jon B");
const tom = p("tom", "Tom");
const mia = p("mia", "Mia", { guest: true });

test("the third set turns into a decider once a number goes above seven", () => {
  assert.equal(isDecider(["7", "5"]), false);
  assert.equal(isDecider(["10", "8"]), true);
  assert.equal(isDecider(["", ""]), false);
});

test("only sets with both numbers count, up to the first gap", () => {
  assert.deepEqual(filled([["6", "4"], ["3", ""], ["6", "2"]]), [[6, 4]]);
  assert.deepEqual(filled([["6", "4"], ["3", "6"], ["10", "7"]]), [[6, 4], [3, 6], [10, 7]]);
});

test("a draw is only for a match that ran out of time", () => {
  const level: Sets = [[6, 4], [3, 6]];
  assert.equal(whoWon(level), "draw");
  assert.equal(scoreReady(level, true), false);
  assert.equal(scoreReady(level, false), true);
  assert.equal(whoWon([[6, 4], [3, 6], [10, 7]]), "us");
  // A last set cut short doesn't decide it.
  assert.equal(whoWon([[6, 4], [3, 6], [4, 1]], false), "draw");
});

test("the result says who wins and who the points go to", () => {
  assert.equal(pairName([jon, you]), "You and Jon");
  assert.equal(winTitle("us", [you, jon], [tom, mia]), "You and Jon win");
  assert.equal(winLine("us", "crew", [you, jon], [tom, mia]), "3 points for you and Jon");
  assert.equal(winLine("them", "crew", [you, jon], [tom, mia]), "3 points for Tom");
  assert.equal(winLine("draw", "crew", [you, jon], [tom, mia]), "1 point each");
  assert.equal(winLine("us", "game", [you, jon], [tom, mia]), "Just for the four of you");
  assert.equal(resultLine({ result: "draw", sets: [[6, 4], [3, 6]], finished: false }), "Drew 6-4, 3-6, out of time");
});

test("tables say how far ahead or behind you are", () => {
  const rows = [
    { ...you, rank: 1, pts: 10 },
    { ...jon, rank: 2, pts: 8 },
  ];
  assert.equal(placeLine(rows), "Two points ahead of Jon");
  assert.equal(gapLine(4, 4), "All level");
  assert.equal(gapLine(4, 5), "1 point behind");
  assert.equal(seasonGap({ ahead: { ...tom, by: 8 }, behind: null }), "8 behind Tom");
  assert.equal(seasonGap({ ahead: null, behind: { ...tom, by: 0 } }), "level with Tom");
  assert.equal(finishedIn(3), "Third in");
});

test("runs and prizes read as one line", () => {
  assert.equal(runLine({ kind: "w", n: 3 }, "Jon"), "You’ve won three in a row");
  assert.equal(runLine({ kind: "l", n: 1 }, "Jon"), "Jon won the last one");
  assert.deepEqual(prizeRows([1000, 750, 500, 300, 300, 150, 150, 150, 150, 150]), [["1st", 1000], ["2nd", 750], ["3rd", 500], ["4th and 5th", 300], ["6th to 10th", 150]]);
});

test("a problem has words, and success has none", () => {
  assert.equal(matchProblem("sent"), null);
  assert.equal(matchProblem("guests"), "Only one guest on each side.");
  assert.match(matchProblem("something new")!, /try again/i);
});

test("notifications say how long ago in a few letters", () => {
  const now = Date.parse("2026-12-29T18:00:00Z");
  const ago = (min: number) => agoShort(new Date(now - min * 60_000).toISOString(), now);
  assert.deepEqual([0, 2, 65, 1500, 11_000].map(ago), ["now", "2m", "1h", "1d", "1w"]);
});
