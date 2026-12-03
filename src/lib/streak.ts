/** Weekly scan streaks. Days are London dates (YYYY-MM-DD); weeks start on Monday. */

function monday(day: string): string {
  const d = new Date(`${day}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  return d.toISOString().slice(0, 10);
}

function addWeeks(week: string, n: number): string {
  const d = new Date(`${week}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 7 * n);
  return d.toISOString().slice(0, 10);
}

export function londonToday(now = new Date()): string {
  return now.toLocaleDateString("en-CA", { timeZone: "Europe/London" });
}

export type StreakWeek = { week: string; scanned: boolean; current: boolean };

/**
 * The streak is the run of back-to-back weeks with a scan, ending this week, or last week if
 * this week has no scan yet (the streak is still alive until the week ends).
 */
export function weekStreak(days: string[], today: string, show = 6): { streak: number; weeks: StreakWeek[] } {
  const scanned = new Set(days.map(monday));
  const thisWeek = monday(today);
  let w = scanned.has(thisWeek) ? thisWeek : addWeeks(thisWeek, -1);
  let streak = 0;
  while (scanned.has(w)) {
    streak++;
    w = addWeeks(w, -1);
  }
  const weeks = Array.from({ length: show }, (_, i) => {
    const week = addWeeks(thisWeek, i - (show - 1));
    return { week, scanned: scanned.has(week), current: week === thisWeek };
  });
  return { streak, weeks };
}

/** The first day worth loading scans from to work out a streak (about a year back). */
export function streakSince(today: string, weeks = 60): string {
  return addWeeks(monday(today), -weeks);
}
