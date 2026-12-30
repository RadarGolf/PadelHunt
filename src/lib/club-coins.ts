import { publicEnv } from "@/lib/env";

/** Coins made from a club's own logo by scripts/club-coins. Shared by the club dashboard and the staff page. */
export type ClubCoins = { logo_path: string; folder: string | null; notes: string[]; design: number };

export const COIN_METALS = ["bronze", "silver", "gold"] as const;
export const coinUrl = (folder: string, metal: (typeof COIN_METALS)[number]) =>
  `${publicEnv.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/club-coins/${folder}/${metal}-256.webp`;

/** What the club could do about each note logo.py leaves, by how the note starts. */
const TIPS: [string, string][] = [
  ["small file", "This file is quite small. A bigger one would look sharper."],
  ["very wide logo", "A square version of your logo would look bigger on your Coins."],
  ["no plain background", "This looks like a photo. A logo on a plain or see-through background works best."],
  ["very small lettering", "Small words are hard to read on a Coin. A version without them would look better."],
  ["lots of shading", "Shading gets lost in metal. A version in flat colours would look better."],
];
export const coinTips = (notes: string[]) => TIPS.filter(([start]) => notes.some((n) => n.startsWith(start))).map(([, tip]) => tip);

export type CoinState = "none" | "making" | "ready" | "failed";
export function coinState(logo: string | null | undefined, coins: ClubCoins | null | undefined): CoinState {
  if (!logo) return "none";
  if (!coins || coins.logo_path !== logo || coins.design === 0) return "making";
  return coins.folder ? "ready" : "failed";
}
