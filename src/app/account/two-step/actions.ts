"use server";

import { redirect } from "next/navigation";
import { getUserId, safeNext } from "@/lib/auth";
import type { FormState } from "@/lib/forms";
import { createClient } from "@/lib/supabase/server";

export type Enrollment = { error?: string; factorId?: string; qr?: string; secret?: string };

/** Starts adding an authenticator app: returns the QR code to scan. */
export async function startTwoStep(): Promise<Enrollment> {
  if (!(await getUserId())) return { error: "Please sign in again." };
  const supabase = await createClient();
  // Clear out any half-finished set-up from an earlier attempt.
  const { data: factors } = await supabase.auth.mfa.listFactors();
  for (const f of factors?.all ?? []) {
    if (f.status === "unverified") await supabase.auth.mfa.unenroll({ factorId: f.id });
  }
  const { data, error } = await supabase.auth.mfa.enroll({
    factorType: "totp",
    issuer: "PadelHunt",
    friendlyName: `Authenticator app ${new Date().toISOString().slice(0, 10)}`,
  });
  if (error || !data) return { error: "Couldn't start the set-up. Please try again." };
  return { factorId: data.id, qr: data.totp.qr_code, secret: data.totp.secret };
}

/** Checks a 6-digit code, for set-up or for signing in, then carries on to where the person was going. */
export async function verifyTwoStep(_: FormState, form: FormData): Promise<FormState> {
  if (!(await getUserId())) return { error: "Please sign in again." };
  const factorId = String(form.get("factor") ?? "");
  const code = String(form.get("code") ?? "").replace(/\s/g, "");
  if (!/^[0-9]{6}$/.test(code)) return { error: "Enter the 6-digit code from your app." };
  const supabase = await createClient();
  const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId, code });
  if (error) {
    if (error.status === 429) return { error: "Too many tries. Wait a minute and use the newest code." };
    return {
      error: "That code didn't work. Use the newest code, and check your phone's clock is set automatically.",
    };
  }
  redirect(safeNext(String(form.get("next") ?? "/admin")));
}
