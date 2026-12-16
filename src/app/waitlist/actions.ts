"use server";

import type { FormState } from "@/lib/forms";
import { createClient } from "@/lib/supabase/server";

const id = (v: FormDataEntryValue | null) => {
  const n = Number(v);
  return Number.isSafeInteger(n) && n > 0 ? n : null;
};

/** Adds an email to the launch waitlist. Nothing is sent yet: the launch email goes out once email is set up. */
export async function joinWaitlist(_: FormState, form: FormData): Promise<FormState> {
  const done = { ok: true, message: "You're on the list. We'll email you the day PadelHunt launches." };
  // Bots fill in every field, people never see this one.
  if (String(form.get("website") ?? "")) return done;
  const email = String(form.get("email") ?? "").trim().slice(0, 254);
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return { error: "Enter your email address." };
  if (form.get("consent") !== "on") return { error: "Tick the box so we can email you at launch." };
  const clubs = ["club_1", "club_2", "club_3"].map((k) => id(form.get(k))).filter((n): n is number => n !== null);
  const supabase = await createClient();
  const { error } = await supabase.rpc("join_waitlist", {
    email,
    home_area: id(form.get("home_area_id")) ?? undefined,
    clubs,
    consent: true,
    via: "web",
  });
  if (error) return { error: error.code === "22023" ? error.message : "That didn't work. Try again in a minute." };
  return done;
}
