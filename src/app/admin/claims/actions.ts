"use server";

import { updateTag } from "next/cache";
import { requireStaff } from "@/lib/auth";
import { CLUBS_TAG } from "@/lib/data/clubs";
import { createClient } from "@/lib/supabase/server";

export async function decideClaim(formData: FormData) {
  await requireStaff(["editor"]);
  const id = Number(formData.get("id"));
  const approve = formData.get("decision") === "approve";
  const note = String(formData.get("note") ?? "").slice(0, 500) || undefined;
  if (!Number.isInteger(id)) return;
  const supabase = await createClient();
  const { error } = await supabase.rpc("decide_claim", { claim: id, approve, note });
  if (error) throw new Error(error.message);
  updateTag(CLUBS_TAG);
}
