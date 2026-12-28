/** Words and sums for crew tables and fixtures. No network in here, so it's all easy to test. */
import { callOf, cap } from "./plan-words.ts";
import { inWords, nth } from "./visit.ts";

export type Sets = [number, number][];
type Someone = { handle: string; name?: string | null; me?: boolean };
type Row = { rank: number; pts: number; me?: boolean; handle?: string; name?: string | null };

/** "You and Finn". */
export const pairName = (p: Someone[]) => [...p].sort((a, b) => Number(!!b.me) - Number(!!a.me)).map(callOf).join(" and ");

const isDone = (a: number, b: number) => Math.max(a, b) >= 6 && (Math.abs(a - b) >= 2 || Math.max(a, b) === 7);

/** Who the sets say won, from our side. The same sums as the server: a last set cut short doesn't count. Null when there's nothing to go on. */
export function whoWon(sets: Sets, finished = true): "us" | "them" | "draw" | null {
  if (!sets.length) return null;
  let us = 0;
  let them = 0;
  sets.forEach(([a, b], i) => {
    if (!finished && i === sets.length - 1 && !isDone(a, b)) return;
    if (a > b) us++;
    if (b > a) them++;
  });
  return us > them ? "us" : them > us ? "them" : "draw";
}

/** The sets that have been filled in: both numbers there, and no gap before them. */
export function filled(typed: [string, string][]): Sets {
  const out: Sets = [];
  for (const [a, b] of typed) {
    if (a === "" || b === "") break;
    out.push([Number(a), Number(b)]);
  }
  return out;
}

/** What a score does, as it's being typed: "You and Finn win". */
export function scoreTitle(won: ReturnType<typeof whoWon>, us: Someone[], them: Someone[]): string {
  if (won === "draw") return "It’s a draw";
  if (won == null) return "Tap in the games";
  return `${pairName(won === "us" ? us : them)} win`;
}
export const scorePoints = (won: ReturnType<typeof whoWon>) => (won == null ? "Leave the third set empty if you didn’t play it" : won === "draw" ? "1 point each, once it’s agreed" : "3 points each, once it’s agreed");

const points = (n: number) => `${cap(inWords(n))} ${n === 1 ? "point" : "points"}`;

/** Under the big number: "Two points behind Amy". */
export function placeLine(rows: Row[]): string | null {
  const me = rows.find((r) => r.me);
  if (!me) return null;
  const top = rows.filter((r) => !r.me && r.rank === 1);
  if (me.rank === 1) {
    const next = rows.find((r) => !r.me);
    if (!next) return null;
    if (next.rank === 1) return top.length > 1 ? "Level at the top" : `Level with ${callOf(next as Someone)}`;
    const gap = me.pts - next.pts;
    return gap ? `${points(gap)} ahead of ${callOf(next as Someone)}` : `Just ahead of ${callOf(next as Someone)}`;
  }
  const gap = top[0]!.pts - me.pts;
  if (!gap) return top.length === 1 ? `Just behind ${callOf(top[0] as Someone)}` : "Just off the top";
  return top.length === 1 ? `${points(gap)} behind ${callOf(top[0] as Someone)}` : `${points(gap)} off the top`;
}
/** The same for crews: "Two points off the top". */
export function rivalLine(rows: { us: boolean; pts: number; rank: number }[]): string | null {
  const us = rows.find((r) => r.us);
  const others = rows.filter((r) => !r.us);
  if (!us || !others.length) return null;
  const best = Math.max(...others.map((r) => r.pts));
  const gap = us.pts - best;
  if (us.rank > 1) return gap ? `${points(-gap)} off the top` : "Just off the top";
  return gap ? `${points(gap)} clear at the top` : "At the top, just";
}

export const place = (rank: number) => nth(rank);
/** "You’re second". */
export const placeWord = (rank: number) => ["", "top", "second", "third", "fourth", "fifth", "sixth", "seventh", "eighth"][rank] ?? nth(rank);

/** "You lead 7 points to 4". */
export const headLine = (us: number, them: number) => (us === them ? `Level at ${us} points each` : us > them ? `You lead ${us} points to ${them}` : `They lead ${them} points to ${us}`);

/** "One coming up, one to answer". */
export function fixturesLine(coming: number, toAnswer: number): string {
  const bits = [coming ? `${inWords(coming)} coming up` : null, toAnswer ? `${inWords(toAnswer)} to answer` : null].filter(Boolean);
  return bits.length ? cap(bits.join(", ")) : "None coming up";
}

/** Points for both sides from our result in each match. */
export function courtPoints(courts: (3 | 1 | 0)[]): [number, number] {
  return courts.reduce<[number, number]>(([a, b], us) => [a + us, b + (us === 3 ? 0 : us === 1 ? 1 : 3)], [0, 0]);
}
/** "Won one, drew one". */
export function courtsLine(courts: (3 | 1 | 0)[]): string {
  const n = (v: number) => courts.filter((c) => c === v).length;
  return cap([n(3) ? `won ${inWords(n(3))}` : null, n(1) ? `drew ${inWords(n(1))}` : null, n(0) ? `lost ${inWords(n(0))}` : null].filter(Boolean).join(", "));
}

/** Everyone who's playing, paired off in order, one pair a match. */
export function pairUp<T>(people: T[], courts: number): T[][] {
  return Array.from({ length: courts }, (_, i) => people.slice(i * 2, i * 2 + 2));
}
/** The next way to split the same players into pairs. With four there are three ways, so three taps come back round. */
export function nextPairs<T>(people: T[]): T[] {
  if (people.length < 3) return people;
  const [first, ...rest] = people;
  return [first!, ...rest.slice(1), rest[0]!];
}

/** Why a crew score or fixture couldn't be saved. Null when it worked. */
export function leagueProblem(result: string): string | null {
  switch (result) {
    case "sent":
    case "agreed":
    case "on":
    case "off":
    case "in":
    case "out":
    case "declined":
      return null;
    case "no_crew":
      return "You need a crew for this.";
    case "asked_lately":
      return "They said not this time. You can ask them again in a week.";
    case "not_captain":
      return "Only your captain can do that.";
    case "no_club":
      return "Pick a club first.";
    case "day":
      return "You can add scores for the last two weeks.";
    case "players":
      return "Pick four different hunters from your crew.";
    case "score":
      return "That score doesn’t look right. Check the numbers.";
    case "too_many":
      return "That’s a lot in one go. Try again tomorrow.";
    case "past":
      return "That time’s already gone. Pick a later one.";
    case "too_far":
      return "Pick a date in the next six months.";
    case "already":
      return "You’ve already got a challenge with them.";
    case "full":
      return "Every spot’s taken.";
    case "too_soon":
      return "You can add the score once it’s been played.";
    case "counted":
      return "That score’s already agreed.";
    case "not_yours":
      return "That’s already been dealt with.";
    case "held":
      return "Your account can’t do that right now.";
    default:
      return "Couldn’t do that. Check your signal and try again.";
  }
}
