"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { publicEnv } from "@/lib/env";
import { safeNext } from "@/lib/auth";
import { landingPath } from "@/lib/landing";
import { passwordProblem } from "@/lib/password";

// email is sent back so the form can keep it filled in after an error (React resets forms after an action).
export type SignInState = { status: "idle" | "sent" | "error"; message?: string; email?: string };

type AuthError = { status?: number; code?: string; message: string };

const emailSchema = z.object({ email: z.email(), next: z.string().optional() });

function callbackUrl(next: string) {
  return `${publicEnv.NEXT_PUBLIC_SITE_URL}/auth/callback?next=${encodeURIComponent(safeNext(next))}`;
}

function readEmail(formData: FormData) {
  return emailSchema.safeParse({
    email: String(formData.get("email") ?? "").trim(),
    next: formData.get("next") ?? undefined,
  });
}

const isRateLimited = (e: AuthError) => e.status === 429 || /rate limit/i.test(e.message);

const tooMany: SignInState = {
  status: "error",
  message: "Too many attempts just now. Please wait a few minutes and try again.",
};

export async function sendEmailLink(_prev: SignInState, formData: FormData): Promise<SignInState> {
  return { ...(await sendEmailLinkInner(formData)), email: String(formData.get("email") ?? "") };
}

async function sendEmailLinkInner(formData: FormData): Promise<SignInState> {
  const parsed = readEmail(formData);
  if (!parsed.success) return { status: "error", message: "Please enter a valid email address." };

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithOtp({
    email: parsed.data.email,
    options: { emailRedirectTo: callbackUrl(parsed.data.next ?? "/"), shouldCreateUser: true },
  });
  if (error) {
    return isRateLimited(error)
      ? tooMany
      : { status: "error", message: "We couldn't send the link. Please try again shortly." };
  }
  return { status: "sent", message: `Check ${parsed.data.email} for your sign-in link.` };
}

export async function signInWithPassword(_prev: SignInState, formData: FormData): Promise<SignInState> {
  return { ...(await passwordSignIn(formData)), email: String(formData.get("email") ?? "") };
}

async function passwordSignIn(formData: FormData): Promise<SignInState> {
  const parsed = readEmail(formData);
  const password = String(formData.get("password") ?? "");
  if (!parsed.success) return { status: "error", message: "Please enter a valid email address." };
  if (!password) return { status: "error", message: "Enter your password." };

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithPassword({ email: parsed.data.email, password });
  if (error) {
    if (isRateLimited(error)) return tooMany;
    if (error.code === "email_not_confirmed")
      return {
        status: "error",
        message:
          "Please confirm your email first, using the link we sent when you signed up. Can't find it? Choose “Email me a sign-in link” below.",
      };
    return {
      status: "error",
      message:
        "That email and password don't match. If you've only ever signed in with an email link, choose “Forgot password?” to set one.",
    };
  }
  redirect(await landingPath(supabase, data.user?.id, safeNext(parsed.data.next)));
}

export async function signUpWithPassword(_prev: SignInState, formData: FormData): Promise<SignInState> {
  return { ...(await passwordSignUp(formData)), email: String(formData.get("email") ?? "") };
}

async function passwordSignUp(formData: FormData): Promise<SignInState> {
  const parsed = readEmail(formData);
  const password = formData.get("password");
  if (!parsed.success) return { status: "error", message: "Please enter a valid email address." };
  const problem = passwordProblem(password);
  if (problem) return { status: "error", message: problem };

  const next = safeNext(parsed.data.next);
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email: parsed.data.email,
    password: password as string,
    options: { emailRedirectTo: callbackUrl(next) },
  });
  if (error) {
    if (isRateLimited(error)) return tooMany;
    if (error.code === "weak_password")
      return { status: "error", message: "That password is too easy to guess. Try a longer one." };
    if (error.code === "user_already_exists" || error.code === "email_exists")
      return {
        status: "error",
        message: "There's already an account with that email. Sign in instead, or choose “Forgot password?”.",
      };
    return { status: "error", message: "We couldn't create your account. Please try again shortly." };
  }
  // Email confirmation switched off: the account is ready straight away.
  if (data.session) redirect(await landingPath(supabase, data.user?.id, next));
  // Supabase gives the same answer whether or not the email already has an account,
  // so nobody can use this form to find out who has signed up.
  return {
    status: "sent",
    message: `Nearly there. Open the link we've sent to ${parsed.data.email} to confirm your email. If you already have an account, sign in instead.`,
  };
}

export async function sendPasswordReset(_prev: SignInState, formData: FormData): Promise<SignInState> {
  return { ...(await sendPasswordResetInner(formData)), email: String(formData.get("email") ?? "") };
}

async function sendPasswordResetInner(formData: FormData): Promise<SignInState> {
  const parsed = readEmail(formData);
  if (!parsed.success) return { status: "error", message: "Please enter a valid email address." };

  const supabase = await createClient();
  const { error } = await supabase.auth.resetPasswordForEmail(parsed.data.email, {
    redirectTo: callbackUrl("/account/password"),
  });
  if (error) {
    return isRateLimited(error)
      ? tooMany
      : { status: "error", message: "We couldn't send the email. Please try again shortly." };
  }
  return {
    status: "sent",
    message: `If there's an account for ${parsed.data.email}, we've sent it a link to set a new password.`,
  };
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
