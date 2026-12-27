/** Words and dates for Home, the calendar and crews. No network in here, so it's all easy to test. */
import { inWords } from "./visit.ts";

const TZ = "Europe/London";
const noon = (day: string) => new Date(`${day}T12:00:00Z`);

/** Whole days from one London day to another. */
export const daysBetween = (from: string, to: string) => Math.round((noon(to).getTime() - noon(from).getTime()) / 86_400_000);

export const addDays = (day: string, n: number) => {
  const d = noon(day);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

export const weekday = (day: string, style: "long" | "short" = "long") => noon(day).toLocaleDateString("en-GB", { weekday: style, timeZone: "UTC" });

export const cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

/** "6pm", or "6:30pm". */
export function clock(iso: string): string {
  const p = new Intl.DateTimeFormat("en-GB", { hour: "numeric", minute: "2-digit", hour12: true, timeZone: TZ }).formatToParts(new Date(iso));
  const get = (t: string) => p.find((x) => x.type === t)?.value ?? "";
  const hour = String(Number(get("hour")) || 12);
  const m = get("minute");
  return `${hour}${m === "00" ? "" : `:${m}`}${get("dayPeriod").toLowerCase().replace(/[^apm]/g, "")}`;
}

/** Home's title: "Three days to Leeds". */
export function countdown(today: string, day: string, town: string | null): string {
  const n = daysBetween(today, day);
  const place = town ?? "your game";
  if (n <= 0) return town ? `${town} today` : "Game day";
  if (n === 1) return town ? `${town} tomorrow` : "Playing tomorrow";
  return `${cap(inWords(n))} days to ${place}`;
}

/** "Saturday at 6pm", or "Sat 30 Jan at 6pm" once it's more than a week off. */
export function gameWhen(today: string, day: string, startsAt: string | null): string {
  const n = daysBetween(today, day);
  const date = n === 0 ? "Today" : n === 1 ? "Tomorrow" : n > 1 && n < 7 ? weekday(day) : noon(day).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }).replace(",", "");
  return startsAt ? `${date} at ${clock(startsAt)}` : date;
}

type Someone = { handle: string; name?: string | null; me?: boolean };
/** What to call someone in a sentence: You, their first name, or their username. */
export const callOf = (p: Someone) => (p.me ? "You" : p.name?.trim().split(/\s+/)[0] || p.handle);

