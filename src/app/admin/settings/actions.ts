"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireStaff } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export type SaveState = { ok?: boolean; error?: string };

const schema = z.object({
  key: z.string().regex(/^[a-z0-9_.]+$/),
  value: z.string().max(10_000),
});

export async function saveSetting(_prev: SaveState, formData: FormData): Promise<SaveState> {
  const { userId } = await requireStaff(["admin"]);
  const parsed = schema.safeParse({ key: formData.get("key"), value: formData.get("value") });
  if (!parsed.success) return { error: "Invalid setting." };

  let value: unknown;
  try {
    value = JSON.parse(parsed.data.value);
  } catch {
    return { error: 'Value must be valid JSON, e.g. 300, true or "text".' };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("settings")
    .update({ value: value as never, updated_by: userId })
    .eq("key", parsed.data.key);
  if (error) return { error: "Couldn't save. Only admins can change settings." };

  revalidatePath("/admin/settings");
  return { ok: true };
}
