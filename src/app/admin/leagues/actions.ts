"use server";

import { refresh } from "next/cache";
import { requireStaff } from "@/lib/auth";
import { friendlyError, type FormState } from "@/lib/forms";
import { createClient } from "@/lib/supabase/server";

/** Shows or hides City Leagues for every player. */
export async function setLeagues(_: FormState, form: FormData): Promise<FormState> {
  const { userId } = await requireStaff(["admin"]);
  const on = form.get("on") === "true";
  const { error } = await (await createClient()).from("settings").update({ value: on, updated_by: userId }).eq("key", "league.on");
  if (error) return { error: friendlyError(error, "Couldn't change that.") };
  refresh();
  return { ok: true };
}

/** Opens or closes one city. Opening it starts a League that Crews can enter. */
export async function setCity(_: FormState, form: FormData): Promise<FormState> {
  await requireStaff(["admin"]);
  const city = Number(form.get("city"));
  if (!Number.isInteger(city)) return { error: "Pick a city." };
  const { error } = await (await createClient()).rpc("set_league_city", { city, turn_on: form.get("on") === "true" });
  if (error) return { error: friendlyError(error, "Couldn't change that city.") };
  refresh();
  return { ok: true };
}

/** A League only staff can see and enter, to try it out. */
export async function openTest(_: FormState, form: FormData): Promise<FormState> {
  await requireStaff(["admin"]);
  const city = Number(form.get("city"));
  if (!Number.isInteger(city)) return { error: "Pick a city." };
  const { data, error } = await (await createClient()).rpc("open_test_league", { city });
  if (error) return { error: friendlyError(error, "Couldn't open a test League.") };
  refresh();
  return { ok: true, message: data === "already" ? "There's already a test League there." : "Test League open." };
}
