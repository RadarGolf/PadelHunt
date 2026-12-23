import assert from "node:assert/strict";
import { test } from "node:test";
import { nth, stripWords } from "../board-words.ts";

const board = (me: object | null, extra = {}) =>
  ({ scope: "town", metric: "clubs", period: "month", area: "Sheffield", rows: [], me, ...extra }) as unknown as Parameters<typeof stripWords>[0];
const me = { rank: 5, score: 2, ranked: true, next_handle: "padelpriya", to_next: 3 };

test("places read properly", () => {
  assert.deepEqual([1, 2, 3, 4, 11, 12, 13, 21, 102, 111].map(nth), ["1st", "2nd", "3rd", "4th", "11th", "12th", "13th", "21st", "102nd", "111th"]);
});

test("the strip says your place and who's next", () => {
  assert.deepEqual(stripWords(board(me)), ["5th in Sheffield", "3 clubs to pass padelpriya"]);
  assert.equal(stripWords(board({ ...me, to_next: 1 }))[1], "1 club to pass padelpriya");
  assert.deepEqual(stripWords(board({ ...me, rank: 1, next_handle: null, to_next: null })), ["1st in Sheffield", "You're out in front this month"]);
});

test("no place is claimed before the first club, for private players, or with no home town", () => {
  assert.equal(stripWords(board({ ...me, score: 0 }))[0], "Top hunters in Sheffield");
  assert.equal(stripWords(board({ ...me, ranked: false }))[0], "Top hunters in Sheffield");
  assert.equal(stripWords(board(null, { needs_home: true }))[1], "Pick your home town to see");
});
