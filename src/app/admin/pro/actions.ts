"use server";

import { refresh } from "next/cache";
import { requireStaff } from "@/lib/auth";
import { friendlyError, type FormState } from "@/lib/forms";
import { createClient } from "@/lib/supabase/server";

/** Admins give a player Hunter Pro until a date (testers, prizes, support), or take a staff grant away. */
export async function setPro(_: FormState, form: FormData): Promise<FormState> {
  await requireStaff(["admin"]);
  const handle = String(form.get("handle") ?? "").trim().replace(/^@/, "");
  const months = Number(form.get("months"));
  if (!handle) return { error: "Type the player's @handle." };
  if (!Number.isInteger(months) || months < 0 || months > 24) return { error: "Pick 0 to 24 months." };
  const supabase = await createClient();
  const { data: player } = await supabase.from("profiles").select("id, handle").eq("handle", handle).maybeSingle();
  if (!player) return { error: `No player called @${handle}.` };
  const until = months === 0 ? null : new Date(Date.now() + months * 30.44 * 24 * 3600 * 1000).toISOString();
  const { error } = await supabase.rpc("staff_set_pro", { target_user: player.id, until: until as string });
  if (error) return { error: friendlyError(error, "Couldn't change Hunter Pro.") };
  refresh();
  return { ok: true, message: months === 0 ? `@${handle}'s staff Pro is taken away.` : `@${handle} has Hunter Pro for ${months} months.` };
}
