/** Which art layers to draw for a look. Pure, so it can be tested without the app (matches src/lib/wardrobe.ts on the web). */

/** Back to front (Sam, 18 Dec): the top sits over the racket hand and wristband; the nose is the top face layer. */
export const LAYERS = [
  "hairb", "body", "sock", "shoe", "btm", "rack", "hand", "wrist", "top",
  "mark", "mouth", "eye", "brow", "beard", "nose", "hairf", "glas", "head",
] as const;

export type Art = {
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
 * Picks the art for a look, back to front: the file made for the body's build and gender when there is one
 * (then build only, then gender only, then one-size), the skin's coloured version when there is one, the
 * expression's variant when there is one, and tucked-in hair under a hat.
 */
export function pickLayers(
  art: Art[],
  ids: Set<number>,
  opts: { build: string; gender?: string; tone: string; expression?: string; hat?: boolean },
): Art[] {
  const expression = opts.expression ?? "neutral";
  const gender = opts.gender ?? "any";
  const byKey = new Map<string, Art[]>();
  for (const a of art) {
    if (!ids.has(a.item_id)) continue;
    if (a.build !== "any" && a.build !== opts.build) continue;
    const g = a.gender ?? "any";
    if (g !== "any" && g !== gender) continue;
    const k = `${a.item_id}:${a.layer}`;
    byKey.set(k, [...(byKey.get(k) ?? []), a]);
  }
  const out: Art[] = [];
  for (const rows of byKey.values()) {
    const hair = rows[0].layer === "hairf" || rows[0].layer === "hairb";
    const want = hair
      ? opts.hat && rows.some((r) => r.variant === "under_hat") ? "under_hat" : ""
      : rows.some((r) => r.variant === expression) ? expression : rows.some((r) => r.variant === "neutral") ? "neutral" : "";
    const v = rows.filter((r) => r.variant === want);
    if (!v.length) continue;
    const score = (r: Art) => (r.build === opts.build ? 2 : 0) + ((r.gender ?? "any") === gender ? 1 : 0);
    const best = Math.max(...v.map(score));
    const fit = v.filter((r) => score(r) === best);
    const toned = fit.filter((r) => r.tone === opts.tone);
    const pick = toned.length ? toned : fit.filter((r) => r.tone === "");
    out.push(...(pick.length ? pick : fit.slice(0, 1)));
  }
  const parts = ["fill", "flat", "shade", "line"];
  const at = (l: string) => LAYERS.indexOf(l as (typeof LAYERS)[number]);
  return out.sort((a, b) => at(a.layer) - at(b.layer) || parts.indexOf(a.part) - parts.indexOf(b.part));
}

/** The four bodies every non-body item needs art for, by its gender (null = unisex). */
export const BODIES = [
  { build: "athletic", gender: "female" },
  { build: "broad", gender: "female" },
  { build: "athletic", gender: "male" },
  { build: "broad", gender: "male" },
] as const;

/** Bodies an item can be worn on that have no art for it yet ("athletic female", ...). Empty = ready to go live. */
export function missingBodies(item: { slot: string; gender: string | null }, art: Pick<Art, "build" | "gender">[]): string[] {
  if (item.slot === "body") return art.length ? [] : ["its body"];
  return BODIES.filter((b) => !item.gender || item.gender === b.gender)
    .filter((b) => !art.some((a) => (a.build === "any" || a.build === b.build) && ((a.gender ?? "any") === "any" || a.gender === b.gender)))
    .map((b) => `${b.build} ${b.gender}`);
}
