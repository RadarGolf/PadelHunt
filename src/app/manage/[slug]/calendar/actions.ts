"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { courtProblem, eventPayload, eventProblem, pence, tokenProblem, ukIso, type EventForm } from "@/lib/club-events";
import { requireClubAccess } from "@/lib/manage";

/** What a page shows when something didn't go through. "limit" opens the Basic and Gold panel. */
export type Said = { error?: string; limit?: boolean; done?: string };
const FAILED = "Couldn’t do that. Try again.";
const isId = (v: string) => /^[0-9a-f-]{36}$/i.test(v);

/** Adds or changes an event. With `token`, a Gold club's new event also becomes Double XP. */
export async function saveEvent(slug: string, form: EventForm, live: boolean, event: string | null, token: boolean): Promise<Said> {
  const { supabase, club } = await requireClubAccess(slug);
  if (event && !isId(event)) return { error: FAILED };
  const p = eventPayload(form, live);
  if ("error" in p) return { error: p.error };
  const { data, error } = await supabase.rpc("save_event", { club_slug: club.slug, form: p.form, ...(event ? { event } : {}) });
  if (error) return { error: error.code === "42501" ? "Only the club’s team can change its events." : FAILED };
  const r = data as { result: string; id?: string };
  if (r.result === "limit") return { limit: true };
  const problem = eventProblem(r.result);
  if (problem || !r.id) return { error: problem ?? FAILED };
  if (token && live) {
    const used = await supabase.rpc("use_token_on_event", { event: r.id });
    const wrong = used.error ? tokenProblem("failed") : tokenProblem(used.data);
    if (wrong) redirect(`/manage/${club.slug}/calendar/${r.id}?token=no`);
  }
  redirect(live && !event ? `/manage/${club.slug}/calendar` : `/manage/${club.slug}/calendar/${r.id}`);
}

export async function useToken(slug: string, event: string): Promise<Said> {
  const { supabase } = await requireClubAccess(slug);
  const { data, error } = await supabase.rpc("use_token_on_event", { event });
  const problem = error ? FAILED : tokenProblem(data);
  if (problem) return { error: problem };
  refresh();
  return { done: "Double XP is on." };
}

export async function deleteDraft(slug: string, event: string): Promise<Said> {
  const { supabase, club } = await requireClubAccess(slug);
  const { error } = await supabase.rpc("delete_draft_event", { event });
  if (error) return { error: FAILED };
  redirect(`/manage/${club.slug}/calendar`);
}

export async function callOff(slug: string, event: string, message: string): Promise<Said> {
  const { supabase } = await requireClubAccess(slug);
  const { data, error } = await supabase.rpc("call_off_event", { event, message });
  if (error) return { error: FAILED };
  const r = data as { result: string; told?: number };
  if (r.result === "message") return { error: "Keep the message under 200 letters, and family friendly." };
  if (r.result !== "off") return { error: "This event has finished or been called off already." };
  refresh();
  return { done: r.told ? `Called off. We’ve told ${r.told === 1 ? "the one person going" : `all ${r.told} of them`}.` : "Called off." };
}

export async function messageAll(slug: string, event: string, message: string): Promise<Said> {
  const { supabase } = await requireClubAccess(slug);
  const { data, error } = await supabase.rpc("message_event", { event, message });
  if (error) return { error: FAILED };
  const r = data as { result: string; told?: number };
  if (r.result === "message") return { error: "Write between 3 and 200 letters, and keep it family friendly." };
  if (r.result === "too_many") return { error: "That’s three messages today, which is the most we send." };
  if (r.result !== "sent") return { error: "This event has finished or been called off." };
  return { done: `Sent to ${r.told}.` };
}

export async function removePerson(slug: string, event: string, person: number): Promise<Said> {
  const { supabase } = await requireClubAccess(slug);
  const { data, error } = await supabase.rpc("remove_from_event", { event, person });
  if (error) return { error: FAILED };
  refresh();
  return data ? {} : { error: "They’re already off the list." };
}

export async function postCourt(slug: string, court: { day: string; time: string; minutes: number; price: string; link: string }): Promise<Said> {
  const { supabase, club } = await requireClubAccess(slug);
  const starts = ukIso(court.day, court.time);
  if (!starts) return { error: "Pick a start time." };
  const price = pence(court.price);
  if (price === "bad") return { error: courtProblem("price")! };
  const { data, error } = await supabase.rpc("post_free_court", { club_slug: club.slug, starts, length_minutes: court.minutes, price_pence: price as number, link: court.link });
  if (error) return { error: error.code === "42501" ? "Only the club’s team can post a court." : FAILED };
  const problem = courtProblem((data as { result: string }).result);
  if (problem) return { error: problem };
  redirect(`/manage/${club.slug}/calendar`);
}

/** How many players would hear about a court at this time. */
export async function courtReach(slug: string, day: string, time: string): Promise<number | null> {
  const { supabase, club } = await requireClubAccess(slug);
  const starts = ukIso(day, time);
  if (!starts || new Date(starts) < new Date()) return null;
  const { data, error } = await supabase.rpc("court_reach", { club_slug: club.slug, starts });
  return error ? null : data;
}

export async function courtGone(slug: string, post: number): Promise<void> {
  const { supabase } = await requireClubAccess(slug);
  await supabase.rpc("court_gone", { post });
  refresh();
}
