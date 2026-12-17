/** Which art layers to draw for a look. Pure, so it can be tested without the app (matches src/lib/wardrobe.ts on the web). */

export const LAYERS = [
  "hairb", "body", "sock", "shoe", "btm", "top", "nose", "mark", "mouth",
  "eye", "brow", "beard", "hairf", "glas", "head", "wrist", "rack", "hand",
] as const;

export type Art = { item_id: number; build: string; layer: string; variant: string; part: string; tone: string; path: string };

/**
 * Picks the art for a look, back to front: the body's build (or "any"), the skin's coloured stand-in when
 * there is one, the expression's variant when there is one, and tucked-in hair under a hat.
 */
export function pickLayers(art: Art[], ids: Set<number>, opts: { build: string; tone: string; expression?: string; hat?: boolean }): Art[] {
  const expression = opts.expression ?? "neutral";
  const byKey = new Map<string, Art[]>();
  for (const a of art) {
    if (!ids.has(a.item_id)) continue;
    if (a.build !== "any" && a.build !== opts.build) continue;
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
    const build = v.some((r) => r.build === opts.build) ? v.filter((r) => r.build === opts.build) : v;
    const toned = build.filter((r) => r.tone === opts.tone);
    const pick = toned.length ? toned : build.filter((r) => r.tone === "");
    out.push(...(pick.length ? pick : build.slice(0, 1)));
  }
  const parts = ["fill", "flat", "shade", "line"];
  const at = (l: string) => LAYERS.indexOf(l as (typeof LAYERS)[number]);
  return out.sort((a, b) => at(a.layer) - at(b.layer) || parts.indexOf(a.part) - parts.indexOf(b.part));
}

