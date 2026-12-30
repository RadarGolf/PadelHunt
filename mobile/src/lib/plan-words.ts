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
  if (!q) return f.new_club ? { quest: null, title: "A new club for you", line: "Its Coin is waiting at the desk" } : null;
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
  return `${it.kind === "bagged" ? "bagged a club" : "finished a Quest"} ${when}`;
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
  if (q.completed) return "Finished, and the Coin is yours";
  const left = (q.goal ?? 0) - q.progress;
  // The crew has the number, but not enough different hunters yet.
  if (left <= 0) return "You’re in. One more Hunter finishes it";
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
    case "pro":
      return "Crews come with Hunter Pro.";
    case "already_in_crew":
      return "You’re already in a Crew.";
    case "not_captain":
      return "Only the Crew’s captain can change its name.";
    case "held":
      return "Your account can’t do that right now.";
    default:
      return "Couldn’t save it. Try again.";
  }
}

/* ---------- game day ---------- */

/** Is it time to scan in? From an hour before the start until midnight, or as soon as they're at the club. */
export const scanTime = (g: { day: string; startsAt: string | null }, today: string, now: number, here: boolean) =>
  g.day === today && (here || (!!g.startsAt && now >= new Date(g.startsAt).getTime() - 3_600_000));

/** "Two of three scanned in", once anyone has. */
export function scannedLine(players: { status: string; scanned: boolean }[]): string | null {
  const playing = players.filter((p) => p.status === "in");
  const n = playing.filter((p) => p.scanned).length;
  if (!n) return null;
  if (playing.length === 1) return "Scanned in";
  return n === playing.length ? "Everyone scanned in" : `${cap(inWords(n))} of ${inWords(playing.length)} scanned in`;
}

/** What to do about a weekly streak: nothing once they've scanned this week. */
export function streakLine(today: string, scanned: boolean): string {
  if (scanned) return "Safe this week";
  return noon(today).getUTCDay() === 0 ? "Scan today to keep it" : "Scan by Sunday to keep it";
}

/* ---------- planning a game ---------- */

/** The moment a clock in London shows this day and time, wherever the phone is. */
export function londonIso(day: string, time: string): string {
  const guess = new Date(`${day}T${time}:00Z`);
  const shown = new Date(`${londonClock(guess.toISOString()).day}T${londonClock(guess.toISOString()).time}:00Z`);
  return new Date(guess.getTime() - (shown.getTime() - guess.getTime())).toISOString();
}

/** The day and 24-hour time a clock in London shows at a moment. */
export function londonClock(iso: string): { day: string; time: string } {
  const p = new Intl.DateTimeFormat("en-GB", { year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: TZ }).formatToParts(new Date(iso));
  const get = (t: string) => p.find((x) => x.type === t)?.value ?? "00";
  return { day: `${get("year")}-${get("month")}-${get("day")}`, time: `${get("hour")}:${get("minute")}` };
}

/** Every half hour from 6am to 10:30pm, as 24-hour times. */
export const TIMES = Array.from({ length: 34 }, (_, i) => `${String(6 + Math.floor(i / 2)).padStart(2, "0")}:${i % 2 ? "30" : "00"}`);

/** On a small button: "6pm" on the hour, "6:30" on the half. */
export function timeLabel(time: string): string {
  const [h, m] = time.split(":").map(Number) as [number, number];
  return m ? `${h % 12 || 12}:${String(m).padStart(2, "0")}` : `${h % 12 || 12}${h < 12 ? "am" : "pm"}`;
}

/** "Saturday 16 January". */
export const longDay = (day: string) => noon(day).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" }).replace(",", "");

/** The day a new game starts on: the coming Saturday, or tomorrow when it's already the weekend. */
export function firstPick(today: string): string {
  const to = 6 - noon(today).getUTCDay();
  return addDays(today, to > 0 && to < 6 ? to : 1);
}

/**
 * The booking link in whatever was pasted. Booking apps share a whole message with the link inside it, and some
 * people leave the https:// off. Null when there's no web address in there.
 */
