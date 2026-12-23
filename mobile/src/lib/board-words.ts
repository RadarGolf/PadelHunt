import type { Board } from "./data.ts";

export const nth = (n: number) => `${n}${n % 100 > 10 && n % 100 < 14 ? "th" : (["th", "st", "nd", "rd"][n % 10] ?? "th")}`;

/** What the strip says: your place when you have one, or how to get one. */
export function stripWords(b: Board): [string, string] {
  if (b.needs_home) return ["Who's top in your town?", "Pick your home town to see"];
  const area = b.area ?? "your town";
  const me = b.me;
  if (!me?.ranked) return [`Top hunters in ${area}`, "See who's out in front"];
  if (!me.score) return [`Top hunters in ${area}`, "Bag a club to join them"];
  const place = `${nth(me.rank)} in ${area}`;
  if (!me.to_next || !me.next_handle) return [place, "You're out in front this month"];
  return [place, `${me.to_next} ${me.to_next === 1 ? "club" : "clubs"} to pass ${me.next_handle}`];
}
