import "server-only";
import type { QuestCardData } from "@/components/game";
import { createClient } from "@/lib/supabase/server";

/** Live quests with the viewer's progress (0 for signed-out visitors). Pro-only quests wait for Hunter Pro. */
export async function getMyQuests(): Promise<
  (QuestCardData & { cadence: string | null; category: string | null })[]
> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("my_quests")
    .select(
      "slug, title, description, rule, category, cadence, target, goal, progress, completed_at, ends_at, badge_name, badge_tier, reward_title, reward_result, sort_order, pro_only, xp, coins, tier_targets, tier",
    )
    .eq("pro_only", false)
    .order("sort_order")
    .order("title");
  // Ended hunts drop off unless the player finished them.
  const now = Date.now();
  return (data ?? []).filter((q) => q.completed_at || !q.ends_at || new Date(q.ends_at).getTime() > now);
}
