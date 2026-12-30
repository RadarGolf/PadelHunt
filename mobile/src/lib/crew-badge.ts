/**
 * Crew badges (Sam, 30 Dec): ten shapes and metals, a new one every 3 Levels up to Level 28. The two Levels in
 * between each add a small star. All drawn from the points below, on a grid with the badge's middle at 0, 0.
 */
type Shape = "circle" | "square" | "diamond" | "pentagon" | "hexagon" | "octagon" | "shield" | "star8" | "star10" | "crest";
type Four = [string, string, string, string];
export type BadgeLook = { name: string; shape: Shape; /** Light to dark. */ c: Four; ink: string; lip: string; plate?: Four; ribbon?: "short" | "long"; crown?: boolean; laurel?: boolean; wings?: boolean };

export const GOLD: Four = ["#FFEBAE", "#F2BE4A", "#C28718", "#7A4F08"];
export const LOCKED: Four = ["#4A423E", "#332C29", "#241E1C", "#17110F"];
export const BADGES: BadgeLook[] = [
  { name: "Iron", shape: "circle", c: ["#9A918B", "#6B635E", "#47403C", "#2A2522"], ink: "#F4EEE9", lip: "#2A2522" },
  { name: "Bronze", shape: "square", c: ["#F4BE8E", "#C9834A", "#965526", "#5E2F10"], ink: "#3B1A05", lip: "#F7CDA5" },
  { name: "Silver", shape: "diamond", c: ["#FFFFFF", "#CDD2D8", "#959CA5", "#5B626B"], ink: "#23282E", lip: "#FFFFFF" },
  { name: "Gold", shape: "pentagon", c: GOLD, ink: "#442A02", lip: "#FFF0C0" },
  { name: "Ember", shape: "hexagon", c: ["#FFB27A", "#F16001", "#BF2F02", "#6E1202"], ink: "#FFFFFF", lip: "#8A1D02", ribbon: "short" },
  { name: "Emerald", shape: "octagon", c: ["#A5F2C8", "#2FB873", "#0F7A48", "#053F25"], ink: "#FFFFFF", lip: "#064A2B", ribbon: "short" },
  { name: "Sapphire", shape: "shield", c: ["#B4DCFF", "#3E94F0", "#1657B0", "#08295E"], ink: "#FFFFFF", lip: "#0A3170", ribbon: "short" },
  { name: "Ruby", shape: "star8", c: ["#FFB3B8", "#EC3A4C", "#A80F26", "#5A0412"], ink: "#FFFFFF", lip: "#6A0617", ribbon: "long", crown: true },
  { name: "Amethyst", shape: "star10", c: ["#E9C8FF", "#A25BEB", "#6A27B0", "#340B63"], ink: "#FFFFFF", lip: "#3D0F70", ribbon: "long", laurel: true },
  { name: "Black Gold", shape: "crest", c: ["#FFEBAE", "#F2BE4A", "#B87C14", "#6B4406"], ink: "#FFE3A0", lip: "#000000", plate: ["#4A403A", "#221B18", "#0E0A09", "#000000"], ribbon: "long", crown: true, wings: true },
];

export const EVERY = 3;
export const levelOfBadge = (i: number) => i * EVERY + 1;
/** Which badge a Level wears, and how many stars are on it. */
export function badgeAt(level: number): { i: number; look: BadgeLook; stars: number } {
  const n = Math.max(1, Math.floor(level)) - 1;
  const i = Math.min(BADGES.length - 1, Math.floor(n / EVERY));
  return { i, look: BADGES[i]!, stars: Math.min(EVERY - 1, n - i * EVERY) };
}
/** The badges still to come, nearest first. */
export const badgesAhead = (level: number, most = 4) => BADGES.map((_, i) => levelOfBadge(i)).filter((l) => l > level).slice(0, most);

/** What the captain types, as the badge shows it: one to three capitals or numbers. */
export const cleanInitials = (typed: string) =>
  typed.normalize("NFKD").replace(/[^A-Za-z0-9]/g, "").toUpperCase().slice(0, 3);

