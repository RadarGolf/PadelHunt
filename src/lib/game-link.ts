/** Words for a shared game's web page. The app has its own copies in mobile/src/lib/plan-words.ts. */

const TZ = "Europe/London";
const NUMBERS = ["no one", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve"];
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const inWords = (n: number) => NUMBERS[n] ?? String(n);

const dayOf = (d: Date) => d.toLocaleDateString("en-CA", { timeZone: TZ });

/** "6pm" on the hour, "6:30pm" otherwise. */
export function clock(iso: string): string {
  const parts = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: TZ }).formatToParts(new Date(iso));
  const h = Number(parts.find((p) => p.type === "hour")?.value);
  const m = parts.find((p) => p.type === "minute")?.value ?? "00";
  return `${h % 12 || 12}${m === "00" ? "" : `:${m}`}${h < 12 ? "am" : "pm"}`;
}

/** "Today at 6pm", "Saturday at 6pm" within a week, "Saturday 16 January at 6pm" after that. */
export function whenLine(iso: string, now: Date): string {
  const at = new Date(iso);
  const days = Math.round((Date.parse(dayOf(at)) - Date.parse(dayOf(now))) / 86_400_000);
  const day = days === 0 ? "Today" : days === 1 ? "Tomorrow" : days > 1 && days < 7 ? at.toLocaleDateString("en-GB", { weekday: "long", timeZone: TZ }) : longDay(iso);
  return `${day} at ${clock(iso)}`;
}

/** "Saturday 16 January". Chat previews are read days later, so they never say "tomorrow". */
export const longDay = (iso: string) => {
  const part = (o: Intl.DateTimeFormatOptions) => new Date(iso).toLocaleDateString("en-GB", { ...o, timeZone: TZ });
  return `${part({ weekday: "long" })} ${part({ day: "numeric" })} ${part({ month: "long" })}`;
};

/** "Three in, one spot left". */
export function spotsLine(taken: number, spots: number): string {
  const left = spots - taken;
  return `${cap(inWords(taken))} in, ${left <= 0 ? "game full" : `${inWords(left)} ${left === 1 ? "spot" : "spots"} left`}`;
}

/** The site a booking link opens, only for a plain https address. */
export function siteOf(link: string | null | undefined): string | null {
  const host = /^https:\/\/([a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,})(?::\d+)?(?:[/?#]|$)/i.exec(link ?? "")?.[1];
  return host ? host.toLowerCase().replace(/^www\./, "") : null;
}

export const isGameCode = (code: string) => /^[A-Za-z0-9_-]{20}$/.test(code);

/** Why leaving a name didn't work, in words. Null when it did. */
export function guestProblem(result: string | null): string | null {
  switch (result) {
    case "ok":
    case "already":
      return null;
    case "length":
      return "Your first name, 2 to 20 letters.";
    case "characters":
      return "Use plain letters only.";
    case "blocked":
    case "reserved":
      return "Try a different name.";
    case "full":
      return "This game’s list is full. Message the host.";
    case "cancelled":
      return "The host has called this game off.";
    case "not_found":
      return "This game has already started.";
    default:
      return "That didn’t send. Try again.";
  }
}
