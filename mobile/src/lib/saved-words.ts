/** The rules and words for scans kept on the phone. No storage or network in here, so it's easy to test. */
export type SavedScan = { uid: string; slug: string; code: string; club: string; lat: number; lng: number; accuracy: number; /** When it was scanned, in milliseconds. */ at: number };

/** The most a fix can be out by before the server turns it down. */
const CLOSE_ENOUGH = 150;
/** A fix older than this could be from the journey there. */
const FRESH = 2 * 60_000;

type Fix = { lat: number; lng: number; accuracy: number | null; at: number };
/** Is this good enough to prove where they were, later on? */
export const goodFix = (f: Fix | null, now: number): f is Fix & { accuracy: number } => !!f && f.accuracy != null && f.accuracy <= CLOSE_ENOUGH && now - f.at <= FRESH;

const day = (at: number) => new Date(at).toLocaleDateString("en-GB", { timeZone: "Europe/London" });
export const sameSaved = (a: SavedScan, b: SavedScan) => a.uid === b.uid && a.slug === b.slug && a.code === b.code && day(a.at) === day(b.at);

/** Why a saved scan didn't count, or null when it did. Short enough for one line. */
export function savedProblem(result: string): string | null {
  switch (result) {
    case "collected":
    case "visited":
    case "already_today":
      return null;
    case "too_late":
      return "It waited more than six hours";
    case "not_placed":
      return "Your phone couldn’t place you there";
    case "invalid_code":
      return "That stand’s code has been replaced";
    default:
      return "That club isn’t taking scans right now";
  }
}

/** A name for a club we only have the address of: "padel-hub-leeds" is "Padel Hub Leeds". */
export const nameFromSlug = (slug: string) => slug.split("-").map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(" ");
