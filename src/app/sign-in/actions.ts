"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { publicEnv } from "@/lib/env";
import { safeNext } from "@/lib/auth";

export type SignInState = { status: "idle" | "sent" | "error"; message?: string };

const emailSchema = z.object({ email: z.email(), next: z.string().optional() });

function callbackUrl(next: string) {
  return `${publicEnv.NEXT_PUBLIC_SITE_URL}/auth/callback?next=${encodeURIComponent(safeNext(next))}`;
}

export async function sendEmailLink(_prev: SignInState, formData: FormData): Promise<SignInState> {
  const parsed = emailSchema.safeParse({
    email: formData.get("email"),
    next: formData.get("next") ?? undefined,
  });
  if (!parsed.success) return { status: "error", message: "Please enter a valid email address." };

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithOtp({
    email: parsed.data.email,
    options: { emailRedirectTo: callbackUrl(parsed.data.next ?? "/"), shouldCreateUser: true },
  });
  if (error) {
    const limited = error.status === 429 || /rate limit/i.test(error.message);
    return {
      status: "error",
      message: limited
        ? "Too many sign-in emails were sent just now. Please wait a while and try again."
        : "We couldn't send the link. Please try again shortly.",
    };
  }
  return { status: "sent", message: `Check ${parsed.data.email} for your sign-in link.` };
}

const providerSchema = z.enum(["google", "apple"]);

export async function signInWithProvider(formData: FormData) {
  const provider = providerSchema.parse(formData.get("provider"));
  const next = String(formData.get("next") ?? "/");
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider,
    options: { redirectTo: callbackUrl(next) },
  });
  if (error || !data.url) redirect("/sign-in?error=provider");
  redirect(data.url);
}
