/** Words and sums for matches, tables, Seasons and head-to-heads. No network in here, so it's all easy to test. */
import { callOf, cap, clock, daysBetween, gameWhen, londonClock, weekday } from "./plan-words.ts";
import { inWords, nth, nthWord } from "./visit.ts";

export type Sets = [number, number][];
type Someone = { handle: string; name?: string | null; me?: boolean } | null;
export type Won = "us" | "them" | "draw";

const call = (p: Someone) => (p ? callOf(p) : "Your guest");
const lower = (t: string) => t.charAt(0).toLowerCase() + t.slice(1);
export const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
/** "Two weeks": a small count as a word, to start a line. */
export const Count = (n: number, one: string, many = `${one}s`) => `${cap(inWords(n))} ${n === 1 ? one : many}`;

/** "You and Finn". You always come first, and someone who hasn't joined yet is your guest. */
export const pairName = (p: Someone[]) => {
  const names = [...p].sort((a, b) => Number(!!b?.me) - Number(!!a?.me)).map(call);
  return names.length > 1 ? `${names[0]} and ${names[1] === "Your guest" ? "your guest" : names[1]}` : (names[0] ?? "");
};
/** "You and Jon against Tom and Mia". */
export const againstLine = (us: Someone[], them: Someone[]) => `${pairName(us)} against ${them.some(Boolean) ? pairName(them).replace(/^You /, "you ") : "to be picked"}`;

/* ---------- a score ---------- */

/** Enough games for someone to have won it. */
const setDone = (a: number, b: number) => Math.max(a, b) >= 6 && (Math.abs(a - b) >= 2 || Math.max(a, b) === 7);

/** The sets that have been filled in: both numbers there, and no gap before them. */
export function filled(typed: [string, string][]): Sets {
  const out: Sets = [];
  for (const [a, b] of typed) {
    if (a === "" || b === "") break;
    out.push([Number(a), Number(b)]);
  }
  return out;
}

/** The third column is another set until a number above 7 goes in, and then it's the decider (Sam, 29 Dec). */
export const isDecider = (set: [number | string, number | string] | undefined) => !!set && set.some((n) => n !== "" && Number(n) > 7);

/** Who the sets say won, from our side. The same sums as the server: a last set cut short doesn't count. */
export function whoWon(sets: Sets, finished = true): Won | null {
  if (!sets.length) return null;
  let us = 0;
  let them = 0;
  sets.forEach(([a, b], i) => {
    if (!finished && i === sets.length - 1 && !setDone(a, b)) return;
    if (a > b) us++;
    if (b > a) them++;
  });
  return us > them ? "us" : them > us ? "them" : "draw";
}

/** Can this be sent? A draw only when time ran out. */
export const scoreReady = (sets: Sets, finished: boolean) => (finished ? sets.length > 1 && whoWon(sets) !== "draw" : sets.length > 0);

/** "You and Jon win". */
export const winTitle = (won: Won, us: Someone[], them: Someone[]) => (won === "draw" ? "It’s a draw" : `${pairName(won === "us" ? us : them)} win`);
/** Under it: who gets the points. */
export function winLine(won: Won, kind: "crew" | "rival" | "league" | "game", us: { handle: string; name?: string | null; me?: boolean; guest?: boolean }[], them: typeof us): string {
  if (kind === "game") return "Just for the four of you";
  const winners = won === "us" ? us : them;
  if (won === "draw") return kind === "crew" ? "1 point each" : "1 point for each Crew";
  const paid = winners.filter((p) => !p.guest);
  const who = [...paid].sort((a, b) => Number(!!b.me) - Number(!!a.me)).map((p) => lowerYou(callOf(p)));
  if (kind === "crew") return who.length ? `3 points for ${who.join(" and ")}` : "No points for guests";
  return `3 points for ${who.join(", ")} and ${won === "us" ? "your" : "their"} Crew`;
}
const lowerYou = (t: string) => (t === "You" ? "you" : t);

/** "6-4, 3-6, 10-7". */
export const setsLine = (sets: Sets | null) => (sets ?? []).map(([a, b]) => `${a}-${b}`).join(", ");
/** "Won 6-3, 6-4", or "Drew 6-4, 3-6, out of time". */
export const resultLine = (m: { result: "won" | "lost" | "draw" | null; sets: Sets | null; finished: boolean }) =>
  `${m.result === "won" ? "Won" : m.result === "lost" ? "Lost" : "Drew"} ${setsLine(m.sets)}${m.finished ? "" : ", out of time"}`;

