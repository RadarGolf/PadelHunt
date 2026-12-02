/** Splits pasted codes (one per line, or comma separated), trims, de-duplicates and checks length. */
export function parseCodes(text: string): { codes: string[]; skipped: number } {
  const raw = text.split(/[\r\n,;\t]+/).map((s) => s.trim()).filter(Boolean);
  const seen = new Set<string>();
  let skipped = 0;
  for (const c of raw) {
    if (c.length < 3 || c.length > 64 || seen.has(c)) skipped++;
    else seen.add(c);
  }
  return { codes: [...seen], skipped };
}
