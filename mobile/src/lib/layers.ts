/** Which art to draw for a look, and where. Pure, so it can be tested without the app (matches src/lib/wardrobe.ts on the web). */

/** The canvas every layer is drawn on, in pixels. */
export const CANVAS = { w: 1530, h: 2720 };

/** Back to front. `headb` is the underside of a wide brim, `topb` a hood, `hairs` the hair over a cap's edge by the ears. */
export const LAYERS = [
  "headb", "hairb", "topb", "body", "eye", "sock", "shoe", "btm", "rack",
  "hand", "wrist", "top", "brow", "beard", "hairf", "glas", "head", "hairs",
] as const;

export type HatType = "cap" | "beanie" | "brim";

/** One picture. Each list says what it goes with; a list that's missing or empty goes with everything. */
export type Art = {
  /** Missing = drawn on every hunter it fits (brows, the racket hand, women's hair under hats). */
  item_id?: number | null;
  layer: string;
  gender?: string;
  heads?: string[];
  skins?: string[];
  expressions?: string[];
  hair_colours?: string[];
  eye_colours?: string[];
  /** Worn with: "none", "cap", "beanie", "brim". */
  hats?: string[];
  path: string;
  /** Where the picture sits on the canvas, in its pixels. */
  x: number;
  y: number;
  w: number;
  h: number;
};

export type Traits = {
  gender: string;
  head: string;
  skin: string;
  expression: string;
  hair_colour: string;
  eye_colour: string;
  hat: HatType | null;
  /** The top's sleeves cover the wrist. */
  long_sleeves: boolean;
};

const goes = (list: string[] | undefined, value: string) => !list?.length || list.includes(value);

/** The pictures for a look, back to front: everything belonging to what's worn that matches the hunter. */
export function pickLayers(art: Art[], ids: Set<number>, t: Traits): Art[] {
  const at = (l: string) => LAYERS.indexOf(l as (typeof LAYERS)[number]);
  return art
    .filter(
      (a) =>
        (a.item_id == null || ids.has(a.item_id)) &&
        (!a.gender || a.gender === "any" || a.gender === t.gender) &&
        goes(a.heads, t.head) &&
        goes(a.skins, t.skin) &&
        goes(a.expressions, t.expression) &&
        goes(a.hair_colours, t.hair_colour) &&
        goes(a.eye_colours, t.eye_colour) &&
        goes(a.hats, t.hat ?? "none") &&
        !(a.layer === "wrist" && t.long_sleeves),
    )
    .sort((a, b) => at(a.layer) - at(b.layer));
}

/**
 * Which of a picture's three files to load: "s" suits a hunter up to 450 screen pixels wide, "m" up to 900,
 * "l" is full size. A little stretch is allowed, because nobody can see it.
 */
export function sizeFor(screenPixels: number): "s" | "m" | "l" {
  if (screenPixels <= 500) return "s";
  return screenPixels <= 1100 ? "m" : "l";
}
