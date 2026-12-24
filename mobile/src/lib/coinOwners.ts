import { questMetal, type Metal } from "./questMetal.ts";

/** How many hunters own a coin, and how many hunters there are. */
export type Owned = { owners: number; hunters: number };
export type OwnerRow = { quest_id: number; metal: Metal | null; owners: number; hunters: number };

type Q = { id: number; progress: number; tierTargets?: number[] | null; completedAt?: string | null };

/** The player has this coin: the quest is finished, or a tiered quest has reached its first metal. */
export const hasCoin = (q: Q) => !!q.completedAt || !!questMetal(q);

/** Owners of the coin a quest shows: the player's own metal, or Bronze while they're still chasing it. */
export function ownersOf(q: Q, rows: OwnerRow[]): Owned {
  const metal = q.tierTargets?.length ? (questMetal(q) ?? "bronze") : null;
  const row = rows.find((r) => r.quest_id === q.id && r.metal === metal);
  // A player who has the coin always counts, so nobody reads "1 of 0".
  const owners = Math.max(row?.owners ?? 0, hasCoin(q) ? 1 : 0);
  return { owners, hunters: Math.max(row?.hunters ?? 0, owners) };
}

const count = (n: number) => n.toLocaleString("en-GB");

/** On a coin you have: "1 of 12". */
export const oneOf = (o: Owned) => `1 of ${count(o.owners)}`;

/** Fewer hunters than this and a percentage says nothing. */
const ENOUGH = 20;

/** The line under "1 of 12". */
export function rarity(o: Owned): string {
  if (o.owners === 1) return "You're the only hunter with this coin.";
  if (o.hunters < ENOUGH) return `${count(o.owners)} hunters have this coin.`;
  const pc = (o.owners / o.hunters) * 100;
  return `${pc < 1 ? "Under 1" : Math.round(pc)}% of hunters have this coin.`;
}

/** On a coin you're still chasing. `short` fits a card. */
export function ownedBy(o: Owned, short = false): string {
  if (!o.owners) return short ? "Be the first" : "Nobody has this coin yet. Be the first.";
  const who = o.owners === 1 ? "1 hunter has" : `${count(o.owners)} hunters have`;
  return short ? `${who} it` : `${who} this coin.`;
}
