"use server";

import { refresh, updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { requireStaff } from "@/lib/auth";
import { CLUBS_TAG } from "@/lib/data/clubs";
import { friendlyError, type FormState } from "@/lib/forms";
import { parseQuestForm, slugify } from "@/lib/quest-form";
import { createClient } from "@/lib/supabase/server";

/** Creates (no id) or updates a quest, including its club list. */
export async function saveQuest(_: FormState, form: FormData): Promise<FormState> {
  await requireStaff(["editor"]);
  const parsed = parseQuestForm(form);
  if (!parsed.success) return { error: parsed.error };
  const { quest, clubSlugs } = parsed.data;
  const supabase = await createClient();
  const usesList = Boolean(quest.rule.club?.quest_list);

  let clubIds: number[] = [];
  if (usesList) {
    const { data } = await supabase.from("clubs").select("id, slug").in("slug", clubSlugs);
    const found = new Set((data ?? []).map((c) => c.slug));
    const missing = clubSlugs.filter((s) => !found.has(s));
    if (missing.length) return { error: `Couldn't find: ${missing.slice(0, 5).join(", ")}${missing.length > 5 ? "…" : ""}` };
    clubIds = (data ?? []).map((c) => c.id);
    if ((quest.rule.count ?? "clubs") === "clubs" && quest.target > clubIds.length)
      return { error: `The target (${quest.target}) is more than the ${clubIds.length} clubs listed.` };
  }

  const id = Number(form.get("id")) || null;
  const res = id
    ? await supabase.from("quests").update(quest).eq("id", id).select("id").single()
    : await supabase.from("quests").insert(quest).select("id").single();
  if (res.error) {
    return { error: res.error.code === "23505" ? "Another quest already uses that web address name." : friendlyError(res.error, "Couldn't save the quest.") };
  }
  const questId = res.data.id;
  if (usesList) {
    const del = await supabase.from("quest_clubs").delete().eq("quest_id", questId);
    if (del.error) return { error: friendlyError(del.error, "Couldn't save the club list.") };
    const ins = await supabase.from("quest_clubs").insert(clubIds.map((club_id) => ({ quest_id: questId, club_id })));
    if (ins.error) return { error: friendlyError(ins.error, "Couldn't save the club list.") };
  }
  updateTag(CLUBS_TAG); // the map's "in a quest" filter
  if (!id) redirect(`/admin/quests/${questId}?saved=1`);
  refresh();
  return { ok: true, message: "Saved." };
}

export async function setQuestPublished(form: FormData) {
  await requireStaff(["editor"]);
  const id = Number(form.get("id"));
  if (!Number.isInteger(id)) return;
  const supabase = await createClient();
  const { error } = await supabase.from("quests").update({ published: form.get("published") === "on" }).eq("id", id);
  if (error) throw new Error(error.message);
  updateTag(CLUBS_TAG);
  refresh();
}

export async function deleteQuest(form: FormData) {
  await requireStaff(["editor"]);
  const id = Number(form.get("id"));
  if (!Number.isInteger(id)) return;
  const supabase = await createClient();
  const { error } = await supabase.from("quests").delete().eq("id", id).eq("published", false);
  if (error) throw new Error(error.message);
  updateTag(CLUBS_TAG);
  redirect("/admin/quests");
}

export async function createStarterQuests(): Promise<FormState> {
  await requireStaff(["editor"]);
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("create_starter_quests", {});
  if (error) return { error: friendlyError(error, "Couldn't create the starter quests.") };
  const r = data as { milestones: number; area_quests: number; chappers_clubs: number; base_quests: number };
  refresh();
  return {
    ok: true,
    message: `Added ${r.base_quests} base quests, ${r.milestones} milestones and ${r.area_quests} city/county drafts. Chappers Quest lists ${r.chappers_clubs} clubs.`,
  };
}

/** Works out county neighbours from club locations (keeps any already set). */
export async function suggestNeighbours(_: FormState, form: FormData): Promise<FormState> {
  await requireStaff(["editor"]);
  const miles = Math.min(50, Math.max(1, Number(form.get("miles")) || 12));
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("suggest_county_neighbours", { miles });
  if (error) return { error: friendlyError(error, "Couldn't work out neighbours.") };
  refresh();
  return { ok: true, message: `Added ${data ?? 0} neighbour links.` };
}

/** Adds (both ways) or removes a county neighbour pair. */
export async function setNeighbours(_: FormState, form: FormData): Promise<FormState> {
  await requireStaff(["editor"]);
  const a = Number(form.get("a"));
  const b = Number(form.get("b"));
  if (!Number.isInteger(a) || !Number.isInteger(b) || a === b) return { error: "Pick two different counties." };
  const supabase = await createClient();
  const pairs = [
    { area_id: a, neighbour_id: b },
    { area_id: b, neighbour_id: a },
  ];
  const { error } =
    form.get("remove") === "1"
      ? await supabase.from("area_neighbours").delete().or(`and(area_id.eq.${a},neighbour_id.eq.${b}),and(area_id.eq.${b},neighbour_id.eq.${a})`)
      : await supabase.from("area_neighbours").upsert(pairs, { ignoreDuplicates: true });
  if (error) return { error: friendlyError(error, "Couldn't save that.") };
  refresh();
  return { ok: true, message: form.get("remove") === "1" ? "Removed." : "Added." };
}

export async function saveBadge(_: FormState, form: FormData): Promise<FormState> {
  await requireStaff(["editor"]);
  const name = String(form.get("name") ?? "").trim();
  const tier = String(form.get("tier") ?? "bronze");
  if (name.length < 2 || name.length > 60) return { error: "Badge names are 2 to 60 characters." };
  if (!["bronze", "silver", "gold"].includes(tier)) return { error: "Pick a tier." };
  const supabase = await createClient();
  const { error } = await supabase.from("badges").insert({
    slug: slugify(String(form.get("slug") || name)).slice(0, 60),
    name,
    description: String(form.get("description") ?? "").trim() || null,
    tier: tier as "bronze" | "silver" | "gold",
  });
  if (error) return { error: error.code === "23505" ? "A badge with that name already exists." : friendlyError(error, "Couldn't add the badge.") };
  refresh();
  return { ok: true, message: `${name} added.` };
}
