import "server-only";
import { DERIVED_TAGS } from "@/lib/quest-rules";
import { createClient } from "@/lib/supabase/server";

const FACILITY_GROUPS: Record<string, string> = {
  courts: "Courts",
  format: "Court format",
  venue: "Venue",
  facility: "Facilities",
  coaching: "Coaching",
};
const DERIVED_GROUP: Record<string, string> = {
  indoor: "Courts",
  outdoor: "Courts",
  england: "Where",
  scotland: "Where",
  wales: "Where",
  "northern-ireland": "Where",
  "west-coast": "Where",
  "east-coast": "Where",
  "inside-m25": "Where",
  island: "Where",
  partner: "Other",
};

/** Options for the quest form's pickers. */
export async function questFormOptions() {
  const supabase = await createClient();
  const [areas, badges, rewards, facilities, quests] = await Promise.all([
    supabase.from("areas").select("id, name, kind").in("kind", ["city", "county", "region"]).order("name"),
    supabase.from("badges").select("id, name, tier").order("name"),
    supabase.from("rewards").select("id, title, retailers ( name )").eq("active", true).order("title"),
    supabase.from("facilities").select("slug, label, category, sort_order").order("sort_order"),
    supabase.from("quests").select("category").not("category", "is", null),
  ]);
  const facilityTags = (facilities.data ?? []).map((f) => ({
    slug: f.slug,
    label: f.label,
    group: FACILITY_GROUPS[f.category] ?? "Facilities",
  }));
  const seen = new Set(facilityTags.map((t) => t.slug));
  const derived = Object.entries(DERIVED_TAGS)
    .filter(([slug]) => !seen.has(slug))
    .map(([slug, label]) => ({ slug, label, group: DERIVED_GROUP[slug] ?? "Other" }));
  const order = ["Courts", "Court format", "Venue", "Facilities", "Coaching", "Where", "Other"];
  const tags = [...facilityTags, ...derived].sort((a, b) => order.indexOf(a.group) - order.indexOf(b.group));
  return {
    tags,
    categories: [...new Set((quests.data ?? []).map((q) => q.category as string))].sort(),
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
