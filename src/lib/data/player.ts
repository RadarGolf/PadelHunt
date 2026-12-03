import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/database.types";
import { levelProgress } from "@/lib/levels";
import { londonToday, streakSince, weekStreak, type StreakWeek } from "@/lib/streak";

export type PlayerSummary = {
  xp: number;
  level: number;
  coins: number;
  title: string | null;
  next: { level: number | null; xp: number | null; coins: number | null };
  bar: number;
  streak: number;
  weeks: StreakWeek[];
};

/** Level, XP bar, coins and weekly streak for the signed-in player. */
export async function getPlayerSummary(
  supabase: SupabaseClient<Database>,
  userId: string,
): Promise<PlayerSummary> {
  const today = londonToday();
  const [{ data: progress }, { data: level2 }, { data: scanDays }] = await Promise.all([
    supabase
      .from("my_progress")
      .select("xp, level, coins, level_xp, level_title, next_level, next_level_xp, next_level_coins")
      .maybeSingle(),
    // Players who haven't earned anything yet have no progress row, so show level 2 as the next step.
    supabase.from("levels").select("level, xp_required, coins").eq("level", 2).maybeSingle(),
    supabase
      .from("scans")
      .select("scan_day")
      .eq("user_id", userId)
      .eq("flagged", false)
      .gte("scan_day", streakSince(today)),
  ]);
  const xp = progress?.xp ?? 0;
  const next = progress
    ? { level: progress.next_level, xp: progress.next_level_xp, coins: progress.next_level_coins }
    : { level: level2?.level ?? null, xp: level2?.xp_required ?? null, coins: level2?.coins ?? null };
  const { streak, weeks } = weekStreak(
    (scanDays ?? []).map((s) => s.scan_day),
    today,
  );
  return {
    xp,
    level: progress?.level ?? 1,
    coins: progress?.coins ?? 0,
    title: progress?.level_title ?? null,
    next,
    bar: Math.round(levelProgress(xp, progress?.level_xp ?? 0, next.xp) * 100),
    streak,
    weeks,
  };
}
