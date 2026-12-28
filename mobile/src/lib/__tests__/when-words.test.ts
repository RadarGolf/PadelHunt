import assert from "node:assert/strict";
import { test } from "node:test";
import { awayLine, byDay, clubWhy, courtPrice, courtWhen, eventWhy, freeLine, goingLine, kindFrom, lengthLine, matchTitle, partOf, repeatWeek, visitWhy } from "../when-words.ts";

const TODAY = "2027-01-13";
const amy = { handle: "amy", name: "Amy" };
const finn = { handle: "finn", name: "Finn" };

test("a week can be copied over the next three", () => {
  const keys = repeatWeek(["2027-01-14 evening", "2027-01-22 morning"], TODAY);
  assert.deepEqual([...keys], ["2027-01-14 evening", "2027-01-21 evening", "2027-01-28 evening", "2027-02-04 evening"]);
});

test("says how free you are", () => {
  const slots = [{ day: "2027-01-14", part: "evening" as const }, { day: "2027-01-14", part: "morning" as const }, { day: "2027-01-21", part: "evening" as const }];
  assert.equal(freeLine([], false, TODAY), "Say when you can play");
  assert.equal(freeLine(slots, false, TODAY), "You’re free on two days");
  assert.equal(freeLine(slots, true, TODAY), "You’re free one day a week");
});

test("a match says when", () => {
  assert.equal(matchTitle(4, { day: "2027-01-14", part: "evening" }, "2027-01-12"), "Four of you are free on Thursday evening");
  assert.equal(matchTitle(3, { day: TODAY, part: "evening" }, TODAY), "Three of you are free tonight");
  assert.equal(matchTitle(3, { day: "2027-01-14", part: "morning" }, TODAY), "Three of you are free tomorrow morning");
  assert.equal(matchTitle(3, { day: "2027-01-23", part: "morning" }, TODAY), "Three of you are free on Saturday 23, morning");
});

test("courts", () => {
  assert.equal(partOf("2027-01-13T19:30:00Z"), "evening");
  assert.equal(partOf("2027-07-13T11:30:00Z"), "afternoon"); // half past twelve in London
  assert.equal(courtWhen("2027-01-13T19:30:00Z", TODAY), "Tonight at 7:30pm");
  assert.equal(courtWhen("2027-01-14T19:30:00Z", TODAY), "Tomorrow at 7:30pm");
  assert.equal(courtPrice(3600), "£36, or £9 each");
  assert.equal(courtPrice(2850), "£28.50");
  assert.equal(awayLine("Leeds", 4828), "Leeds, 3 miles");
  assert.equal(awayLine("Leeds", 2897), "Leeds, 1.8 miles");
  assert.equal(awayLine(null, null), "UK");
});

test("why a club is in the plan", () => {
  assert.equal(visitWhy({ game_id: "x", club: {} }), "Already in your calendar");
  assert.equal(visitWhy({ friends: [amy], club: {} }), "Amy is free too");
  assert.equal(clubWhy({ also: "Outdoorsy", finishes: true }), "Also finishes Outdoorsy");
  assert.equal(clubWhy({ friends_been: 2 }), "Two friends have been");
  assert.equal(clubWhy({ first_in_town: true, town: "Halifax" }), "Your first club in Halifax");
});

test("days to pick from are one row each", () => {
  const rows = byDay([
    { day: "2027-01-17", part: "afternoon", friends: [] },
    { day: "2027-01-17", part: "morning", friends: [] },
    { day: "2027-01-21", part: "evening", friends: [amy] },
  ]);
  assert.deepEqual(rows.map((r) => [r.label, r.line]), [["Morning or afternoon", "You’re free"], ["Evening", "You and Amy are free"]]);
});

test("events", () => {
  const e = { price: 1200, booking: "link" as const, places: null, taken: null, level: "2-4", bagged: true, club: { canScan: true }, weekly: true, day: "2027-01-22" };
  assert.equal(eventWhy(e), "£12, levels 2 to 4");
  assert.equal(eventWhy(e, "club"), "£12, every Friday");
  assert.equal(eventWhy({ ...e, price: 0, booking: "list", places: 16, taken: 16 }), "Free, waiting list open");
  assert.equal(eventWhy({ ...e, price: 0, booking: "list", places: 16, taken: 13 }), "Free, three places left");
  assert.equal(eventWhy({ ...e, price: 0, bagged: false }), "Free, new club for you");
  assert.equal(lengthLine("2027-01-22T19:00:00Z", "2027-01-22T21:00:00Z"), "Two hours");
  assert.equal(lengthLine("2027-01-22T19:00:00Z", "2027-01-22T20:30:00Z"), "90 minutes");
  assert.equal(lengthLine("2027-01-22T19:00:00Z", "2027-01-22T22:30:00Z"), "3½ hours");
  assert.equal(goingLine([amy, finn]), "Amy and Finn are going");
  assert.equal(kindFrom("ameri"), "americano");
  assert.equal(kindFrom("women’s"), "women");
  assert.equal(kindFrom("leeds"), null);
});
