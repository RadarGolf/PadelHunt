/**
 * Character items and the coin Shop: shared rules for Admin > Wardrobe and Admin > Coins.
 * The phone app has its own copy of the drawing rules in mobile/src/lib/character.ts; keep them in step.
 */

export const SLOTS = [
  "body",
  "eyes",
  "brows",
  "nose",
  "mouth",
  "mark",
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
  body: "Body",
  eyes: "Eyes",
  brows: "Brows",
  nose: "Nose",
  mouth: "Mouth",
  mark: "Face mark",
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

/** The 18 drawing layers, back to front (Sam, 18 Dec): the top sits over the racket hand and wristband, the nose is the top face layer, glasses sit under hats. */
export const LAYERS = [
  "hairb",
  "body",
  "sock",
  "shoe",
  "btm",
  "rack",
  "hand",
  "wrist",
  "top",
  "mark",
  "mouth",
  "eye",
  "brow",
  "beard",
  "nose",
  "hairf",
  "glas",
  "head",
] as const;
export type Layer = (typeof LAYERS)[number];

export const RARITIES = ["common", "rare", "epic", "legendary"] as const;
export type Rarity = (typeof RARITIES)[number];
export const SOURCES = ["starter", "shop", "prize"] as const;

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

/** "app:<name>" art ships in the phone app (stand-ins live in /character for admin previews); anything else is in the wardrobe bucket. */
export function artUrl(path: string, supabaseUrl: string): string {
  if (path.startsWith("app:")) return `/character/${path.slice(4)}.webp`;
  return `${supabaseUrl}/storage/v1/object/public/wardrobe/${path.split("/").map(encodeURIComponent).join("/")}`;
}

export type ArtRow = {
  item_id: number;
  build: string;
  gender: string;
  layer: string;
  variant: string;
  part: string;
  tone: string;
  path: string;
  opacity: number;
};

/**
 * Picks the art to draw for a set of items, back to front: the file made for the body's build and gender when
 * there is one (then build only, then gender only, then one-size), the skin tone's coloured version when one
 * exists, the expression's variant when there is one, tucked hair under a hat.
 */
export function pickLayers(
  art: ArtRow[],
  opts: { build: string; gender?: string; tone: string; expression?: string; hat?: boolean },
): ArtRow[] {
  const expression = opts.expression ?? "neutral";
  const gender = opts.gender ?? "any";
  const byKey = new Map<string, ArtRow[]>();
  for (const a of art) {
    if (a.build !== "any" && a.build !== opts.build) continue;
    const g = a.gender ?? "any";
    if (g !== "any" && g !== gender) continue;
    const k = `${a.item_id}:${a.layer}`;
    byKey.set(k, [...(byKey.get(k) ?? []), a]);
  }
  const out: ArtRow[] = [];
  for (const rows of byKey.values()) {
    const wantVariant =
      rows[0].layer === "hairf" || rows[0].layer === "hairb"
        ? opts.hat && rows.some((r) => r.variant === "under_hat")
          ? "under_hat"
          : ""
        : rows.some((r) => r.variant === expression)
          ? expression
          : rows.some((r) => r.variant === "neutral")
            ? "neutral"
            : "";
    const v = rows.filter((r) => r.variant === wantVariant);
    if (!v.length) continue;
    const score = (r: ArtRow) => (r.build === opts.build ? 2 : 0) + ((r.gender ?? "any") === gender ? 1 : 0);
    const best = Math.max(...v.map(score));
    const fit = v.filter((r) => score(r) === best);
    const toned = fit.filter((r) => r.tone === opts.tone);
    const pick = toned.length ? toned : fit.filter((r) => r.tone === "");
    out.push(...(pick.length ? pick : fit.slice(0, 1)));
  }
  const partOrder = ["fill", "flat", "shade", "line"];
  return out.sort(
    (a, b) =>
      LAYERS.indexOf(a.layer as Layer) - LAYERS.indexOf(b.layer as Layer) ||
      partOrder.indexOf(a.part) - partOrder.indexOf(b.part),
  );
}

/** The four bodies (Sam, 18 Dec): every item needs art for each body its gender fits (unisex = all four). */
export const BODIES = [
  { build: "athletic", gender: "female" },
  { build: "broad", gender: "female" },
  { build: "athletic", gender: "male" },
  { build: "broad", gender: "male" },
] as const;

/** Bodies an item fits that have no art for it yet, e.g. ["broad male"]. Empty = ready to go live. */
export function missingBodies(
  item: { slot: string; gender: string | null },
  art: Pick<ArtRow, "build" | "gender">[],
): string[] {
  if (item.slot === "body") return art.length ? [] : ["its body"];
  return BODIES.filter((b) => !item.gender || item.gender === b.gender)
    .filter(
      (b) =>
        !art.some(
          (a) =>
            (a.build === "any" || a.build === b.build) &&
            ((a.gender ?? "any") === "any" || a.gender === b.gender),
        ),
    )
    .map((b) => `${b.build} ${b.gender}`);
}

/** Which colour tints a white "fill" file on this layer. */
export function tintFor(layer: string): "skin" | "hair" | "eye" | null {
  if (["body", "hand", "nose"].includes(layer)) return "skin";
  if (["hairf", "hairb", "beard", "brow"].includes(layer)) return "hair";
  if (layer === "eye") return "eye";
  return null;
}
