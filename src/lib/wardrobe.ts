/**
 * Character items and the coin Shop: shared rules for Admin > Wardrobe and Admin > Coins.
 * The phone app has its own copy of the drawing rules in mobile/src/lib/character.ts; keep them in step.
 */

export const SLOTS = [
  "body",
  "beard",
  "hair",
  "top",
  "bottoms",
  "socks",
  "shoes",
  "headwear",
  "glasses",
  "wrist",
  "racket",
] as const;
export type Slot = (typeof SLOTS)[number];

export const SLOT_LABEL: Record<Slot, string> = {
  body: "Head",
  beard: "Facial hair",
  hair: "Hair",
  top: "Top",
  bottoms: "Bottoms",
  socks: "Socks",
  shoes: "Shoes",
  headwear: "Headwear",
  glasses: "Glasses",
  wrist: "Wrist",
  racket: "Racket",
};

/**
 * The drawing layers, back to front. `headb` is the underside of a wide brim, `topb` a hood behind the neck and
 * `hairs` the hair that shows over a cap's edge by the ears.
 */
export const LAYERS = [
  "headb",
  "hairb",
  "topb",
  "body",
  "eye",
  "sock",
  "shoe",
  "btm",
  "rack",
  "hand",
  "wrist",
  "top",
  "brow",
  "beard",
  "hairf",
  "glas",
  "head",
  "hairs",
] as const;
export type Layer = (typeof LAYERS)[number];

export const RARITIES = ["common", "rare", "epic", "legendary"] as const;
export type Rarity = (typeof RARITIES)[number];
export const SOURCES = ["starter", "shop", "prize", "exclusive"] as const;
/** Kinds of item that can sit in an exclusive bundle: the exclusive ones, and prizes fans can win too. */
export const BUNDLE_SOURCES: readonly string[] = ["exclusive", "prize"];

/** Prices by rarity from the item tracker (proposed, tunable per item). */
export const RARITY_PRICE: Record<Rarity, number> = { common: 150, rare: 300, epic: 450, legendary: 600 };

const SMALL = new Set(["and", "of", "the", "a", "an", "in", "on", "for", "to", "with"]);

/** "sport shades" -> "Sport Shades". Every word starts with a capital (Sam, 17 Dec); small joining words stay small. */
export function titleCase(name: string): string {
  return name
    .trim()
    .replace(/\s+/g, " ")
    .split(" ")
    .map((w, i) => {
      if (!w) return w;
      if (i > 0 && SMALL.has(w.toLowerCase())) return w.toLowerCase();
      return w.charAt(0).toUpperCase() + w.slice(1);
    })
    .join(" ");
}

/** "Sport Shades", glasses -> "glasses-sport-shades". */
export function itemSlug(name: string, slot: string): string {
  const base = `${slot}-${name}`
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return base.slice(0, 80);
}

/** " star 01 " -> "STAR-01". Empty stays empty: the database makes a code up. */
export function bundleCode(typed: string): string {
  return typed.trim().toUpperCase().replace(/[\s_]+/g, "-");
}
export const BUNDLE_CODE = /^[A-Z0-9][A-Z0-9-]{2,19}$/;

/** What some coins are worth in pence at the admin's coin value. */
export function coinsToPence(coins: number, pencePer100: number): number {
  return Math.round((coins * pencePer100) / 100);
}

/** A pack's price after its discount, in pence. */
export function packPence(
  coins: number,
  pencePer100: number,
  discountPct: number | null | undefined,
): number {
  const full = coinsToPence(coins, pencePer100);
  return Math.round(full * (1 - Math.min(Math.max(discountPct ?? 0, 0), 90) / 100));
}

export function pounds(pence: number): string {
  const v = pence / 100;
  return `£${Number.isInteger(v) ? v : v.toFixed(2)}`;
}

/** The canvas every layer is drawn on, in pixels. */
export const CANVAS = { w: 1530, h: 2720 };
export const ART_SIZES = ["s", "m", "l"] as const;
/** How much each size shrinks the canvas: 17 canvas pixels are exactly 5, 10 or 17 file pixels, so layers always line up. */
export const ART_SCALE = { s: 5 / 17, m: 10 / 17, l: 1 } as const;

/** "site:<name>" art is a file on this website; anything else is in the wardrobe bucket. Both come in three sizes. */
export function artUrl(path: string, supabaseUrl: string, size: (typeof ART_SIZES)[number] = "s"): string {
  const name = path.replace(/^site:/, "").split("/").map(encodeURIComponent).join("/");
  const root = path.startsWith("site:") ? "/character/v2" : `${supabaseUrl}/storage/v1/object/public/wardrobe`;
  return `${root}/${size}/${name}.webp`;
}

export const HAT_TYPES = ["cap", "beanie", "brim"] as const;
export type HatType = (typeof HAT_TYPES)[number];
export const HAT_LABEL: Record<HatType, string> = { cap: "Cap", beanie: "Beanie", brim: "Wide brim" };
export const EXPRESSIONS = ["neutral", "focused", "sad"] as const;

