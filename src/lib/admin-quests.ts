import "server-only";
import { createClient } from "@/lib/supabase/server";

/** Options for the quest form's pickers. */
export async function questFormOptions() {
  const supabase = await createClient();
  const [areas, badges, rewards] = await Promise.all([
    supabase.from("areas").select("id, name, kind").in("kind", ["city", "county", "region"]).order("name"),
    supabase.from("badges").select("id, name, tier").order("name"),
    supabase.from("rewards").select("id, title, retailers ( name )").eq("active", true).order("title"),
  ]);
  return {
    areas: areas.data ?? [],
    badges: (badges.data ?? []).map((b) => ({ id: b.id, label: `${b.name} (${b.tier})` })),
    rewards: (rewards.data ?? []).map((r) => ({ id: r.id, label: `${r.retailers?.name}: ${r.title}` })),
  };
}

/** Number of players who finished each quest. */
export async function completionCounts(): Promise<Map<number, number>> {
  const supabase = await createClient();
  const { data } = await supabase.from("quest_progress").select("quest_id").not("completed_at", "is", null);
  const counts = new Map<number, number>();
  for (const r of data ?? []) counts.set(r.quest_id, (counts.get(r.quest_id) ?? 0) + 1);
  return counts;
}