/** Why a score or a match couldn't be saved. Null when it worked. */
export function matchProblem(result: string): string | null {
  switch (result) {
    case "sent":
    case "saved":
    case "confirmed":
    case "in":
    case "out":
    case "on":
    case "off":
    case "booked":
    case "declined":
    case "made":
    case "joined":
      return null;
    case "no_crew":
      return "You need a Crew for this.";
    case "no_crew_there":
      return "You can’t challenge that Crew.";
    case "pro":
      return "Crew Matches come with Hunter Pro.";
    case "held":
      return "Your account can’t do that right now.";
    case "players":
      return "Pick four different players.";
    case "guests":
      return "Only one guest on each side.";
    case "too_many":
      return "You’ve got a lot of matches waiting. Play a few first.";
    case "asked_lately":
      return "They said not this time. Ask again in a week.";
    case "already":
      return "They’ve already got a challenge from you.";
    case "too_new":
      return "They need to be in your Crew for a week first.";
    case "past":
      return "That time’s already gone.";
    case "too_far":
      return "Pick a date in the next six months.";
    case "no_club":
      return "Pick a club first.";
    case "link":
      return "That booking link doesn’t look right.";
    case "lately":
      return "You’ve only just reminded them.";
    case "score":
      return "Check the numbers.";
    case "sets":
      return "Add at least one set.";
    case "level":
      return "It’s level. Add the last set, or say you ran out of time.";
    case "no_scan":
      return "One of you needs to scan in first.";
    case "too_late":
      return "It’s too late to add this score.";
    case "league_over":
      return "Pick a day before the League ends.";
    case "closed":
      return "That’s changed since you opened it.";
    case "not_yours":
      return "That’s already been dealt with.";
    default:
      return "Couldn’t do that. Check your signal and try again.";
  }
}

/* ---------- the match page ---------- */

/** "Thursday at 7pm", or "Sat 30 January at 7pm" once it's more than a week away. */
export const matchWhen = (iso: string, today: string) => gameWhen(today, londonClock(iso).day, iso);
/** "7pm to 8:30pm". */
export const matchSpan = (iso: string) => `${clock(iso)} to ${clock(new Date(new Date(iso).getTime() + 90 * 60_000).toISOString())}`;

/** Free on Thursday, or nothing said yet. */
export const freeOn = (day: string | null | undefined, today: string) => (!day ? "Hasn’t said when" : `Free ${freeDay(day, today)}`);
const freeDay = (day: string, today: string) => {
  const n = daysBetween(today, day);
  return n <= 0 ? "today" : n === 1 ? "tomorrow" : `${n < 7 ? "on" : "next"} ${weekday(day)}`;
};

/** Where it counts, as [title, line]. */
export function countsLine(m: { kind: "crew" | "rival" | "league"; us: { crew: { name: string } }; them: { crew: { name: string } } }): [string, string] {
  if (m.kind === "crew") return ["It counts in your Crew table", `Inside ${m.us.crew.name}`];
  return [m.kind === "league" ? "It counts in the League" : "It counts in Rivals", `${m.us.crew.name} against ${m.them.crew.name}`];
}

/** "Waiting for two players". */
export const waitingLine = (left: number) => (left === 1 ? "Waiting for one player" : `Waiting for ${inWords(left)} players`);

/** "New for three of you". */
export const newForLine = (n: number, mine: boolean) => (n >= 4 ? "New for all four of you" : n > 1 ? `New for ${inWords(n)} of you` : n === 1 ? (mine ? "New for you" : "New for one of you") : null);

/** Why a match is off. */
export function offLine(reason: string | null): string {
  switch (reason) {
    case "declined":
      return "They said not this time";
    case "called_off":
      return "It’s been called off";
    case "no_answer":
      return "Nobody answered in time";
    case "no_scan":
      return "Nobody scanned in";
    case "no_score":
      return "No score was added";
    case "not_played":
      return "It wasn’t played";
    default:
      return "It’s off";
  }
}

/* ---------- tables ---------- */

export const place = (rank: number) => nth(rank);
/** "Two points ahead of Jon", under your place in the Crew table. */
export function placeLine(rows: { rank: number; pts: number; me?: boolean; handle: string; name?: string | null }[]): string | null {
  const me = rows.find((r) => r.me);
  const others = rows.filter((r) => !r.me);
  if (!me || !others.length) return null;
  const near = me.rank === 1 ? others.reduce((a, b) => (b.pts > a.pts ? b : a)) : others.filter((r) => r.rank < me.rank).reduce((a, b) => (b.pts < a.pts ? b : a), others[0]!);
  const gap = Math.abs(near.pts - me.pts);
  if (!gap) return `Level with ${callOf(near)}`;
  return `${Count(gap, "point")} ${me.rank === 1 ? "ahead of" : "behind"} ${callOf(near)}`;
}
/** "5 points ahead", "6 points behind" or "All level". */
export const gapLine = (us: number, them: number) => (us === them ? "All level" : `${plural(Math.abs(us - them), "point")} ${us > them ? "ahead" : "behind"}`);

/** The Season in one line: "47 Season points, 8 behind Tom". */
export function seasonGap(c: { ahead: (NonNullable<Someone> & { by: number }) | null; behind: (NonNullable<Someone> & { by: number }) | null }): string | null {
  const x = c.ahead ?? c.behind;
  if (!x) return null;
  return x.by ? `${x.by} ${c.ahead ? "behind" : "ahead of"} ${callOf(x)}` : `level with ${callOf(x)}`;
}

