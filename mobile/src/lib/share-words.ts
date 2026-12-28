import { inWords, nthWord, tierAt } from "./visit.ts";

/** The words on a picture people share. Each comes from what really happened, never from a sample. */
export type ShareWords = {
  /** The big word over the hunter. */
  top: string;
  /** The big word under them, when there is one. */
  under?: string;
  /** A club or a quest, in place of `under`. */
  name?: string;
  line: string | null;
  sub: string | null;
};

const cap = (t: string) => (t ? t[0]!.toUpperCase() + t.slice(1) : t);
const at = (handle: string | null) => (handle ? `@${handle}` : null);

/** A club's coin. `visits` is this visit's number there; null when it isn't known. */
export function clubWords(p: { club: string; visits: number | null; clubs?: number | null; handle: string | null; /** Looking back at a coin, not standing at the desk. */ kept?: boolean }): ShareWords {
  const { club, visits, clubs, kept } = p;
  const sub = at(p.handle);
  if (kept) {
    const tier = tierAt(visits ?? 1);
    return { top: tier === "bronze" ? "Bagged" : tier, name: club, line: visits ? `${cap(inWords(visits))} ${visits === 1 ? "visit" : "visits"}` : null, sub };
  }
  if (!visits || visits === 1) return { top: visits === 1 || clubs ? "Bagged" : "Back at", name: club, line: clubs ? `My ${nthWord(clubs).toLowerCase()} club` : null, sub };
  const turned = tierAt(visits) !== tierAt(visits - 1);
  return { top: turned ? tierAt(visits) : "Back at", name: club, line: `${nthWord(visits)} visit`, sub };
}

/** A quest's coin. `owners` is how many hunters have it, when that's known. */
export function questWords(p: { title: string; tier?: string | null; with?: string | null; owners?: number | null; handle: string | null }): ShareWords {
  const what = p.tier ? `${cap(p.tier)} coin` : p.with ? `Quest finished, with ${p.with}` : null;
  const rare = p.owners === 1 ? "the only hunter with it" : p.owners ? `one of ${p.owners.toLocaleString("en-GB")} hunters with it` : null;
  // A brand's name gets the line to itself.
  const line = p.with && !p.tier ? what : what && rare ? `${what}, ${rare}` : (what ?? (rare ? cap(rare) : "Quest finished"));
  return { top: "Bagged", name: p.title, line, sub: at(p.handle) };
}

export const crewWords = (p: { crew: string; club: string }): ShareWords => ({ top: "Bagged", under: "Together", line: p.crew, sub: `at ${p.club}` });

export function crownWords(p: { month: string; club: string; visits: number; margin: number }): ShareWords {
  const n = `${p.visits} ${p.visits === 1 ? "visit" : "visits"}`;
  // Whoever got there first wins a tie, so it isn't always more than anyone.
  return { top: p.month, under: "Crown", line: p.club, sub: p.margin > 0 ? `${n}, more than anyone` : n };
}

export const levelWords = (p: { clubs: number; handle: string | null }): ShareWords => ({
  top: "",
  under: "Level up",
  line: at(p.handle),
  sub: p.clubs > 0 ? `${cap(inWords(p.clubs))} ${p.clubs === 1 ? "club" : "clubs"} so far` : null,
});

/** Where you are in a table: "2nd", then which table and how close it is. */
export const placeWords = (p: { place: string; of: string; line: string; sub: string | null }): ShareWords => ({ top: p.place, under: p.of, line: p.line, sub: p.sub });

/** The big words for a finished fixture, on two lines so they fit across the picture. */
export function resultWords(us: number, them: number): [string, string] {
  return us > them ? ["Your crew", "takes it"] : us < them ? ["They", "take it"] : ["Nothing", "between you"];
}
/** The same, for people who'll see it without the app: "We take it". */
export const sharedResult = (us: number, them: number): [string, string] => (us > them ? ["Our crew", "takes it"] : us < them ? ["Good game", "you win"] : ["Nothing", "between us"]);

/** A long name on two even lines, so it never leaves one word alone. */
export function evenLines(name: string, most = 22): string[] {
  const words = name.trim().split(/\s+/);
  if (name.length <= most || words.length < 2) return [words.join(" ")];
  let best = [name];
  let gap = Infinity;
  for (let i = 1; i < words.length; i++) {
    const pair = [words.slice(0, i).join(" "), words.slice(i).join(" ")];
    // "&" and "and" read better at the start of a line than hanging off the end of one.
    const d = Math.abs(pair[0]!.length - pair[1]!.length) + (/^(&|and)$/i.test(words[i - 1]!) ? 6 : 0);
    if (d < gap) [best, gap] = [pair, d];
  }
  return best;
}
