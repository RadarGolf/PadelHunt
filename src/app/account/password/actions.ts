"use server";

import { getUserId } from "@/lib/auth";
import type { FormState } from "@/lib/forms";
import { passwordProblem } from "@/lib/password";
import { createClient } from "@/lib/supabase/server";

export async function setPassword(_: FormState, form: FormData): Promise<FormState> {
  if (!(await getUserId())) return { error: "Your sign-in has expired. Request a new reset link." };
  const password = form.get("password");
  const problem = passwordProblem(password);
  if (problem) return { error: problem };
  if (password !== form.get("confirm")) return { error: "The two passwords don't match." };
  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({ password: password as string });
  if (error) {
    if (error.code === "same_password")
      return { error: "That's already your password. Choose a different one." };
    if (error.code === "weak_password")
      return { error: "That password is too easy to guess. Try a longer one." };
    if (error.code === "reauthentication_needed")
      return { error: "For your safety, sign in again (or use a reset link) before changing your password." };
    return { error: "Couldn't save your password. Please try again." };
  }
  return { ok: true, message: "Password saved. Use it next time you sign in." };
}
