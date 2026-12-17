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

/** The 18 drawing layers, back to front (designer brief, 16 Dec: glasses sit under hats). */
export const LAYERS = [
  "hairb",
  "body",
  "sock",
  "shoe",
  "btm",
  "top",
  "nose",
  "mark",
  "mouth",
  "eye",
  "brow",
  "beard",
  "hairf",
  "glas",
  "head",
  "wrist",
  "rack",
  "hand",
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
export function packPence(coins: number, pencePer100: number, discountPct: number | null | undefined): number {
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
  layer: string;
  variant: string;
  part: string;
  tone: string;
  path: string;
};

/**
 * Picks the art to draw for a set of items, back to front: the item's build (or "any"), the skin tone's
 * coloured stand-in when one exists, the expression's variant when there is one, tucked hair under a hat.
 */
export function pickLayers(
  art: ArtRow[],
  opts: { build: string; tone: string; expression?: string; hat?: boolean },
): ArtRow[] {
  const expression = opts.expression ?? "neutral";
  const byKey = new Map<string, ArtRow[]>();
  for (const a of art) {
    if (a.build !== "any" && a.build !== opts.build) continue;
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
    const build = v.some((r) => r.build === opts.build) ? v.filter((r) => r.build === opts.build) : v;
    const toned = build.filter((r) => r.tone === opts.tone);
    const pick = toned.length ? toned : build.filter((r) => r.tone === "");
    out.push(...(pick.length ? pick : build.slice(0, 1)));
  }
  const partOrder = ["fill", "flat", "shade", "line"];
  return out.sort(
    (a, b) =>
      LAYERS.indexOf(a.layer as Layer) - LAYERS.indexOf(b.layer as Layer) ||
      partOrder.indexOf(a.part) - partOrder.indexOf(b.part),
  );
}
