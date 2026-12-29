/** Words for free days, last-minute courts, quest plans and club events. No network in here, so it's all easy to test. */
import { pounds } from "./hours.ts";
import { addDays, callOf, cap, clock, daysBetween, gameWhen, listNames, londonClock, longDay, weekday } from "./plan-words.ts";
import { inWords } from "./visit.ts";

export const PARTS = ["morning", "afternoon", "evening"] as const;
export type Part = (typeof PARTS)[number];
type Slot = { day: string; part: Part };
type Someone = { handle: string; name?: string | null; me?: boolean };

export const slotKey = (s: Slot) => `${s.day} ${s.part}`;
export const slotOf = (key: string): Slot => ({ day: key.slice(0, 10), part: key.slice(11) as Part });

/** Which part of the day a time falls in: the same hours the server uses. */
export function partOf(iso: string): Part {
  const h = Number(londonClock(iso).time.slice(0, 2));
  return h < 12 ? "morning" : h < 17 ? "afternoon" : "evening";
}

/** When a game in this part of the day would start, before anyone picks a time. */
export const partTime = (p: Part) => (p === "morning" ? "10:00" : p === "afternoon" ? "14:00" : "19:00");

/** Copies the first week over the ones after it, for "Same every week". */
export function repeatWeek(keys: Iterable<string>, today: string, weeks = 4): Set<string> {
  const first = [...keys].map(slotOf).filter((s) => daysBetween(today, s.day) >= 0 && daysBetween(today, s.day) < 7);
  const out = new Set<string>();
  for (let w = 0; w < weeks; w++) for (const s of first) out.add(slotKey({ day: addDays(s.day, w * 7), part: s.part }));
  return out;
}

/** "You’re free on four days", counting the next four weeks, or this week when it repeats. */
export function freeLine(slots: Slot[], weekly: boolean, today: string): string {
  const days = new Set(slots.filter((s) => !weekly || daysBetween(today, s.day) < 7).map((s) => s.day)).size;
  if (!days) return "Say when you can play";
  return `You’re free ${days === 1 ? "one day" : `on ${inWords(days)} days`}${weekly ? " a week" : ""}`;
}

/** "Four of you are free on Thursday evening". */
export function matchTitle(people: number, s: Slot, today: string): string {
  const n = daysBetween(today, s.day);
  const day = n === 0 ? (s.part === "evening" ? "tonight" : `this ${s.part}`) : n === 1 ? `tomorrow ${s.part}` : n < 7 ? `on ${weekday(s.day)} ${s.part}` : `on ${longDay(s.day).split(" ").slice(0, 2).join(" ")}, ${s.part}`;
  return `${cap(inWords(people))} of you are free ${day}`;
}

/* ---------- distance and money ---------- */

/** "3 miles" or "1.8 miles". */
export function milesLine(metres: number | null | undefined): string | null {
  if (metres == null) return null;
  const m = metres / 1609.344;
  if (m < 0.2) return "right here";
  const t = m < 10 ? m.toFixed(1).replace(/\.0$/, "") : String(Math.round(m));
  return `${t} ${t === "1" ? "mile" : "miles"}`;
}
/** "Leeds, 3 miles". */
export const awayLine = (place: string | null, metres: number | null | undefined) => [place, milesLine(metres)].filter(Boolean).join(", ") || "UK";

export const priceLine = (pence: number | null) => (pence == null ? null : pence === 0 ? "Free" : pounds(pence));

/** "£36, or £9 each". Not split when it doesn't come out in pence, or it's free. */
export const courtPrice = (pence: number | null): string | null => (pence == null ? null : pence === 0 ? "Free" : pence % 4 ? pounds(pence) : `${pounds(pence)}, or ${pounds(pence / 4)} each`);

/* ---------- last-minute courts ---------- */

/** "Tonight at 7:30pm". */
export function courtWhen(iso: string, today: string): string {
  const { day } = londonClock(iso);
  return day === today && partOf(iso) === "evening" ? `Tonight at ${clock(iso)}` : gameWhen(today, day, iso);
}

