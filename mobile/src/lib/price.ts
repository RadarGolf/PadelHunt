/** "£4 a month" -> ["£4", "a month"]. */
export function splitPrice(label: string): [string, string] {
  const i = label.indexOf(" ");
  return i > 0 ? [label.slice(0, i), label.slice(i + 1)] : [label, ""];
}

const amount = (label: string) => {
  const n = Number(label.replace(/,(?=\d{3}\b)/g, "").match(/\d+(?:\.\d+)?/)?.[0]);
  return Number.isFinite(n) ? n : null;
};

/**
 * What a year saves against twelve months, worked out from the two price labels, such as "£3".
 * Null when there is no saving or the prices aren't both in pounds, so the page never over-promises.
 */
export function yearSaving(month: string, year: string): string | null {
  if (!month.startsWith("£") || !year.startsWith("£")) return null;
  const m = amount(month);
  const y = amount(year);
  if (m == null || y == null) return null;
  const pence = Math.round(m * 1200 - y * 100);
  return pence > 0 ? `£${(pence / 100).toFixed(2).replace(/\.00$/, "")}` : null;
}
