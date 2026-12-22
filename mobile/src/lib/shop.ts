/** The bits of the Shop that are plain sums and sorting, so they can be tested on their own. */

type Piece = { id: number; slot: string; price: number; brand: string | null; stock_left: number | null };

const key = (name: string | null | undefined) => (name ?? "").trim().toLowerCase();

/** Everything a brand has on sale. Matches the way the database pairs items with stores. */
export const itemsOf = <T extends Piece>(items: T[], brand: string) => items.filter((i) => key(i.brand) === key(brand));

/** One outfit from a brand's kit: the first piece for each part of the body. */
export function outfit<T extends Piece>(items: T[]): T[] {
  const seen = new Set<string>();
  return items.filter((i) => !seen.has(i.slot) && Boolean(seen.add(i.slot)));
}

/** What's left to buy in an outfit, and what it costs. */
export function leftToBuy<T extends Piece>(pieces: T[], owned: Set<number>) {
  const need = pieces.filter((i) => !owned.has(i.id) && !(i.stock_left != null && i.stock_left <= 0));
  return { need, price: need.reduce((n, i) => n + i.price, 0) };
}
