import { test } from "node:test";
import assert from "node:assert/strict";
import { scanTime, scannedLine, streakLine, cleanLink, firstPick, forecastMore, forecastScore, londonClock, londonIso, siteOf, spotsLine, timeLabel, TIMES, addMonths, clock, countdown, crewLeft, crewNameProblem, forecastLine, gameHelps, gameWhen, leaderLine, monthGrid, monthTitle, newsLine, whoLine, type ForecastQuest } from "../plan-words.ts";

const quest = (q: Partial<ForecastQuest>): ForecastQuest => ({ slug: "a", title: "Outdoorsy", audience: "player", coin_style: "metal", from: 1, to: 2, goal: 4, finishes: false, step: null, xp: 0, ...q });

test("Home counts down to the next game", () => {
  assert.equal(countdown("2027-01-13", "2027-01-16", "Leeds"), "Three days to Leeds");
  assert.equal(countdown("2027-01-15", "2027-01-16", "Leeds"), "Leeds tomorrow");
  assert.equal(countdown("2027-01-16", "2027-01-16", null), "Game day");
  assert.equal(countdown("2027-01-01", "2027-01-16", "York"), "15 days to York");
});

test("times are London times, with minutes only when needed", () => {
  assert.equal(clock("2027-01-16T18:00:00Z"), "6pm");
  assert.equal(clock("2027-07-16T17:30:00Z"), "6:30pm");
  assert.equal(clock("2027-01-16T12:00:00Z"), "12pm");
  assert.equal(clock("2027-01-16T00:15:00Z"), "12:15am");
  assert.equal(gameWhen("2027-01-13", "2027-01-16", "2027-01-16T18:00:00Z"), "Saturday at 6pm");
  assert.equal(gameWhen("2027-01-13", "2027-01-30", "2027-01-30T18:00:00Z"), "Sat 30 Jan at 6pm");
  assert.equal(gameWhen("2027-01-13", "2027-01-14", null), "Tomorrow");
});

test("who is playing, you first", () => {
  const you = { handle: "me1", me: true };
  assert.equal(whoLine([{ handle: "amy", name: "Amy Test" }, you, { handle: "jon", name: "" }], 1), "You, Amy and jon. One spot left.");
  assert.equal(whoLine([you], 3), "Just you so far. Three spots left.");
  assert.equal(whoLine([you, { handle: "a" }, { handle: "b" }, { handle: "c" }], 0), "You, a and two others.");
});

test("the forecast says the best thing a visit does", () => {
  const f = (quests: ForecastQuest[], new_club = true) => ({ can_scan: true, new_club, quests });
  assert.deepEqual(forecastLine(f([quest({ title: "Conquer Leeds", step: "silver", xp: 600 })])) && { ...forecastLine(f([quest({ title: "Conquer Leeds", step: "silver", xp: 600 })]))!, quest: 0 }, { quest: 0, title: "Takes Leeds to Silver", line: "600 XP when you scan in" });
  assert.equal(forecastLine(f([quest({ finishes: true, xp: 250 })]))!.title, "Finishes Outdoorsy");
  assert.equal(forecastLine(f([quest({})]))!.line, "Takes you to 2 of 4");
  assert.equal(forecastLine(f([]))!.title, "A new club for you");
  assert.equal(forecastLine(f([], false)), null);
  assert.equal(forecastLine({ can_scan: false, new_club: true, quests: [] }), null);
  assert.equal(gameHelps(f([quest({ finishes: true })]), "a", "2027-01-13", "2027-01-16"), "Saturday’s game finishes it");
  assert.equal(gameHelps(f([quest({})]), "b", "2027-01-13", "2027-01-16"), null);
});

test("news from the Crew is by day", () => {
  assert.equal(newsLine({ kind: "bagged", day: "2027-01-12" }, "2027-01-13"), "bagged a club yesterday");
  assert.equal(newsLine({ kind: "quest", day: "2027-01-12" }, "2027-01-16"), "finished a Quest on Tuesday");
  assert.equal(newsLine({ kind: "bagged", day: "2026-12-12" }, "2027-01-16"), "bagged a club on 12 Dec");
});

test("a month is whole weeks from Monday", () => {
  const jan = monthGrid("2027-01"); // starts on a Friday
  assert.equal(jan.length, 35);
  assert.deepEqual(jan.slice(3, 6), [null, "2027-01-01", "2027-01-02"]);
  assert.equal(jan[34], "2027-01-31");
  assert.equal(monthGrid("2027-02").length, 28);
  assert.equal(addMonths("2026-12", 1), "2027-01");
  assert.equal(addMonths("2027-01", -1), "2026-12");
  assert.equal(monthTitle("2027-01", "2026-12-27"), "January");
  assert.equal(monthTitle("2025-11", "2026-12-27"), "November 2025");
});

