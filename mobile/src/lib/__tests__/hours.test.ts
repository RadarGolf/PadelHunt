import { test } from "node:test";
import assert from "node:assert/strict";
import { countdown, hoursRows, ordinal, pounds, todayStatus, ukNow } from "../hours.ts";

const week = [0, 1, 2, 3].map((d) => ({ weekday: d, opens: "06:30:00", closes: "23:00:00", closed: false }));
const hours = [
  ...week,
  { weekday: 4, opens: "06:30:00", closes: "22:00:00", closed: false },
  { weekday: 5, opens: "08:00:00", closes: "23:00:00", closed: false },
  { weekday: 6, opens: null, closes: null, closed: true },
];
// Saturday 19 Dec 2026, 10:31 UK time (GMT).
const sat = new Date("2026-12-19T10:31:00Z");

test("reads the UK weekday and time", () => {
  assert.deepEqual(ukNow(sat), { weekday: 5, minutes: 631 });
  // Summer time: 09:15 UTC is 10:15 in London.
  assert.equal(ukNow(new Date("2026-07-04T09:15:00Z")).minutes, 615);
});

test("says whether a club is open now", () => {
  assert.deepEqual(todayStatus(hours, sat), { open: true, chip: "Open until 23:00", today: "08:00 – 23:00" });
  assert.equal(todayStatus(hours, new Date("2026-12-19T07:00:00Z")).chip, "Opens at 08:00");
  assert.equal(todayStatus(hours, new Date("2026-12-20T12:00:00Z")).chip, "Closed today");
  assert.equal(todayStatus([], sat).open, null);
});

test("groups days with the same hours, keeping today on its own row", () => {
  const rows = hoursRows(hours, new Date("2026-12-16T12:00:00Z")); // a Wednesday
  assert.deepEqual(rows.map((r) => r.days), ["Mon – Tue", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]);
  assert.equal(rows.find((r) => r.today)?.days, "Wednesday");
  assert.equal(rows.at(-1)?.time, "Closed");
});

test("formats money, ranks and countdowns", () => {
  assert.equal(pounds(3200), "£32");
  assert.equal(pounds(2850), "£28.50");
  assert.deepEqual([1, 2, 3, 4, 11, 12, 13, 21, 22].map(ordinal), ["1st", "2nd", "3rd", "4th", "11th", "12th", "13th", "21st", "22nd"]);
  assert.deepEqual(countdown("2026-12-22T00:00:00Z", Date.parse("2026-12-19T10:18:00Z")), { d: 2, h: 13, m: 42 });
});
