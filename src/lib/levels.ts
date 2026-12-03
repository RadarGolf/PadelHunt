export type LevelRow = { level: number; xp_required: number; coins: number; title: string | null };

/**
 * Reads the /admin/levels form: rows named xp_1, coins_1, title_1, xp_2… Rows with an empty XP box are dropped
 * (that's how a level is removed). Levels are renumbered 1, 2, 3… in XP order, and level 1 always starts at 0 XP.
 */
export function parseLevelsForm(
  form: FormData,
): { ok: true; rows: LevelRow[] } | { ok: false; error: string } {
  const rows: LevelRow[] = [];
  for (const [key, raw] of form.entries()) {
    const m = /^xp_(\d+)$/.exec(key);
    if (!m) continue;
    const xpText = String(raw).trim().replace(/,/g, "");
    if (xpText === "") continue;
    const n = m[1];
    const xp = Number(xpText);
    const coinsText = String(form.get(`coins_${n}`) ?? "")
      .trim()
      .replace(/,/g, "");
    const coins = coinsText === "" ? 0 : Number(coinsText);
    if (!Number.isInteger(xp) || xp < 0 || xp > 100_000_000)
      return { ok: false, error: `Level ${n}: XP must be a whole number.` };
    if (!Number.isInteger(coins) || coins < 0 || coins > 100_000)
      return { ok: false, error: `Level ${n}: coins must be 0 to 100,000.` };
    const title =
      String(form.get(`title_${n}`) ?? "")
        .trim()
        .slice(0, 40) || null;
    rows.push({ level: 0, xp_required: xp, coins, title });
  }
  rows.sort((a, b) => a.xp_required - b.xp_required);
  if (rows.length < 2) return { ok: false, error: "Keep at least two levels." };
  if (rows[0].xp_required !== 0) return { ok: false, error: "Level 1 must start at 0 XP." };
  for (let i = 1; i < rows.length; i++) {
    if (rows[i].xp_required === rows[i - 1].xp_required) {
      return {
        ok: false,
        error: `Two levels need ${rows[i].xp_required} XP. Each level needs more XP than the last.`,
      };
    }
  }
  rows.forEach((r, i) => {
    r.level = i + 1;
    if (i === 0) r.coins = 0;
  });
  return { ok: true, rows };
}

/** Where a player sits between two levels, as 0..1 for a progress bar. */
export function levelProgress(xp: number, levelXp: number, nextLevelXp: number | null): number {
  if (nextLevelXp == null || nextLevelXp <= levelXp) return 1;
  return Math.max(0, Math.min(1, (xp - levelXp) / (nextLevelXp - levelXp)));
}
