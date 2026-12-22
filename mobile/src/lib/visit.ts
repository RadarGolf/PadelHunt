/** Visits a club coin needs for each metal (Sam, 3 Dec). */
export const COIN_TIERS = [
  { tier: "bronze", at: 1 },
  { tier: "silver", at: 3 },
  { tier: "gold", at: 5 },
] as const;

const WORDS = ["", "First", "Second", "Third", "Fourth", "Fifth", "Sixth", "Seventh", "Eighth", "Ninth", "Tenth"];

const suffix = (n: number) => {
  const teen = n % 100;
  if (teen >= 11 && teen <= 13) return "th";
  return n % 10 === 1 ? "st" : n % 10 === 2 ? "nd" : n % 10 === 3 ? "rd" : "th";
};
/** 3 becomes "3rd". */
export const nth = (n: number) => `${n}${suffix(n)}`;
/** 3 becomes "Third"; past ten it's "11th". */
export const nthWord = (n: number) => WORDS[n] || nth(n);

const COUNTS = ["none", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"];
/** Small numbers as words, for a sentence. */
export const inWords = (n: number) => COUNTS[n] ?? String(n);

/** What this visit did for the coin, or what the next one will. Nothing once it's gold. */
export function coinLine(visits: number): string | null {
  const now = COIN_TIERS.find((t) => t.at === visits && t.at > 1);
  if (now) return `Your coin has turned ${now.tier}.`;
  const next = COIN_TIERS.find((t) => t.at > visits);
  if (!next) return null;
  const left = next.at - visits;
  return left === 1 ? `One more turns this coin ${next.tier}.` : `${left} more turn this coin ${next.tier}.`;
}

export const tierAt = (visits: number) => [...COIN_TIERS].reverse().find((t) => visits >= t.at)?.tier ?? "bronze";

/** What the coin at a club needs next, for a player who isn't standing at the desk. */
export function coinNext(visits: number): string {
  const next = COIN_TIERS.find((t) => t.at > visits);
  if (!next) return "As good as a coin gets";
  const left = next.at - visits;
  return left === 1 ? `One more visit turns it ${next.tier}` : `${inWords(left)[0]!.toUpperCase()}${inWords(left).slice(1)} more visits turn it ${next.tier}`;
}
