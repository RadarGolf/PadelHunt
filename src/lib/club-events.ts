/** Words, times and checks for the club dashboard's calendar. The database has the last say on every rule. */
import { clock, longDay, siteOf } from "./game-link";

const TZ = "Europe/London";
const NUMBERS = ["no", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"];
export const inWords = (n: number) => NUMBERS[n] ?? n.toLocaleString("en-GB");
export const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export const EVENT_KINDS = [
  ["americano", "Americano"],
  ["social", "Social"],
  ["women", "Women’s session"],
  ["beginners", "Beginners"],
  ["coaching", "Coaching"],
  ["tournament", "Tournament"],
  ["open_day", "Open day"],
] as const;
export type EventKind = (typeof EVENT_KINDS)[number][0];
export const isKind = (k: unknown): k is EventKind => EVENT_KINDS.some(([v]) => v === k);
export const LEVELS = [
  ["all", "All levels"],
  ["beginner", "Beginner"],
  ["improver", "Improver"],
  ["2-4", "Levels 2 to 4"],
] as const;

/** What players nearby are asking for, and the button that answers it. */
export const WANTED: Record<EventKind, [string, string]> = {
  americano: ["want an Americano.", "Add an Americano"],
  social: ["want a social.", "Add a social"],
  women: ["want women’s sessions.", "Add a women’s event"],
  beginners: ["want beginners’ sessions.", "Add a beginners’ event"],
  coaching: ["want coaching.", "Add a coaching event"],
  tournament: ["want a tournament.", "Add a tournament"],
  open_day: ["want an open day.", "Add an open day"],
};

export type EventForm = {
  kind: EventKind;
  title: string;
  details: string;
  day: string;
  from: string;
  to: string;
  weekly: boolean;
  level: string;
  adults: boolean;
  booking: "link" | "list";
  link: string;
  price: string;
  places: string;
};

/** The moment it's this time in the UK on this day. An event ending after midnight ends the next day. */
export function ukIso(day: string, time: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || !/^\d{2}:\d{2}$/.test(time)) return null;
  const wanted = Date.parse(`${day}T${time}:00Z`);
  if (Number.isNaN(wanted)) return null;
  const shown = (at: number) => {
    const p = Object.fromEntries(new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(at).map((x) => [x.type, x.value]));
    return Date.parse(`${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}:00Z`);
  };
  return new Date(wanted - (shown(wanted) - wanted)).toISOString();
}
export const ukDay = (iso: string | number | Date) => new Date(iso).toLocaleDateString("en-CA", { timeZone: TZ });
export const ukTime = (iso: string) => new Date(iso).toLocaleTimeString("en-GB", { timeZone: TZ, hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
export const addDays = (day: string, n: number) => new Date(Date.parse(`${day}T12:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
export const dayName = (day: string, weekday: "long" | "short" = "long") => new Date(`${day}T12:00:00Z`).toLocaleDateString("en-GB", { weekday, timeZone: "UTC" });
/** "22 January". */
export const dayMonth = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "long", timeZone: TZ });

/** "£12" as pence. Empty is null, and anything that isn't money is "bad". */
export function pence(text: string): number | null | "bad" {
  const t = text.trim().replace(/^£\s*/, "");
  if (!t) return null;
  if (/^free$/i.test(t)) return 0;
  return /^\d{1,4}(\.\d{1,2})?$/.test(t) ? Math.round(Number(t) * 100) : "bad";
}
export const money = (p: number | null) => (p == null ? null : p === 0 ? "free" : `£${p % 100 ? (p / 100).toFixed(2) : p / 100}`);

/** The form as the database wants it, or what's wrong with it. */
export function eventPayload(f: EventForm, live: boolean): { form: Record<string, string | number | boolean | null> } | { error: string } {
  const starts = ukIso(f.day, f.from);
  let ends = ukIso(f.day, f.to);
  if (!starts || !ends) return { error: "Add a date, and when it starts and ends." };
  if (f.to <= f.from) ends = ukIso(addDays(f.day, 1), f.to);
  const price = pence(f.price);
  if (f.booking === "link" && price === "bad") return { error: "Write the price in pounds, like £12 or £12.50." };
  const places = Number(f.places);
  if (f.booking === "list" && !(Number.isInteger(places) && places > 0)) return { error: "Say how many places there are." };
  return {
    form: {
      kind: f.kind,
      title: f.title.trim(),
      details: f.details.trim(),
      starts_at: starts,
      ends_at: ends,
      level: f.level,
      adults_only: f.adults,
      booking: f.booking,
      booking_url: f.booking === "link" ? f.link.trim() : null,
      price_pence: f.booking === "link" ? (price as number | null) : null,
      places: f.booking === "list" ? places : null,
      weekly: f.weekly,
      live,
    },
  };
}

/** Why an event couldn't be saved. Null when it was. "limit" has its own panel. */
export function eventProblem(result: string): string | null {
  switch (result) {
    case "saved":
      return null;
    case "no_plan":
      return "Events come with Basic and Gold. Pick a plan on Your page first.";
    case "title":
      return "Give it a name, 3 to 40 letters.";
    case "details":
      return "Keep the details under 400 letters, and family friendly.";
    case "times":
      return "Check the start and end times. An event can last 14 hours at most.";
    case "past":
      return "That time has already gone.";
    case "too_far":
      return "Pick a date within the next year.";
    case "booking_url":
      return "Add your booking link. It starts with https://";
    case "price":
      return "Check the price. An event on a PadelHunt list is free.";
    case "places":
      return "Pick between 2 and 500 places, and no fewer than have been taken.";
    case "booking":
      return "People are already going, so how they book can’t change. Call it off and add a new one instead.";
    case "gold":
      return "Weekly repeats are part of Gold.";
    case "limit":
      return "You already have as many events live as Basic allows. Save it for later, or move to Gold.";
    case "not_found":
      return "This event has finished or been called off.";
    default:
      return "Couldn’t save that. Try again.";
  }
}

export function tokenProblem(result: string): string | null {
  switch (result) {
    case "on":
    case "already":
      return null;
    case "gold":
      return "Double XP is part of Gold.";
    case "no_tokens":
      return "You’ve used all of this year’s tokens.";
    case "overlap":
      return "You already have Double XP running then.";
    default:
      return "Couldn’t switch on Double XP. Try again.";
  }
}

export function courtProblem(result: string): string | null {
  switch (result) {
    case "posted":
      return null;
    case "no_plan":
      return "Free courts come with Basic and Gold. Pick a plan on Your page first.";
    case "past":
      return "That time has already gone.";
    case "too_far":
      return "You can post a court for today or tomorrow.";
    case "price":
      return "Check the price. Write it in pounds, like £28.";
    case "booking_url":
      return "Add your booking link. It starts with https://";
    case "too_many":
      return "You have 12 courts up already. Take one down first.";
    default:
      return "Couldn’t post that. Try again.";
  }
}

const BOOKERS: Record<string, string> = { "playtomic.com": "Playtomic", "playtomic.io": "Playtomic", "matchi.se": "MATCHi", "matchpoint.com": "Matchpoint" };
/** "Playtomic", or the site's own address. */
export const bookedOn = (url: string | null) => {
  const site = siteOf(url);
  return site ? (BOOKERS[site] ?? BOOKERS[site.split(".").slice(-2).join(".")] ?? site) : "your page";
};

type Line = { starts_at: string; weekly: boolean; price_pence: number | null; booking: "link" | "list"; booking_url: string | null };
/** "7pm, repeats weekly, £12, booked on Playtomic". */
export const eventLine = (e: Line) => [clock(e.starts_at), e.weekly ? "repeats weekly" : null, e.booking === "list" ? "free" : money(e.price_pence), e.booking === "list" ? "PadelHunt list" : `booked on ${bookedOn(e.booking_url)}`].filter(Boolean).join(", ");

/** "Sunday 24 January, 10am to 1pm. Free, on a PadelHunt list." */
export const eventSub = (e: Line & { ends_at: string }) => {
  const price = e.booking === "list" ? "free" : money(e.price_pence);
  const how = e.booking === "list" ? "on a PadelHunt list" : `booked on ${bookedOn(e.booking_url)}`;
  return `${longDay(e.starts_at)}, ${clock(e.starts_at)} to ${clock(e.ends_at)}. ${cap([price, how].filter(Boolean).join(", "))}.`;
};

export type EventTotals = { title: string; nights: number; taps: number | null; scanned: number; first_visits: number | null; came_back: number | null };
/** The event that brings the most first-timers back, once there are enough of them to say so. */
export function bestReturner(events: EventTotals[]): (EventTotals & { first_visits: number; came_back: number }) | null {
  const fit = events.filter((e): e is EventTotals & { first_visits: number; came_back: number } => (e.first_visits ?? 0) >= 5 && (e.came_back ?? 0) >= 2);
  return fit.sort((a, b) => b.came_back / b.first_visits - a.came_back / a.first_visits)[0] ?? null;
}
