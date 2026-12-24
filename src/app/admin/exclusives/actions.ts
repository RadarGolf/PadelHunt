"use server";

import { refresh } from "next/cache";
import { requireStaff } from "@/lib/auth";
import { friendlyError, type FormState } from "@/lib/forms";
import { createClient } from "@/lib/supabase/server";
import { BUNDLE_CODE, bundleCode } from "@/lib/wardrobe";

/** Adds a bundle, or saves the one with this id. An empty code on a new bundle gets one made up. */
export async function saveBundle(_: FormState, form: FormData): Promise<FormState> {
  await requireStaff(["editor"]);
  const id = Number(form.get("id")) || null;
  const name = String(form.get("name") ?? "").trim();
  const code = bundleCode(String(form.get("code") ?? ""));
  if (name.length < 2 || name.length > 60) return { error: "The name should be 2 to 60 characters." };
  if ((code || id) && !BUNDLE_CODE.test(code))
    return { error: "A code is 3 to 20 letters, numbers and dashes, such as STAR-01." };
  const supabase = await createClient();
  const { data, error } = id
    ? await supabase.from("item_bundles").update({ name, code }).eq("id", id).select("code").single()
    : await supabase.from("item_bundles").insert(code ? { name, code } : { name }).select("code").single();
  if (error?.code === "23505") return { error: `Another bundle already uses ${code}.` };
  if (error) return { error: friendlyError(error, "Couldn't save the bundle.") };
  refresh();
  return { ok: true, message: id ? "Saved." : `${data.code} added. Now add its items.` };
}

export type FoundPlayer = { id: string; handle: string; name: string | null; picture: string | null };

/** Players whose username or name contains what was typed, best match first. */
export async function findPlayers(typed: string): Promise<FoundPlayer[]> {
  await requireStaff(["admin"]);
  const q = String(typed).trim().replace(/^@/, "").toLowerCase().slice(0, 40);
  if (q.length < 2) return [];
  const like = `%${q.replace(/[\\%_]/g, "\\$&")}%`;
  const supabase = await createClient();
  const cols = "id, handle, display_name, avatar_path";
  // The exact username is asked for on its own, so a busy search can never push it off the list.
  const found = await Promise.all([
    supabase.from("profiles").select(cols).eq("handle", q),
    supabase.from("profiles").select(cols).ilike("handle", like).order("handle").limit(8),
    supabase.from("profiles").select(cols).ilike("display_name", like).order("handle").limit(8),
  ]);
  if (found.some((r) => r.error)) throw new Error("Couldn't search players.");
  const players = new Map(found.flatMap((r) => r.data ?? []).filter((p) => p.handle).map((p) => [p.id, p]));
  return [...players.values()].slice(0, 8).map((p) => ({
    id: p.id,
    handle: String(p.handle),
    name: p.display_name,
    picture: p.avatar_path ? supabase.storage.from("avatars").getPublicUrl(p.avatar_path).data.publicUrl : null,
  }));
}

export async function giveBundle(_: FormState, form: FormData): Promise<FormState> {
  await requireStaff(["admin"]);
  const player = String(form.get("player") ?? "");
  if (!player) return { error: "Find a player and pick them first." };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("staff_give_bundle", {
    target_bundle: Number(form.get("id")),
    target_user: player,
  });
  if (error) return { error: friendlyError(error, "Couldn't give the bundle.") };
  refresh();
  return { ok: true, message: `Given. They have ${data} ${data === 1 ? "item" : "items"} from it.` };
}

export async function takeBundle(_: FormState, form: FormData): Promise<FormState> {
  await requireStaff(["admin"]);
  const supabase = await createClient();
  const { error } = await supabase.rpc("staff_take_bundle", { target_bundle: Number(form.get("id")) });
  if (error) return { error: friendlyError(error, "Couldn't take the bundle back.") };
  refresh();
  return { ok: true, message: "Taken back." };
}