/** One picture. Each list says what it goes with; an empty list goes with everything. */
export type ArtRow = {
  /** Null = drawn on every hunter it fits (brows, the racket hand, women's hair under hats). */
  item_id: number | null;
  layer: string;
  gender: string;
  heads: string[];
  skins: string[];
  expressions: string[];
  hair_colours: string[];
  eye_colours: string[];
  /** Worn with: "none", "cap", "beanie", "brim". */
  hats: string[];
  path: string;
  x: number;
  y: number;
  w: number;
  h: number;
};

/** The lists on a picture, in the order staff see them. */
export const ART_TAGS = ["heads", "skins", "expressions", "hair_colours", "eye_colours", "hats"] as const;
export type ArtTag = (typeof ART_TAGS)[number];
export const TAG_LABEL: Record<ArtTag, string> = {
  heads: "Heads",
  skins: "Skins",
  expressions: "Faces",
  hair_colours: "Hair colours",
  eye_colours: "Eye colours",
  hats: "Worn with",
};

export type Traits = {
  gender: string;
  head: string;
  skin: string;
  expression: string;
  hair_colour: string;
  eye_colour: string;
  hat: HatType | null;
  long_sleeves: boolean;
};

const goes = (list: string[], value: string) => !list.length || list.includes(value);

function matches(a: Omit<ArtRow, "path" | "x" | "y" | "w" | "h">, t: Traits): boolean {
  return (
    (a.gender === "any" || a.gender === t.gender) &&
    goes(a.heads, t.head) &&
    goes(a.skins, t.skin) &&
    goes(a.expressions, t.expression) &&
    goes(a.hair_colours, t.hair_colour) &&
    goes(a.eye_colours, t.eye_colour) &&
    goes(a.hats, t.hat ?? "none") &&
    !(a.layer === "wrist" && t.long_sleeves)
  );
}

/** The pictures for a look, back to front: everything belonging to what's worn that matches the hunter. */
export function pickLayers<T extends ArtRow>(art: T[], ids: Set<number>, t: Traits): T[] {
  return art
    .filter((a) => (a.item_id == null || ids.has(a.item_id)) && matches(a, t))
    .sort((a, b) => LAYERS.indexOf(a.layer as Layer) - LAYERS.indexOf(b.layer as Layer));
}

/** The layer every item in a slot must have a picture on, whoever wears it. */
const MAIN_LAYER: Record<Slot, Layer> = {
  body: "body",
  beard: "beard",
  hair: "hairf",
  top: "top",
  bottoms: "btm",
  socks: "sock",
  shoes: "shoe",
  headwear: "head",
  glasses: "glas",
  wrist: "wrist",
  racket: "rack",
};

/** Everything a hunter can be, from the live heads and colours. */
export type Choices = { heads: string[]; skins: string[]; hair_colours: string[]; eye_colours: string[] };

/**
 * What an item can't be drawn for yet, in words. Empty = ready to go live. It tries the item on every kind of
 * hunter that can wear it. Women's hair is only checked without a hat, because they share one style under hats.
 */
export function missingArt(
  item: { slot: string; gender: string | null; head?: string | null; covers_hair?: boolean },
  art: Omit<ArtRow, "path" | "x" | "y" | "w" | "h">[],
  all: Choices,
): string[] {
  const main = MAIN_LAYER[item.slot as Slot];
  const rows = art.filter((a) => a.layer === main);
  if (!rows.length) return [`the ${main} layer`];
  const out: string[] = [];
  // Only lists the pictures use can leave a gap, so the rest need no checking.
  const values = (tag: ArtTag, list: readonly string[]) => (rows.some((r) => r[tag].length) ? list : list.slice(0, 1));
  for (const gender of item.gender ? [item.gender] : ["female", "male"]) {
    const hats = item.slot !== "hair" || item.covers_hair || gender === "female" ? ["none"] : ["none", ...HAT_TYPES];
    for (const head of item.slot === "body" ? [item.head ?? ""] : values("heads", all.heads))
      for (const skin of values("skins", all.skins))
        for (const expression of values("expressions", EXPRESSIONS))
          for (const hair_colour of values("hair_colours", all.hair_colours))
            for (const eye_colour of values("eye_colours", all.eye_colours))
              for (const hat of values("hats", hats)) {
                const t: Traits = { gender, head, skin, expression, hair_colour, eye_colour, hat: hat === "none" ? null : (hat as HatType), long_sleeves: false };
                if (rows.some((r) => matches(r, t))) continue;
                const what = [
                  gender,
                  rows.some((r) => r.heads.length) && `${head} head`,
                  rows.some((r) => r.skins.length) && `${skin} skin`,
                  rows.some((r) => r.expressions.length) && `${expression} face`,
                  rows.some((r) => r.hair_colours.length) && `${hair_colour} hair`,
                  hat !== "none" && `under a ${hat}`,
                ];
                out.push(what.filter(Boolean).join(", "));
              }
  }
  return out;
}
