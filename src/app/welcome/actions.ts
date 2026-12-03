"use server";

import { redirect } from "next/navigation";
import { getUserId, safeNext } from "@/lib/auth";
import { friendlyError, type FormState } from "@/lib/forms";
import { parseWelcomeForm } from "@/lib/onboarding";
import { createClient } from "@/lib/supabase/server";

export type HomeTown = { id: number; name: string; kind: string; parent: string | null };

export async function searchHomeTowns(q: string): Promise<HomeTown[]> {
  const text = String(q ?? "")
    .trim()
    .slice(0, 60);
  if (text.length < 2) return [];
  const supabase = await createClient();
  const { data } = await supabase.rpc("search_home_areas", { q: text });
  return (data ?? []).map((a) => ({ id: a.id, name: a.name, kind: a.kind, parent: a.parent }));
}

export async function searchHomeClubs(q: string): Promise<{ id: number; name: string; note: string | null }[]> {
  const text = String(q ?? "")
    .trim()
    .slice(0, 60);
  if (text.length < 2) return [];
  const supabase = await createClient();
  const { data } = await supabase.rpc("search_clubs", { q: text });
  return (data ?? []).map((c) => ({ id: c.id, name: c.name, note: [c.town, c.partner ? "partner" : null].filter(Boolean).join(" · ") || null }));
}

/** The home club field: a club id, empty to clear, or undefined when the form didn't include it. */
export async function readHomeClub(form: FormData): Promise<number | null | undefined> {
  if (!form.has("home_club_id")) return undefined;
  const id = Number(form.get("home_club_id"));
  return Number.isInteger(id) && id > 0 ? id : null;
}

export async function saveWelcome(_: FormState, form: FormData): Promise<FormState> {
  const userId = await getUserId();
  if (!userId) return { error: "Sign in first." };
  const parsed = parseWelcomeForm(form);
  if (!parsed.ok) return { error: parsed.error };
  const d = parsed.data;
  const supabase = await createClient();

  const { data: profile } = await supabase
    .from("profiles")
    .select("handle, home_area_id, home_club_id")
    .eq("id", userId)
    .maybeSingle();
  const update: { handle?: string; display_name?: string | null; home_area_id?: number; home_club_id?: number | null } = {};
  const homeClub = await readHomeClub(form);
  if (homeClub !== undefined && homeClub !== profile?.home_club_id) update.home_club_id = homeClub;
  if (d.handle) update.handle = d.handle;
  else if (!profile?.handle) return { error: "Pick a username." };
  if (form.has("display_name")) update.display_name = d.display_name || null;
  if (d.home_area_id && d.home_area_id !== profile?.home_area_id) update.home_area_id = d.home_area_id;
  if (Object.keys(update).length) {
    const { error } = await supabase.from("profiles").update(update).eq("id", userId);
    if (error)
      return {
        error:
          error.code === "23505"
            ? "That username is taken."
            : friendlyError(error, "Couldn't save. Try again."),
      };
  }

  const { error } = await supabase.from("player_preferences").upsert({
    user_id: userId,
    play_frequency: d.play_frequency,
    play_level: d.play_level,
    court_preference: d.court_preference,
    travel_miles: d.travel_miles,
    heard_from: d.heard_from,
    answered_at: new Date().toISOString(),
  });
  if (error) return { error: friendlyError(error, "Couldn't save your answers. Try again.") };
  redirect(safeNext(String(form.get("next") ?? "/me")));
}

export async function skipWelcome(_: FormState, form: FormData): Promise<FormState> {
  const userId = await getUserId();
  if (!userId) return { error: "Sign in first." };
  const supabase = await createClient();
  const { data: existing } = await supabase
    .from("player_preferences")
    .select("user_id")
    .eq("user_id", userId)
    .maybeSingle();
  if (!existing)
    await supabase
      .from("player_preferences")
      .insert({ user_id: userId, skipped_at: new Date().toISOString() });
  redirect(safeNext(String(form.get("next") ?? "/map")));
}
