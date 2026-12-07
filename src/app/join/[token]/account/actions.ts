"use server";

import { redirect } from "next/navigation";
import { updateTag } from "next/cache";
import { z } from "zod";
import { getUserId } from "@/lib/auth";
import { isInviteToken } from "@/lib/club-join";
import { CLUBS_TAG } from "@/lib/data/clubs";
import { publicEnv } from "@/lib/env";
import { friendlyError } from "@/lib/forms";
import { passwordProblem } from "@/lib/password";
import { createClient } from "@/lib/supabase/server";

export type JoinState = { error?: string; sent?: string; review?: boolean };

const details = z.object({
  token: z.string().refine(isInviteToken, "This link doesn't work."),
  name: z.string().trim().min(2, "Add your name").max(80),
  role: z.string().trim().min(2, "Add your role at the club").max(80),
  agree: z.literal("on", { message: "Tick the box to confirm you can sign the club up" }),
});

/** Already signed in: take up the invite. Same email as the invite joins; any other goes to staff. */
async function accept(token: string, name: string, role: string): Promise<JoinState> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("accept_club_invite", { token, contact_name: name, role_at_club: role });
  if (error) return { error: friendlyError(error, "We couldn't claim the club. Please try again.") };
  updateTag(CLUBS_TAG);
  const result = data as { result: "joined" | "review"; slug: string };
  if (result.result === "review") return { review: true };
  redirect(`/join/${token}/plan`);
}

export async function joinSignedIn(_prev: JoinState, formData: FormData): Promise<JoinState> {
  const parsed = details.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Check the form." };
  if (!(await getUserId())) return { error: "Please sign in first." };
  return accept(parsed.data.token, parsed.data.name, parsed.data.role);
}

/**
 * New account. Supabase emails a confirmation link (that's how we know the inbox is theirs); it
 * brings them back here signed in, with their name and role saved, ready to finish in one tap.
 */
export async function joinNewAccount(_prev: JoinState, formData: FormData): Promise<JoinState> {
  const parsed = details.extend({ email: z.email("Add a valid email") }).safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Check the form." };
  const password = formData.get("password");
  const problem = passwordProblem(password);
  if (problem) return { error: problem };
  const { token, name, role, email } = parsed.data;
  const back = `/join/${token}/account`;
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email,
    password: password as string,
    options: {
      emailRedirectTo: `${publicEnv.NEXT_PUBLIC_SITE_URL}/auth/callback?next=${encodeURIComponent(back)}`,
      data: { full_name: name, club_role: role },
    },
  });
  if (error) {
    if (error.status === 429 || /rate limit/i.test(error.message))
      return { error: "Too many sign-ups just now. Please wait a few minutes and try again." };
    if (error.code === "user_already_exists" || error.code === "email_exists")
      return { error: "There's already an account with that email. Sign in instead." };
    if (error.code === "weak_password") return { error: "That password is too easy to guess. Try a longer one." };
    return { error: "We couldn't create your account. Please try again shortly." };
  }
  // Email confirmation switched off (local and test setups): carry straight on.
  if (data.session) return accept(token, name, role);
  return { sent: email };
}
