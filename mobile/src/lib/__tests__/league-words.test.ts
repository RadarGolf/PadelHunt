import assert from "node:assert/strict";
import { test } from "node:test";
import { courtPoints, courtsLine, filled, fixturesLine, headLine, nextPairs, pairUp, placeLine, rivalLine, scoreTitle, whoWon } from "../league-words.ts";

const you = { handle: "sam", name: null, me: true };
const amy = { handle: "amy", name: "Amy" };
const finn = { handle: "finn", name: "Finn" };
const jon = { handle: "jon", name: "Jon" };

test("the sets decide who won", () => {
  assert.equal(whoWon([[6, 4], [3, 6], [7, 5]]), "us");
  assert.equal(whoWon([[6, 4], [3, 6]]), "draw");
  assert.equal(whoWon([[4, 6], [3, 6]]), "them");
  assert.equal(whoWon([]), null);
  // Time ran out in the third, so only the two finished sets count.
  assert.equal(whoWon([[6, 4], [3, 6], [3, 1]], false), "draw");
  assert.equal(whoWon([[6, 4], [3, 6], [6, 1]], false), "us");
});

test("a half-typed set isn't a set", () => {
  assert.deepEqual(filled([["6", "4"], ["3", ""], ["", ""]]), [[6, 4]]);
  assert.equal(scoreTitle("us", [finn, you], [amy, jon]), "You and Finn win");
  assert.equal(scoreTitle("them", [finn, you], [amy, jon]), "Amy and Jon win");
});

test("where you are in the table", () => {
  const row = (rank: number, pts: number, who: object) => ({ rank, pts, ...who });
  assert.equal(placeLine([row(1, 12, amy), row(2, 10, you)]), "Two points behind Amy");
  assert.equal(placeLine([row(1, 12, you), row(2, 11, amy)]), "One point ahead of Amy");
  assert.equal(placeLine([row(1, 12, amy), row(1, 12, you)]), "Level with Amy");
  assert.equal(placeLine([row(1, 12, amy), row(1, 12, finn), row(3, 9, you)]), "Three points off the top");
  assert.equal(rivalLine([{ us: false, pts: 12, rank: 1 }, { us: true, pts: 10, rank: 2 }]), "Two points off the top");
  assert.equal(rivalLine([{ us: true, pts: 12, rank: 1 }, { us: false, pts: 10, rank: 2 }]), "Two points clear at the top");
  assert.equal(rivalLine([{ us: true, pts: 0, rank: 1 }]), null);
});

test("fixtures", () => {
  assert.deepEqual(courtPoints([3, 1]), [4, 1]);
  assert.deepEqual(courtPoints([3, 0]), [3, 3]);
  assert.equal(courtsLine([3, 1]), "Won one, drew one");
  assert.equal(headLine(7, 4), "You lead 7 points to 4");
  assert.equal(headLine(4, 7), "They lead 7 points to 4");
  assert.equal(fixturesLine(1, 1), "One coming up, one to answer");
  assert.equal(fixturesLine(0, 0), "None coming up");
});

test("tapping round the pairs shows each one", () => {
  const seen = new Set<string>();
  let p = ["a", "b", "c", "d"];
  for (let i = 0; i < 3; i++) {
    seen.add(pairUp(p, 2)[0]!.join(""));
    p = nextPairs(p);
  }
  assert.deepEqual([...seen], ["ab", "ac", "ad"]);
  assert.deepEqual(p, ["a", "b", "c", "d"]);
});