/** "Free this evening", over the friends who could make it. */
export function freeThen(iso: string, today: string): string {
  const n = daysBetween(today, londonClock(iso).day);
  const p = partOf(iso);
  return n === 0 ? `Free this ${p}` : n === 1 ? `Free tomorrow ${p}` : `Free on ${weekday(londonClock(iso).day)} ${p}`;
}

/** "Three friends are free then". */
export const friendsFree = (n: number) => (n === 1 ? "One friend is free then" : `${cap(inWords(n))} friends are free then`);

/** "Said yes a minute ago". */
export function agoLine(what: string, iso: string, now: number): string {
  const m = Math.floor((now - new Date(iso).getTime()) / 60_000);
  const ago = m < 1 ? "just now" : m === 1 ? "a minute ago" : m < 60 ? `${m} minutes ago` : m < 120 ? "an hour ago" : m < 1440 ? `${Math.floor(m / 60)} hours ago` : "yesterday";
  return `${what} ${ago}`;
}

/* ---------- quest plans ---------- */

/** "Sat 24 January". */
export const shortDate = (day: string) => `${weekday(day, "short")} ${shortDay(day)}`;
/** "24 January". */
export const shortDay = (day: string) => longDay(day).split(" ").slice(1).join(" ");

/** Why a club is in the plan, or null when there's nothing worth saying. */
export function visitWhy(v: { game_id?: string | null; friends?: Someone[]; club: { also?: string | null; finishes?: boolean; friends_been?: number; first_in_town?: boolean; town?: string | null } }): string | null {
  if (v.game_id) return "Already in your calendar";
  if (v.friends?.length) return v.friends.length > 2 ? `${cap(inWords(v.friends.length))} friends are free too` : `${listNames(v.friends)} ${v.friends.length === 1 ? "is" : "are"} free too`;
  return clubWhy(v.club);
}
export function clubWhy(c: { also?: string | null; finishes?: boolean; friends_been?: number; first_in_town?: boolean; town?: string | null; new_club?: boolean }): string | null {
  if (c.also) return `Also ${c.finishes ? "finishes" : "helps"} ${c.also}`;
  if (c.friends_been) return c.friends_been === 1 ? "A friend has been" : `${cap(inWords(c.friends_been))} friends have been`;
  if (c.first_in_town && c.town) return `Your first club in ${c.town}`;
  return c.new_club ? "New club for you" : null;
}

/** One row for each day, with its parts joined: "Morning or afternoon". */
export function byDay<T extends Slot & { friends: Someone[] }>(days: T[]): { day: string; label: string; line: string; slots: T[] }[] {
  const out = new Map<string, T[]>();
  for (const d of days) out.set(d.day, [...(out.get(d.day) ?? []), d]);
  return [...out].map(([day, slots]) => {
    const sorted = [...slots].sort((a, b) => PARTS.indexOf(a.part) - PARTS.indexOf(b.part));
    const parts = sorted.map((s) => s.part);
    const label = parts.length === 3 ? "Any time" : cap(parts.join(" or "));
    const best = [...sorted].sort((a, b) => b.friends.length - a.friends.length)[0]!;
    const with2 = best.friends.length;
    const line = !with2 ? "You’re free" : with2 === 1 ? `You and ${callOf(best.friends[0]!)} are free` : `You and ${inWords(with2)} friends are free`;
    return { day, label, line, slots: [best, ...sorted.filter((s) => s !== best)] };
  });
}

/* ---------- club events ---------- */