/** "You, Amy and Jon", or "You, Amy and three others". You always come first. */
export function listNames(people: Someone[]): string {
  const names = [...people].sort((a, b) => Number(!!b.me) - Number(!!a.me)).map(callOf);
  if (names.length <= 1) return names[0] ?? "";
  if (names.length <= 3) return `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;
  return `${names.slice(0, 2).join(", ")} and ${inWords(names.length - 2)} others`;
}

/** Who has a spot, and how many are left. */
export function whoLine(people: Someone[], spotsLeft: number): string {
  const who = people.length === 1 && people[0]!.me ? "Just you so far" : listNames(people);
  return `${who}.${spotsLeft > 0 ? ` ${cap(inWords(spotsLeft))} ${spotsLeft === 1 ? "spot" : "spots"} left.` : ""}`;
}

export type ForecastQuest = {
  slug: string;
  title: string;
  audience: "player" | "crew";
  coin_style: "metal" | "glass" | "trophy";
  from: number;
  to: number;
  goal: number | null;
  finishes: boolean;
  step: "bronze" | "silver" | "gold" | null;
  xp: number;
};
export type Forecast = { can_scan: boolean; new_club: boolean; quests: ForecastQuest[] };

/** The one thing a visit does that's most worth saying. */
export function forecastLine(f: Forecast | null | undefined): { quest: ForecastQuest | null; title: string; line: string | null } | null {
  if (!f || !f.can_scan) return null;
  const q = f.quests[0];
  if (!q) return f.new_club ? { quest: null, title: "A new club for you", line: "Its coin is waiting at the desk" } : null;
  const place = q.title.replace(/^Conquer /, "");
  const title = q.finishes && q.step !== "gold" ? `Finishes ${q.title}` : q.step ? `Takes ${place} to ${cap(q.step)}` : q.title;
  const line = q.xp > 0 ? `${q.xp.toLocaleString("en-GB")} XP when you scan in` : `Takes you to ${q.to}${q.goal ? ` of ${q.goal}` : ""}`;
  return { quest: q, title, line };
}

/** What the next game does for the quest on Home, or null when it does nothing. */
export function gameHelps(f: Forecast | null | undefined, slug: string, today: string, day: string): string | null {
  const q = f?.quests.find((x) => x.slug === slug);
  if (!q) return null;
  const n = daysBetween(today, day);
  const game = n === 0 ? "Today’s game" : n === 1 ? "Tomorrow’s game" : n < 7 ? `${weekday(day)}’s game` : "Your next game";
  return q.finishes ? `${game} finishes it` : q.step ? `${game} takes it to ${cap(q.step)}` : `${game} helps`;
}

/** "bagged a club on Tuesday". Days, never times. */
export function newsLine(it: { kind: "bagged" | "quest"; day: string }, today: string): string {
  const n = daysBetween(it.day, today);
  const when = n <= 0 ? "today" : n === 1 ? "yesterday" : n < 7 ? `on ${weekday(it.day)}` : `on ${noon(it.day).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" })}`;
  return `${it.kind === "bagged" ? "bagged a club" : "finished a quest"} ${when}`;
}

/** A month as rows of seven, Monday first, with null for the days outside it. `month` is YYYY-MM. */
export function monthGrid(month: string): (string | null)[] {
  const first = `${month}-01`;
  const lead = (noon(first).getUTCDay() + 6) % 7;
  const next = addMonths(month, 1);
  const count = daysBetween(first, `${next}-01`);
  const cells: (string | null)[] = [...Array<null>(lead).fill(null), ...Array.from({ length: count }, (_, i) => addDays(first, i))];
  while (cells.length % 7) cells.push(null);
  return cells;
}

export function addMonths(month: string, n: number): string {
  const [y, m] = month.split("-").map(Number) as [number, number];
  const d = new Date(Date.UTC(y, m - 1 + n, 1, 12));
  return d.toISOString().slice(0, 7);
}

/** "January", with the year when it isn't this one. */
export function monthTitle(month: string, today: string): string {
  const name = noon(`${month}-01`).toLocaleDateString("en-GB", { month: "long", timeZone: "UTC" });
  return month.slice(0, 4) === today.slice(0, 4) || daysBetween(today, `${month}-01`) < 200 && month > today.slice(0, 7) ? name : `${name} ${month.slice(0, 4)}`;
}

type Added = Someone & { added: number };
/** "Amy leads with 3", from the hunters in a Crew Quest (most first). */
export function leaderLine(hunters: Added[]): string | null {
  const top = hunters[0];
  if (!top || top.added < 1) return null;
  return top.me ? `You lead with ${top.added}` : `${callOf(top)} leads with ${top.added}`;
}

/** Under a Crew Quest a scan has just moved: "You’re in. Two more and it’s yours". */
export function crewLeft(q: { progress: number; goal: number | null; completed: boolean }): string {
  if (q.completed) return "Finished, and the coin is yours";
  const left = (q.goal ?? 0) - q.progress;
  // The crew has the number, but not enough different hunters yet.
  if (left <= 0) return "You’re in. One more hunter finishes it";
  return `You’re in. ${cap(inWords(left))} more and it’s yours`;
}

/** Why a crew name can't be used, in words. Null when it's fine. */
export function crewNameProblem(result: string): string | null {
  switch (result) {
    case "ok":
    case "created":
    case "renamed":
      return null;
    case "length":
      return "Use between 2 and 20 letters.";
    case "characters":
      return "Letters, numbers and spaces only, please.";
    case "blocked":
      return "That name’s blocked. Try a cleaner one.";
    case "reserved":
      return "That name’s taken by PadelHunt. Try another.";
    case "already_in_crew":
      return "You’re already in a crew.";
    case "not_captain":
      return "Only the crew’s captain can change its name.";
    case "held":
      return "Your account can’t do that right now.";
    default:
      return "Couldn’t save it. Try again.";
  }
}
