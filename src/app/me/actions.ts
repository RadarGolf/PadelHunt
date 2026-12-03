"use server";

import { refresh, updateTag } from "next/cache";
import { getUserId } from "@/lib/auth";
import { readHomeClub } from "@/app/welcome/actions";
import { friendlyError, type FormState } from "@/lib/forms";
import { checkCode, hashPhone, normaliseUkMobile, sendCode, twilioConfig } from "@/lib/phone";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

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
  if (taken && taken.user_id !== userId)
    return { error: "That number is already linked to another PadelHunt account." };
  const sent = await sendCode(cfg, phone);
  if (!sent.ok) {
    return {
      error:
        sent.httpStatus === 429
          ? "Too many codes. Wait a few minutes."
          : "Couldn't send a text to that number.",
    };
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
  if (!(await checkCode(cfg, phone, code)))
    return { phone, error: "That code didn't match. Check the text and try again." };
  const admin = createAdminClient();
  const { error } = await admin.from("phone_verifications").upsert({
    user_id: userId,
    phone_hash: hashPhone(phone, cfg.hashSecret),
    verified_at: new Date().toISOString(),
  });
  if (error) {
    return error.code === "23505"
      ? { error: "That number is already linked to another PadelHunt account." }
      : { phone, error: "Couldn't save. Try again." };
  }
  // Hand out any quest rewards that were waiting for this check.
  const supabase = await createClient();
  const { data: given } = await supabase.rpc("claim_pending_rewards");
  refresh();
  return {
    ok: true,
    message: given
      ? `Number checked. ${given} reward${given === 1 ? "" : "s"} unlocked!`
      : "Number checked. You can now unlock rewards.",
  };
}

/** Tries again for rewards that were held back (e.g. the shop's codes had run out). */
export async function retryRewards(): Promise<FormState> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("claim_pending_rewards");
  if (error) return { error: "Couldn't check your rewards. Try again." };
  refresh();
  return data
    ? { ok: true, message: `${data} reward${data === 1 ? "" : "s"} unlocked!` }
    : { error: "Nothing new yet. We'll top the codes up soon." };
}

export async function saveProfile(_: FormState, form: FormData): Promise<FormState> {
  const userId = await getUserId();
  if (!userId) return { error: "Sign in first." };
  const handle = String(form.get("handle") ?? "")
    .trim()
    .replace(/^@/, "");
  const displayName = String(form.get("display_name") ?? "").trim();
  if (!/^[a-zA-Z0-9_]{3,24}$/.test(handle))
    return { error: "Usernames are 3 to 24 letters, numbers or underscores." };
  if (displayName.length > 60) return { error: "Keep your name under 60 characters." };
  const supabase = await createClient();
  const homeClub = await readHomeClub(form);
  const { error } = await supabase
    .from("profiles")
    .update({
      handle,
      display_name: displayName || null,
      is_public: form.get("is_public") === "on",
      ...(homeClub !== undefined ? { home_club_id: homeClub } : {}),
    })
    .eq("id", userId);
  if (error)
    return {
      error:
        error.code === "23505"
          ? "That username is taken."
          : friendlyError(error, "Couldn't save. Try again."),
    };
  refresh();
  return { ok: true, message: "Saved." };
}

/** Spend coins on a discount code. */
export async function buyReward(_: FormState, form: FormData): Promise<FormState> {
  const reward = Number(form.get("reward"));
  if (!Number.isInteger(reward) || reward <= 0) return { error: "Couldn't find that reward." };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("buy_reward", { target_reward: reward });
  if (error) return { error: "Couldn't unlock it. Try again." };
  const res = data as { result: string; price?: number; coins?: number };
  refresh();
  switch (res.result) {
    case "granted":
      return { ok: true, message: "Unlocked! Your code is in Your rewards." };
    case "already_given":
      return { ok: true, message: "You've already unlocked this one." };
    case "needs_phone":
      return { error: "Check your phone number first (below), then unlock it." };
    case "not_enough_coins":
      return { error: `You need ${res.price} coins. Level up to earn more.` };
    case "out_of_codes":
      return { error: "This shop has run out of codes. We'll top them up soon. Your coins are safe." };
    default:
      return { error: "This reward isn't available any more." };
  }
}

/** Save the badges a player shows on their profile, in order (up to 6). */
export async function saveShowcase(_: FormState, form: FormData): Promise<FormState> {
  const ids = form
    .getAll("badge")
    .map(Number)
    .filter((n) => Number.isInteger(n) && n > 0)
    .slice(0, 6);
  const supabase = await createClient();
  const { error } = await supabase.rpc("set_showcase", { badge_ids: ids });
  if (error) return { error: friendlyError(error, "Couldn't save your showcase. Try again.") };
  // The public profile is cached by handle, so show the new picks there straight away.
  const userId = await getUserId();
  const { data: me } = userId
    ? await supabase.from("profiles").select("handle").eq("id", userId).maybeSingle()
    : { data: null };
  if (me?.handle) updateTag(`profile:${me.handle.toLowerCase()}`);
  refresh();
  return { ok: true, message: "Showcase saved." };
}
