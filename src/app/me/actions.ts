"use server";

import { refresh } from "next/cache";
import { getUserId } from "@/lib/auth";
import type { FormState } from "@/lib/forms";
import { checkCode, hashPhone, normaliseUkMobile, sendCode, twilioConfig } from "@/lib/phone";
import { createAdminClient } from "@/lib/supabase/admin";

export type PhoneState = FormState & { phone?: string };

export async function sendPhoneCode(_: PhoneState, form: FormData): Promise<PhoneState> {
  const userId = await getUserId();
  if (!userId) return { error: "Sign in first." };
  const cfg = twilioConfig();
  if (!cfg) return { error: "Phone checks aren't switched on yet." };
  const phone = normaliseUkMobile(String(form.get("phone") ?? ""));
  if (!phone) return { error: "Enter a UK mobile number, like 07700 900123." };
  const admin = createAdminClient();
  const { data: taken } = await admin
    .from("phone_verifications")
    .select("user_id")
    .eq("phone_hash", hashPhone(phone, cfg.hashSecret))
    .maybeSingle();
  if (taken && taken.user_id !== userId) return { error: "That number is already linked to another PadelHunt account." };
  const sent = await sendCode(cfg, phone);
  if (!sent.ok) {
    return { error: sent.httpStatus === 429 ? "Too many codes. Wait a few minutes." : "Couldn't send a text to that number." };
  }
  return { ok: true, phone, message: "Code sent. It lasts 10 minutes." };
}

export async function confirmPhoneCode(_: PhoneState, form: FormData): Promise<PhoneState> {
  const userId = await getUserId();
  if (!userId) return { error: "Sign in first." };
  const cfg = twilioConfig();
  if (!cfg) return { error: "Phone checks aren't switched on yet." };
  const phone = normaliseUkMobile(String(form.get("phone") ?? ""));
  const code = String(form.get("code") ?? "").replace(/\s/g, "");
  if (!phone) return { error: "Start again with your number." };
  if (!/^\d{4,10}$/.test(code)) return { phone, error: "Enter the code from the text." };
  if (!(await checkCode(cfg, phone, code))) return { phone, error: "That code didn't match. Check the text and try again." };
  const admin = createAdminClient();
  const { error } = await admin
    .from("phone_verifications")
    .upsert({ user_id: userId, phone_hash: hashPhone(phone, cfg.hashSecret), verified_at: new Date().toISOString() });
  if (error) {
    return error.code === "23505"
      ? { error: "That number is already linked to another PadelHunt account." }
      : { phone, error: "Couldn't save. Try again." };
  }
  refresh();
  return { ok: true, message: "Number checked. You can now unlock rewards." };
}