test("Crew words", () => {
  assert.equal(leaderLine([{ handle: "amy", name: "Amy", added: 3 }]), "Amy leads with 3");
  assert.equal(leaderLine([{ handle: "x", me: true, added: 2 }]), "You lead with 2");
  assert.equal(leaderLine([{ handle: "x", added: 0 }]), null);
  assert.equal(crewLeft({ progress: 8, goal: 10, completed: false }), "You’re in. Two more and it’s yours");
  assert.equal(crewLeft({ progress: 10, goal: 10, completed: false }), "You’re in. One more Hunter finishes it");
  assert.equal(crewLeft({ progress: 10, goal: 10, completed: true }), "Finished, and the Coin is yours");
  assert.equal(crewNameProblem("created"), null);
  assert.match(crewNameProblem("blocked")!, /cleaner/);
});

test("a picked time means that time in London, summer and winter", () => {
  assert.equal(londonIso("2027-01-16", "18:00"), "2027-01-16T18:00:00.000Z");
  assert.equal(londonIso("2027-07-16", "18:00"), "2027-07-16T17:00:00.000Z");
  assert.equal(londonIso("2027-03-28", "09:30"), "2027-03-28T08:30:00.000Z");
  assert.deepEqual(londonClock("2027-07-16T23:15:00Z"), { day: "2027-07-17", time: "00:15" });
  for (const t of TIMES) assert.equal(londonClock(londonIso("2027-10-31", t)).time, t);
  assert.equal(TIMES[0], "06:00");
  assert.equal(TIMES.at(-1), "22:30");
  assert.deepEqual(["18:00", "18:30", "12:00", "06:00"].map(timeLabel), ["6pm", "6:30", "12pm", "6am"]);
});

test("a new game starts on Saturday, or tomorrow at the weekend", () => {
  assert.equal(firstPick("2027-01-13"), "2027-01-16");
  assert.equal(firstPick("2027-01-16"), "2027-01-17");
  assert.equal(firstPick("2027-01-17"), "2027-01-18");
});

test("a booking link is found in whatever was pasted", () => {
  assert.equal(cleanLink(" https://playtomic.com/m/abc?x=1 "), "https://playtomic.com/m/abc?x=1");
  assert.equal(cleanLink("Join my match on Playtomic! https://app.playtomic.io/matches/123."), "https://app.playtomic.io/matches/123");
  assert.equal(cleanLink("http://example.co.uk/book"), "https://example.co.uk/book");
  assert.equal(cleanLink("www.matchi.se/book"), "https://www.matchi.se/book");
  assert.equal(cleanLink("see you there"), null);
  assert.equal(cleanLink("javascript:alert(1)"), null);
  assert.equal(cleanLink("https://localhost/x"), null);
  assert.equal(siteOf("https://www.Playtomic.com/x"), "playtomic.com");
  assert.equal(siteOf("https://good.com@evil.com/x"), null);
});

test("spots and what a visit does for you", () => {
  assert.equal(spotsLine(3, 1), "Three in, one spot left");
  assert.equal(spotsLine(4, 0), "Four in, game full");
  const a = quest({ title: "Conquer Leeds", step: "silver", xp: 600 });
  const b = quest({ slug: "b", title: "Outdoorsy", finishes: true });
  assert.equal(forecastMore({ can_scan: true, new_club: true, quests: [a, b] }), "600 XP, and it finishes Outdoorsy");
  assert.equal(forecastMore({ can_scan: true, new_club: true, quests: [a] }), "600 XP when you scan in");
  assert.ok(forecastScore({ can_scan: true, new_club: false, quests: [b] }) > forecastScore({ can_scan: true, new_club: true, quests: [] }));
  assert.equal(forecastScore({ can_scan: false, new_club: true, quests: [] }), -1);
});

test("game day: when to scan, who has, and the Streak", () => {
  const g = { day: "2026-12-28", startsAt: "2026-12-28T18:00:00Z" };
  const t = (time: string) => Date.parse(`2026-12-28T${time}:00Z`);
  assert.equal(scanTime(g, "2026-12-28", t("16:30"), false), false);
  assert.equal(scanTime(g, "2026-12-28", t("16:30"), true), true, "early, but already at the club");
  assert.equal(scanTime(g, "2026-12-28", t("17:00"), false), true);
  assert.equal(scanTime(g, "2026-12-28", t("22:00"), false), true);
  assert.equal(scanTime(g, "2026-12-29", t("22:00"), true), false);
  const p = (scanned: boolean, status = "in") => ({ status, scanned });
  assert.equal(scannedLine([p(false), p(false)]), null);
  assert.equal(scannedLine([p(true), p(true), p(false), p(false, "out")]), "Two of three scanned in");
  assert.equal(scannedLine([p(true), p(true)]), "Everyone scanned in");
  assert.equal(streakLine("2026-12-28", true), "Safe this week");
  assert.equal(streakLine("2026-12-28", false), "Scan by Sunday to keep it");
  assert.equal(streakLine("2027-01-03", false), "Scan today to keep it");
});
