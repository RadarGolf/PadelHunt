/**
 * Where a group of hunters stands (Sam, 27 Dec: everyone the same size, next to each other).
 * Up to four stand in one row. Five to eight make two rows, the second one looking through the gaps.
 */
export type Spot = {
  /** Places along the row, counted from its middle. Half steps in the back row. */
  at: number;
  back: boolean;
};

export const MOST = 8;

/** Spots for `n` hunters: the front row from left to right, then the back row. */
export function standing(n: number): Spot[] {
  const all = Math.max(0, Math.min(MOST, n));
  const front = all > 4 ? Math.ceil(all / 2) : all;
  const back = all - front;
  const spots: Spot[] = Array.from({ length: front }, (_, i) => ({ at: i - (front - 1) / 2, back: false }));
  // One fewer behind fills the gaps. As many behind stands half a step to the left.
  for (let i = 0; i < back; i++) spots.push({ at: i - (back - 1) / 2 - (back === front ? 0.5 : 0), back: true });
  return spots;
}

/** How far a hunter reaches either side of their middle, for every point of height. The racket hangs on the left. */
export const REACH = { left: 0.31, right: 0.225 };
/** The closest two hunters can stand before their faces touch. */
export const CLOSE = 0.17;
/** How much higher the back row stands. */
export const RAISE = 0.18;

/** One height for everyone, and how far apart they stand, in a space `w` by `height`. */
export function fitRow(n: number, w: number, height: number): { h: number; step: number; shift: number } {
  const spots = standing(n);
  const two = spots.some((s) => s.back);
  const lo = Math.min(0, ...spots.map((s) => s.at));
  const hi = Math.max(0, ...spots.map((s) => s.at));
  const gaps = hi - lo;
  const h = Math.min(two ? height / (1 + RAISE) : height, w / (REACH.left + REACH.right + CLOSE * gaps));
  const step = gaps ? Math.min(h * 0.36, (w - h * (REACH.left + REACH.right)) / gaps) : 0;
  // Middle of the screen, unless a racket or an arm would go off the side.
  const least = h * REACH.left - (w / 2 + lo * step);
  const most = w - h * REACH.right - (w / 2 + hi * step);
  return { h, step, shift: Math.min(Math.max(0, least), Math.max(most, least)) };
}