/** "Two draws and three losses", or null when there are none. */
export function restLine(t: { d: number; l: number }): string | null {
  const bits = [t.d ? Count(t.d, "draw") : null, t.l ? Count(t.l, "loss", "losses") : null].filter((x): x is string => !!x);
  return bits.length ? bits.map((b, i) => (i ? lower(b) : b)).join(" and ") : null;
}
/** "Two wins, one draw". */
export const recordLine = (t: { w: number; d: number; l: number }) =>
  [t.w ? Count(t.w, "win") : null, t.d ? Count(t.d, "draw") : null, t.l ? Count(t.l, "loss", "losses") : null]
    .filter((x): x is string => !!x)
    .map((b, i) => (i ? lower(b) : b))
    .join(", ");

/** "You’ve won three in a row", or how the last one went. */
export function runLine(run: { kind: "w" | "d" | "l"; n: number } | null, them: string): string | null {
  if (!run) return null;
  if (run.kind === "d") return run.n > 1 ? `The last ${inWords(run.n)} were draws` : "The last one was a draw";
  const who = run.kind === "w" ? "You" : them;
  return run.n > 1 ? `${who}${run.kind === "w" ? "’ve" : " has"} won ${inWords(run.n)} in a row` : `${who} won the last one`;
}

/** The win screen's two lines: "You and Jon" / "take it". */
export const takeIt = (won: Won, us: Someone[], them: Someone[]): [string, string] => (won === "draw" ? ["It’s a", "draw"] : [pairName(won === "us" ? us : them), "take it"]);

/** "Third in", for the Season's win screen. */
export const finishedIn = (rank: number) => `${nthWord(rank)} in`;
/** "4th and 5th", "6th to 10th": the app-wide prizes, with equal ones joined. */
export function prizeRows(coins: number[]): [string, number][] {
  const out: [string, number][] = [];
  for (let i = 0; i < coins.length; ) {
    let j = i;
    while (coins[j + 1] === coins[i]) j++;
    out.push([j === i ? nth(i + 1) : j === i + 1 ? `${nth(i + 1)} and ${nth(j + 1)}` : `${nth(i + 1)} to ${nth(j + 1)}`, coins[i]!]);
    i = j + 1;
  }
  return out;
}

/** Why a Crew couldn't enter a League. Null when it worked. */
export function leagueProblem(result: string): string | null {
  switch (result) {
    case "entered":
    case "started":
    case "left":
    case "saved":
      return null;
    case "not_captain":
      return "Only your captain can do that.";
    case "pro":
      return "City Leagues come with Hunter Pro.";
    case "other_city":
      return "Your Crew plays in another city.";
    case "already":
      return "Your Crew’s already in a League.";
    case "too_few":
      return "You need eight players to enter.";
    case "pairs":
    case "players":
      return "Check your pairs. Everyone can only be in one.";
    case "too_new":
      return "They need to be in your Crew for a week first.";
    case "closed":
      return "This League has started.";
    default:
      return "Couldn’t do that. Try again.";
  }
}

/* ---------- a match in a list ---------- */

type Listed = {
  stage: string;
  kind: "crew" | "rival" | "league";
  i_play: boolean;
  my_answer: "in" | "out" | null;
  can_pick: boolean;
  can_confirm: boolean;
  we_started: boolean;
  suggested_by: Someone;
  starts_at: string | null;
  score_by: string | null;
  sets: Sets | null;
  finished: boolean;
  result: "won" | "lost" | "draw" | null;
  off_reason: string | null;
  us: { crew: { name: string }; players: Someone[]; answers: { answer: string | null }[] };
  them: { crew: { name: string }; players: Someone[]; answers: { answer: string | null }[] };
};
export const stillToSay = (m: Pick<Listed, "us" | "them">) => [...m.us.answers, ...m.them.answers].filter((a) => a.answer !== "in").length;
/** One match as a row: its title, who's in it, and whether it's waiting on you. */
export function matchRow(m: Listed, today: string): { title: string; line: string; mine: boolean } {
  const who = m.them.players.some(Boolean) ? againstLine(m.us.players, m.them.players) : `${pairName(m.us.players)} against ${m.them.crew.name}`;
  const when = m.starts_at ? matchWhen(m.starts_at, today) : null;
  const row = (title: string, mine = false, line = who) => ({ title, line, mine });
  switch (m.stage) {
    case "choosing":
      return m.can_pick && !m.we_started ? row(`${m.them.crew.name} challenge you`, true, "Pick your two players") : row("Waiting for their two", false);
    case "no_time":
      return row("Pick a time", m.i_play);
    case "waiting":
      return m.i_play && !m.my_answer ? row(when ?? "Are you in?", true, m.suggested_by && !m.suggested_by.me ? `${callOf(m.suggested_by)} asks if you’re in` : "Are you in?") : row(when ?? "No time yet", false, waitingLine(stillToSay(m)));
    case "book":
      return row(when ?? "Book your court", m.i_play, "Everyone’s in. Time to book");
    case "ready":
      return row(when ?? "Coming up");
    case "scan":
      return row("Scan in", m.i_play, who);
    case "score":
      return row("Add the score", m.i_play);
    case "confirm":
      return m.can_confirm ? row("Check the score", true) : row("Waiting for the captain", false);
    case "counted":
      return row(resultLine(m));
    default:
      return row(offLine(m.off_reason));
  }
}
