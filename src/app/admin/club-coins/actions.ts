"use server";

import { refresh } from "next/cache";
import { requireStaff } from "@/lib/auth";
import { friendlyError, type FormState } from "@/lib/forms";
import { createClient } from "@/lib/supabase/server";

/** Has the next run make a club's Coins again from the same logo. */
export async function remakeCoins(_: FormState, form: FormData): Promise<FormState> {
  await requireStaff(["editor"]);
  const club = Number(form.get("club"));
  if (!Number.isInteger(club)) return { error: "Pick a club." };
  const { error } = await (await createClient()).rpc("remake_club_coins", { target_club: club });
  if (error) return { error: friendlyError(error, "Couldn't do that.") };
  refresh();
  return { ok: true };
}
