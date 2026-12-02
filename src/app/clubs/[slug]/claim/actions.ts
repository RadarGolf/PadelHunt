"use server";

import { z } from "zod";
import { updateTag } from "next/cache";
import { getUserId } from "@/lib/auth";
import { CLUBS_TAG } from "@/lib/data/clubs";
import { friendlyError, type FormState } from "@/lib/forms";
import { createClient } from "@/lib/supabase/server";

const schema = z.object({
  clubId: z.coerce.number().int().positive(),
  contactName: z.string().trim().min(2, "Add your name").max(80),
  role: z.string().trim().min(2, "Add your role at the club").max(80),
  email: z.email("Add a valid work email"),
  phone: z.string().trim().max(30).optional(),
  message: z.string().trim().max(1000).optional(),
});

export async function submitClaim(_prev: FormState, formData: FormData): Promise<FormState> {
  if (!(await getUserId())) return { error: "Please sign in first." };
  const parsed = schema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Check the form." };
  const d = parsed.data;
  const supabase = await createClient();
  const { error } = await supabase.rpc("submit_claim", {
    target_club: d.clubId,
    contact_name: d.contactName,
    role_at_club: d.role,
    work_email: d.email,
    phone: d.phone || undefined,
    message: d.message || undefined,
  });
  if (error) return { error: friendlyError(error, "We couldn't send your claim. Please try again.") };
  updateTag(CLUBS_TAG);
  return {
    ok: true,
    message: "Thanks! We'll check your claim and email you, usually within two working days.",
  };
}
