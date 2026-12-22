/** Poster colours worked out from one brand colour, kept dark enough for white text. */
export type Tint = { light: string; mid: string; deep: string };

export const EMBER_TINT: Tint = { light: "#FF9347", mid: "#E85002", deep: "#8F0C02" };

/** The quiet light behind Shop items that don't belong to a brand's store. */
export const SHELF_TINT: Tint = { light: "#CDBFB4", mid: "#6D5F57", deep: "#2E2623" };

const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as [number, number, number];
const hex = (c: number[]) => `#${c.map((n) => Math.round(n).toString(16).padStart(2, "0")).join("")}`;
const mix = (a: number[], b: number[], t: number) => a.map((n, i) => n + (b[i]! - n) * t);

/** Contrast of white text on a colour (WCAG 2). */
export function whiteContrast(colour: string) {
  const [r, g, b] = rgb(colour).map((n) => {
    const v = n / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 1.05 / (0.2126 * r! + 0.7152 * g! + 0.0722 * b! + 0.05);
}

export function tintFrom(colour: string | null | undefined): Tint {
  if (!colour || !/^#[0-9a-f]{6}$/i.test(colour)) return EMBER_TINT;
  const base = rgb(colour);
  let mid = base as number[];
  for (let t = 0; whiteContrast(hex(mid)) < 4.5 && t < 1; t += 0.05) mid = mix(base, [0, 0, 0], t);
  return { light: hex(mix(base, [255, 255, 255], 0.45)), mid: hex(mid), deep: hex(mix(mid, [0, 0, 0], 0.55)) };
}

/** The near-black a colour falls away to, for the ground of a page lit in it. */
export const floorOf = (t: Tint) => hex(mix(rgb(t.deep), [5, 4, 4], 0.72));