export function cleanLink(text: string): string | null {
  const t = text.trim();
  const inside = /https?:\/\/[^\s<>"]+/i.exec(t)?.[0]?.replace(/[.,!?)\]]+$/, "");
  const link = inside ?? (/^[a-z0-9-]+(\.[a-z0-9-]+)+(\/[^\s<>"]*)?$/i.test(t) ? `https://${t}` : null);
  if (!link || link.length > 500) return null;
  const secure = link.replace(/^http:/i, "https:").replace(/^https:/i, "https:");
  return siteOf(secure) ? secure : null;
}

/** "playtomic.com", from a booking link. */
export function siteOf(link: string | null | undefined): string | null {
  const host = /^https:\/\/([a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,})(?::\d+)?(?:[/?#]|$)/i.exec(link ?? "")?.[1];
  return host ? host.toLowerCase().replace(/^www\./, "") : null;
}

/** "Three in, one spot left". */
export const spotsLine = (taken: number, left: number) => `${cap(inWords(taken))} in, ${left <= 0 ? "game full" : `${inWords(left)} ${left === 1 ? "spot" : "spots"} left`}`;

/** Under a forecast: "600 XP, and it finishes Outdoorsy". */
export function forecastMore(f: Forecast | null | undefined): string | null {
  const line = forecastLine(f);
  if (!line) return null;
  const next = f!.quests[1];
  if (!next) return line.line;
  const also = `it ${next.finishes ? "finishes" : "helps"} ${next.title}`;
  const xp = line.quest?.xp ?? 0;
  return xp > 0 ? `${xp.toLocaleString("en-GB")} XP, and ${also}` : cap(also.slice(3));
}

/** How much a club would do for your quests, for putting the best first. */
export function forecastScore(f: Forecast | null | undefined): number {
  if (!f || !f.can_scan) return -1;
  return f.quests.reduce((n, q) => n + (q.finishes ? 100 : q.step ? 60 : 5), f.new_club ? 10 : 0);
}

/** Why a game couldn't be planned or changed, in words. Null when it worked. */
export function planProblem(result: string): string | null {
  switch (result) {
    case "planned":
    case "changed":
      return null;
    case "past":
      return "That time’s already gone. Pick a later one.";
    case "too_far":
      return "That’s more than a year away. Pick a closer day.";
    case "spots":
      return "More people than that already have a spot.";
    case "note":
      return "Try different words in your note.";
    case "booking_url":
      return "That booking link doesn’t look right. Copy it again.";
    case "no_club":
      return "Pick a club for your game.";
    case "too_many":
      return "You’ve got a lot of games planned. Play a few first.";
    case "not_found":
      return "That game’s been called off.";
    case "held":
      return "Your account can’t do that right now.";
    default:
      return "Couldn’t save it. Check your signal and try again.";
  }
}

/** What happened when someone answered a game, when it isn't simply what they asked for. */
export function answerProblem(result: string | null, host: string): string {
  switch (result) {
    case "full":
      return "It’s full now. If a spot opens up, try again.";
    case "past":
      return "This one’s been played.";
    case "cancelled":
      return "It’s been called off.";
    case "ask_host":
      return `${host} picks who plays. Tap Interested and they’ll see you.`;
    case "held":
      return "Your account can’t do that right now.";
    default:
      return "Couldn’t send that. Check your signal and try again.";
  }
}

/** What happened to a crew invite you sent. Null when it worked. */
export function crewInviteProblem(result: string): string | null {
  switch (result) {
    case "invited":
    case "already_invited":
    case "cancelled":
      return null;
    case "full":
      return "Your Crew’s full.";
    case "wait":
      return "They left less than a week ago, so they can’t come back yet.";
    case "already_here":
      return "They’re already in your Crew.";
    case "not_friends":
      return "You need to be friends first.";
    case "held":
      return "Your account can’t do that right now.";
    default:
      return "Couldn’t do that. Try again.";
  }
}

/** What happened when you answered a crew's invite. Null when it worked. */
export function crewJoinProblem(result: string): string | null {
  switch (result) {
    case "joined":
    case "declined":
      return null;
    case "full":
      return "That Crew’s full now.";
    case "wait":
      return "You left this Crew less than a week ago.";
    case "pro":
      return "Crews come with Hunter Pro.";
    case "not_found":
      return "That invite’s gone.";
    case "held":
      return "Your account can’t do that right now.";
    default:
      return "Couldn’t do that. Try again.";
  }
}