type P = [number, number];
export const n2 = (n: number) => n.toFixed(2);
const ring = (n: number, r: number, turn = 0, r2 = r): P[] =>
  Array.from({ length: n }, (_, i) => {
    const a = -Math.PI / 2 + turn + (i * 2 * Math.PI) / n;
    const q = i % 2 ? r2 : r;
    return [q * Math.cos(a), q * Math.sin(a)];
  });
export const SHAPES: Record<Shape, P[]> = {
  circle: ring(48, 50),
  square: ring(4, 62, Math.PI / 4),
  diamond: ring(4, 62),
  pentagon: ring(5, 56).map(([x, y]): P => [x, y + 3]),
  hexagon: ring(6, 55),
  octagon: ring(8, 54, Math.PI / 8),
  shield: [[-46, -45], [0, -54], [46, -45], [46, 8], [28, 38], [0, 57], [-28, 38], [-46, 8]],
  star8: ring(16, 58, 0, 47),
  star10: ring(24, 59, 0, 49),
  crest: [[-50, -40], [-26, -47], [0, -56], [26, -47], [50, -40], [47, 6], [32, 36], [0, 60], [-32, 36], [-47, 6]],
};
export const ROUND: Record<Shape, number> = { circle: 0, square: 14, diamond: 13, pentagon: 9, hexagon: 8, octagon: 5, shield: 7, star8: 3, star10: 2.2, crest: 5 };
/** The round field behind the initials. Shields and crests follow their own outline instead. */
export const FIELD: Record<Shape, number> = { circle: 38, square: 32, diamond: 34, pentagon: 37, hexagon: 38, octagon: 38, shield: 0, star8: 36, star10: 36, crest: 0 };
export const MIDDLE: Partial<Record<Shape, number>> = { shield: -3, crest: -3, pentagon: 3 };

export const grow = (p: P[], k: number): P[] => p.map(([x, y]) => [x * k, y * k]);
/** An outline with its corners rounded by `r`. */
export function outline(p: P[], r: number): string {
  if (!r) return `M${p.map((q) => q.map(n2).join(" ")).join("L")}Z`;
  let d = "";
  p.forEach((b, i) => {
    const a = p[(i + p.length - 1) % p.length]!;
    const c = p[(i + 1) % p.length]!;
    const go = (t: P): P => {
      const l = Math.hypot(t[0] - b[0], t[1] - b[1]);
      const k = Math.min(r, l / 2) / l;
      return [b[0] + (t[0] - b[0]) * k, b[1] + (t[1] - b[1]) * k];
    };
    d += `${i ? "L" : "M"}${go(a).map(n2).join(" ")}Q${b.map(n2).join(" ")} ${go(c).map(n2).join(" ")}`;
  });
  return `${d}Z`;
}
const hex = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
export const mix = (a: string, b: string, t: number) =>
  `#${hex(a).map((v, i) => Math.round(v + (hex(b)[i]! - v) * t).toString(16).padStart(2, "0")).join("")}`;

/** The bevel: one facet a side, lit from the top left. */
export function facets(p: P[], k: number, c: Four): { d: string; fill: string }[] {
  const q = grow(p, k);
  return p.map((a, i) => {
    const j = (i + 1) % p.length;
    const b = p[j]!;
    const nx = b[1] - a[1];
    const ny = a[0] - b[0];
    const t = Math.max(0, Math.min(1, 0.5 - ((nx * 0.55 + ny * 0.83) / (Math.hypot(nx, ny) || 1)) * 0.5));
    return { d: `M${[a, b, q[j]!, q[i]!].map((x) => x.map(n2).join(" ")).join("L")}Z`, fill: t > 0.5 ? mix(c[1], c[0], (t - 0.5) * 2) : mix(c[2], c[1], t * 2) };
  });
}
/** A five-pointed star with its middle at x, y. */
export const starPath = (x: number, y: number, r: number) => outline(ring(10, r, 0, r * 0.48).map(([a, b]): P => [a + x, b + y]), 0);
