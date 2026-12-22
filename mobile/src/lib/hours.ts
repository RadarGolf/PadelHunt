/** Opening hours as the club page shows them. Weekday 0 = Monday (as stored). Times are UK time. */

export type Hour = { weekday: number; opens: string | null; closes: string | null; closed: boolean };

export const DAY_NAMES = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const SHORT = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

/** "23:00:00" as people say it: "11pm", "7:30am", "midnight". */
const clock = (t: string | null) => {
  if (!t) return "";
  const h = Number(t.slice(0, 2)) % 24;
  const m = t.slice(3, 5);
  if (m === "00" && h === 0) return "midnight";
  return `${h % 12 || 12}${m === "00" ? "" : `:${m}`}${h < 12 ? "am" : "pm"}`;
};
const mins = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));

/** The UK weekday (0 = Monday) and minutes past midnight for a moment. */
export function ukNow(now: Date = new Date()): { weekday: number; minutes: number } {
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/London", weekday: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
    .formatToParts(now);
  const get = (k: string) => parts.find((p) => p.type === k)?.value ?? "";
  return { weekday: SHORT.indexOf(get("weekday")), minutes: Number(get("hour")) * 60 + Number(get("minute")) };
}

export type Today = {
  /** null when the club hasn't given its hours */
  open: boolean | null;
  /** Short chip text: "Open until 10pm", "Opens at 8am", "Closed today" */
  chip: string | null;
  /** Today's hours: "8am to 10pm" or "Closed" */
  today: string | null;
};

export function todayStatus(hours: Hour[], now: Date = new Date()): Today {
  if (!hours.length) return { open: null, chip: null, today: null };
  const { weekday, minutes } = ukNow(now);
  const h = hours.find((x) => x.weekday === weekday);
  if (!h || h.closed || !h.opens || !h.closes) return { open: false, chip: "Closed today", today: "Closed" };
  const opens = mins(h.opens);
  let closes = mins(h.closes);
  if (closes <= opens) closes += 24 * 60; // open past midnight
  const today = `${clock(h.opens)} to ${clock(h.closes)}`;
  if (minutes < opens) return { open: false, chip: `Opens at ${clock(h.opens)}`, today };
  if (minutes >= closes) return { open: false, chip: "Closed now", today };
  return { open: true, chip: `Open until ${clock(h.closes)}`, today };
}

/** Rows for the Opening hours dropdown, merging days with the same hours (e.g. "Mon to Thu"). */
export function hoursRows(hours: Hour[], now: Date = new Date()): { days: string; time: string; today: boolean }[] {
  const { weekday } = ukNow(now);
  const label = (h: Hour | undefined) => (!h || h.closed || !h.opens || !h.closes ? "Closed" : `${clock(h.opens)} to ${clock(h.closes)}`);
  const rows: { from: number; to: number; time: string }[] = [];
  for (let d = 0; d < 7; d++) {
    const time = label(hours.find((x) => x.weekday === d));
    const last = rows[rows.length - 1];
    // Today always gets its own row, so it can be marked.
    if (last && last.time === time && last.to === d - 1 && d !== weekday && last.to !== weekday) last.to = d;
    else rows.push({ from: d, to: d, time });
  }
  return rows.map((r) => ({
    days: r.from === r.to ? DAY_NAMES[r.from]! : `${SHORT[r.from]} to ${SHORT[r.to]}`,
    time: r.time,
    today: r.from === weekday,
  }));
}

/** "£32" from pence (whole pounds when it's round). */
export const pounds = (pence: number) => (pence % 100 === 0 ? `£${pence / 100}` : `£${(pence / 100).toFixed(2)}`);

/** Time left until a moment, as days/hours/minutes for a countdown. */
export function countdown(until: string, now = Date.now()): { d: number; h: number; m: number } {
  const ms = Math.max(new Date(until).getTime() - now, 0);
  return { d: Math.floor(ms / 86_400_000), h: Math.floor((ms % 86_400_000) / 3_600_000), m: Math.floor((ms % 3_600_000) / 60_000) };
}

/** "1st", "2nd", "14th". */
export const ordinal = (n: number) => {
  const t = n % 100;
  if (t >= 11 && t <= 13) return `${n}th`;
  return `${n}${n % 10 === 1 ? "st" : n % 10 === 2 ? "nd" : n % 10 === 3 ? "rd" : "th"}`;
};
