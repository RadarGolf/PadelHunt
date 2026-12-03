"use server";

import { refresh } from "next/cache";
import { requireStaff } from "@/lib/auth";
import { friendlyError, type FormState } from "@/lib/forms";
import { parseLevelsForm } from "@/lib/levels";
import { createClient } from "@/lib/supabase/server";

export async function saveLevels(_: FormState, form: FormData): Promise<FormState> {
  await requireStaff(["editor"]);
  const parsed = parseLevelsForm(form);
  if (!parsed.ok) return { error: parsed.error };
  const supabase = await createClient();
  const { error } = await supabase.rpc("save_levels", { rows: parsed.rows });
  if (error) return { error: friendlyError(error, "Couldn't save the levels.") };
  refresh();
  return { ok: true, message: `Saved ${parsed.rows.length} levels. Every player's level is up to date.` };
}