export const KINDS = { americano: "Americano", social: "Social", women: "Women", beginners: "Beginners", coaching: "Coaching", tournament: "Tournament", open_day: "Open day" } as const;
export type Kind = keyof typeof KINDS;
/** "adds an Americano". */
export const oneOfKind: Record<Kind, string> = {
  americano: "an Americano",
  social: "a social",
  women: "a women’s event",
  beginners: "a beginners’ event",
  coaching: "a coaching session",
  tournament: "a tournament",
  open_day: "an open day",
};
/** The kind of event someone's searching for, when the words clearly mean one. */
export function kindFrom(text: string): Kind | null {
  const t = text.trim().toLowerCase().replace(/[’']/g, "");
  if (t.length < 4) return null;
  const words: [string, Kind][] = [["americanos", "americano"], ["socials", "social"], ["womens", "women"], ["ladies", "women"], ["beginners", "beginners"], ["coaching", "coaching"], ["coached", "coaching"], ["tournaments", "tournament"], ["open days", "open_day"]];
  return words.find(([w]) => w.startsWith(t))?.[1] ?? null;
}

export const levelLine = (level: string) => (level === "beginner" ? "Beginners" : level === "improver" ? "Improvers" : level === "2-4" ? "Levels 2 to 4" : "All levels");

/** "Two hours", "90 minutes" or "3½ hours". */
export function lengthLine(from: string, to: string): string {
  const m = Math.round((new Date(to).getTime() - new Date(from).getTime()) / 60_000);
  if (m < 60 || (m < 120 && m !== 60)) return `${m} minutes`;
  const h = m / 60;
  if (m % 60 === 0) return h === 1 ? "One hour" : `${cap(inWords(h))} hours`;
  return m % 60 === 30 ? `${Math.floor(h)}½ hours` : `${Math.floor(h)} hours ${m % 60} minutes`;
}

type EventBits = { price: number | null; booking: "link" | "list"; places: number | null; taken: number | null; level: string; bagged: boolean; club: { canScan: boolean }; weekly: boolean; day: string };
/** The line that sells it: the price, then the most useful other fact. */
export function eventWhy(e: EventBits, at: "list" | "club" = "list"): string {
  const price = priceLine(e.price) ?? "See the club’s page";
  const left = e.places != null && e.taken != null ? e.places - e.taken : null;
  const more =
    left != null && left <= 0
      ? "waiting list open"
      : left != null && left <= 8
        ? `${inWords(left)} ${left === 1 ? "place" : "places"} left`
        : at === "club" && e.weekly
          ? `every ${weekday(e.day)}`
          : at === "list" && !e.bagged && e.club.canScan
            ? "new club for you"
            : at === "list"
              ? levelLine(e.level).replace(/^(All|Levels)/, (w) => w.toLowerCase()).replace(/^(Beginners|Improvers)/, (w) => w.toLowerCase())
              : null;
  return [price, more].filter(Boolean).join(", ");
}

/** "Amy and Finn are going". */
export function goingLine(friends: Someone[]): string | null {
  if (!friends.length) return null;
  return `${listNames(friends)} ${friends.length === 1 ? "is" : "are"} going`;
}

/** "Two of three, once you scan in". */
export const questCount = (q: { to: number; goal: number }) => (q.to >= q.goal ? "Finishes it, once you scan in" : `${cap(inWords(q.to))} of ${inWords(q.goal)}, once you scan in`);

/** Why a place on the list couldn't be taken. Null when it worked. */
export function joinProblem(result: string): string | null {
  switch (result) {
    case "going":
    case "waiting":
      return null;
    case "adults":
      return "This one’s for 18 and over only.";
    case "name":
      return "Use just your first name, please.";
    case "over":
      return "This one’s been and gone.";
    case "off":
      return "The club’s called this one off.";
    case "removed":
      return "The club’s taken you off this list. Give them a call.";
    case "held":
      return "Your account can’t do that right now.";
    default:
      return "Couldn’t do that. Check your signal and try again.";
  }
}

/** "now", "2m", "1h", "3d" or "2w": how long ago, beside a notification. */
export function agoShort(iso: string, now: number): string {
  const m = Math.max(0, Math.floor((now - Date.parse(iso)) / 60_000));
  return m < 1 ? "now" : m < 60 ? `${m}m` : m < 1440 ? `${Math.floor(m / 60)}h` : m < 10_080 ? `${Math.floor(m / 1440)}d` : `${Math.floor(m / 10_080)}w`;
}
