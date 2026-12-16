export type ProRow = {
  user_id: string;
  handle: string | null;
  status: string;
  source: string;
  period: string | null;
  started_at: string;
  expires_at: string | null;
  will_renew: boolean;
  referral_code: string | null;
  paid_since: string | null;
};

const DAY = 24 * 3600 * 1000;

/**
 * Whether a sign-up through a creator or partner code counts towards their bonus (Sam, 8 Dec):
 * yearly members count once they've paid; monthly members once they're past the free month
 * and have been subscribed at least 3 months.
 */
export function countsForCreator(r: ProRow, now: Date): boolean {
  if (!r.referral_code || r.source === "staff" || !r.paid_since) return false;
  if (r.period === "year") return true;
  return now.getTime() - new Date(r.started_at).getTime() >= 90 * DAY;
}

export function creatorCounts(rows: ProRow[], now: Date) {
  const by = new Map<string, { code: string; counted: number; pending: number }>();
  for (const r of rows) {
    if (!r.referral_code || r.source === "staff") continue;
    const code = r.referral_code.toUpperCase();
    const c = by.get(code) ?? { code, counted: 0, pending: 0 };
    if (countsForCreator(r, now)) c.counted++;
    else if (r.status !== "expired") c.pending++;
    by.set(code, c);
  }
  return [...by.values()].sort((a, b) => b.counted - a.counted || a.code.localeCompare(b.code));
}
