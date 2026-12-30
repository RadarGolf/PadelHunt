"use server";

import { refresh as refreshPage, updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { publicEnv } from "@/lib/env";
import { createBillingPortal, setRenewal, stripeConfigured } from "@/lib/stripe";
import { recordSubscription } from "@/lib/club-plan";
import { CLUBS_TAG } from "@/lib/data/clubs";
import { parseDetails, parseHours } from "@/lib/club-forms";
import { friendlyError, type FormState } from "@/lib/forms";
import { requireStaff } from "@/lib/auth";
import { requireClubAccess } from "@/lib/manage";
import { reviewsTag } from "@/lib/data/reviews";
import { isMediaPath, MEDIA_BUCKET } from "@/lib/club-media";

function slugOf(form: FormData) {
  return String(form.get("slug") ?? "");
}

function refresh(slug: string) {
  updateTag(CLUBS_TAG);
  updateTag(`club:${slug}`);
}

export async function saveDetails(_: FormState, form: FormData): Promise<FormState> {
  const { supabase, club } = await requireClubAccess(slugOf(form));
  const parsed = parseDetails(form);
  if (!parsed.success)
    return { error: parsed.error.issues[0]?.message ?? "Check the details and try again." };
  const { error } = await supabase.from("clubs").update(parsed.data).eq("id", club.id);
  if (error) return { error: friendlyError(error, "Couldn't save. Try again.") };
  refresh(club.slug);
  return { ok: true, message: "Saved." };
}

export async function saveFacilities(_: FormState, form: FormData): Promise<FormState> {
  const { supabase, club } = await requireClubAccess(slugOf(form));
  const ids = form
    .getAll("facility")
    .map(Number)
    .filter((n) => Number.isInteger(n) && n > 0);
  const del = await supabase.from("club_facilities").delete().eq("club_id", club.id);
  if (del.error) return { error: friendlyError(del.error, "Couldn't save. Try again.") };
  if (ids.length) {
    const ins = await supabase
      .from("club_facilities")
      .insert(ids.map((facility_id) => ({ club_id: club.id, facility_id })));
    if (ins.error) return { error: friendlyError(ins.error, "Couldn't save. Try again.") };
  }
  refresh(club.slug);
  return { ok: true, message: "Saved." };
}

export async function saveHours(_: FormState, form: FormData): Promise<FormState> {
  const { supabase, club } = await requireClubAccess(slugOf(form));
  const { rows, error: invalid } = parseHours(form);
  if (invalid) return { error: invalid };
  const del = await supabase.from("club_hours").delete().eq("club_id", club.id);
  if (del.error) return { error: friendlyError(del.error, "Couldn't save. Try again.") };
  if (rows.length) {
    const ins = await supabase.from("club_hours").insert(rows.map((r) => ({ ...r, club_id: club.id })));
    if (ins.error) return { error: friendlyError(ins.error, "Couldn't save. Try again.") };
  }
  refresh(club.slug);
  return { ok: true, message: "Saved." };
}

export async function savePerk(_: FormState, form: FormData): Promise<FormState> {
  const { supabase, club } = await requireClubAccess(slugOf(form));
  const title = String(form.get("title") ?? "").trim();
  const details = String(form.get("details") ?? "").trim() || null;
  const firstScanOnly = form.get("first_scan_only") === "on";
  // One perk per club for now: switch the old one off, then add the new one.
  const off = await supabase
    .from("club_perks")
    .update({ active: false })
    .eq("club_id", club.id)
    .eq("active", true);
  if (off.error) return { error: friendlyError(off.error, "Couldn't save. Try again.") };
  if (title) {
    if (title.length < 3 || title.length > 80) return { error: "Keep the perk between 3 and 80 characters." };
    if (details && details.length > 500) return { error: "Keep the details under 500 characters." };
    const ins = await supabase
      .from("club_perks")
      .insert({ club_id: club.id, title, details, first_scan_only: firstScanOnly });
    if (ins.error) return { error: friendlyError(ins.error, "Couldn't save. Try again.") };
  }
  refresh(club.slug);
  return { ok: true, message: title ? "Perk saved." : "Perk removed." };
}

export async function rotateCode(_: FormState, form: FormData): Promise<FormState> {
  const { supabase, club } = await requireClubAccess(slugOf(form));
  if (form.get("confirm") !== "on")
    return { error: "Tick the box to confirm. Your printed stands will stop working." };
  const { error } = await supabase.rpc("rotate_scan_code", { target_club: club.id });
  if (error) return { error: friendlyError(error, "Couldn't change the code.") };
  refreshPage();
  return { ok: true, message: "New code made. Download and print the new stand." };
}

export async function decideDeskRequest(form: FormData) {
  const { supabase } = await requireClubAccess(slugOf(form));
  const id = Number(form.get("id"));
  if (!Number.isInteger(id)) return;
  const { error } = await supabase.rpc("decide_scan_request", {
    request: id,
    confirm: form.get("decision") === "confirm",
  });
  if (error) throw new Error(error.message);
  refreshPage();
}

/** One public reply per review. Sending it empty removes the reply. */
export async function replyToReview(_: FormState, form: FormData): Promise<FormState> {
  const { supabase, club } = await requireClubAccess(slugOf(form));
  const review = Number(form.get("review"));
  if (!Number.isInteger(review) || review <= 0) return { error: "Couldn't find that review." };
  const body = String(form.get("body") ?? "").trim();
  if (body.length > 1000) return { error: "Keep replies under 1,000 characters." };
  const { data, error } = body
    ? await supabase.rpc("reply_to_review", { review, body })
    : await supabase.rpc("delete_review_reply", { review }).then((r) => ({ ...r, data: null }));
  if (error) return { error: friendlyError(error, "Couldn't save your reply. Try again.") };
  updateTag(reviewsTag(club.slug));
  refreshPage();
  if (!body) return { ok: true, message: "Reply removed." };
  return (data as { status: string } | null)?.status === "held"
    ? { ok: true, message: "Saved. A moderator will check it before it shows." }
    : { ok: true, message: "Reply posted." };
}

const NATIONS = ["england", "scotland", "wales", "northern-ireland"] as const;
const triState = (v: FormDataEntryValue | null) => (v === "yes" ? true : v === "no" ? false : null);

/** PadelHunt staff only: the club facts some quests need (nation, coast, M25, island). */
export async function saveQuestFacts(_: FormState, form: FormData): Promise<FormState> {
  await requireStaff(["editor"]);
  const { supabase, club } = await requireClubAccess(slugOf(form));
  const nation = String(form.get("nation") ?? "");
  const side = String(form.get("coast_side") ?? "");
  const milesText = String(form.get("coast_miles") ?? "").trim();
  const miles = milesText === "" ? null : Number(milesText);
  if (miles !== null && (!Number.isFinite(miles) || miles < 0 || miles > 9999))
    return { error: "Miles to the coast should be a number, like 2.5." };
  const { error } = await supabase
    .from("clubs")
    .update({
      nation: (NATIONS as readonly string[]).includes(nation) ? (nation as (typeof NATIONS)[number]) : null,
      coast_side: side === "west" || side === "east" ? side : null,
      coast_miles: miles === null ? null : Math.round(miles * 10) / 10,
      inside_m25: triState(form.get("inside_m25")),
      island: triState(form.get("island")),
    })
    .eq("id", club.id);
  if (error) return { error: friendlyError(error, "Couldn't save. Try again.") };
  refresh(club.slug);
  refreshPage();
  return { ok: true, message: "Saved. Quest progress updates on each player's next scan." };
}

/** Stripe's own billing page: invoices and card details, and cancelling for clubs with no contract. */
export async function openBilling(form: FormData) {
  const slug = String(form.get("slug") ?? "");
  const { supabase, club } = await requireClubAccess(slug);
  const { data: sub } = await supabase
    .from("club_subscriptions")
    .select("stripe_customer_id, founding")
    .eq("club_id", club.id)
    .maybeSingle();
  if (!stripeConfigured() || !sub?.stripe_customer_id) return;
  const url = await createBillingPortal(sub.stripe_customer_id, `${publicEnv.NEXT_PUBLIC_SITE_URL}/manage/${club.slug}`, sub.founding);
  redirect(url);
}

/** Clubs on a 12-month contract: stop it renewing at the end of the year, or let it renew again. */
export async function setPlanRenewal(_: FormState, form: FormData): Promise<FormState> {
  const { supabase, club } = await requireClubAccess(slugOf(form));
  const { data: sub } = await supabase
    .from("club_subscriptions")
    .select("stripe_subscription_id, founding, status")
    .eq("club_id", club.id)
    .maybeSingle();
  if (!stripeConfigured() || !sub?.stripe_subscription_id || !sub.founding || !["active", "past_due"].includes(sub.status))
    return { error: "We can't change this plan here. Email hello@padelhunt.co.uk." };
  try {
    await recordSubscription(await setRenewal(sub.stripe_subscription_id, form.get("renew") === "1"));
  } catch (e) {
    console.error("Changing the renewal failed", e);
    return { error: "That didn't save. Please try again in a minute." };
  }
  refreshPage();
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Photos, video and logo. The browser uploads straight to storage (into the club's own folder, which
// the storage rules check); these list, reorder and remove files. add_club_media() checks the stored
// file's real type and size and the plan allowance; anything it refuses is deleted again.
// ---------------------------------------------------------------------------

export type MediaResult = { ok?: true; error?: string };

function mediaError(e: { message?: string; code?: string } | null, fallback: string) {
  if (e?.code === "22023") return e.message ?? fallback;
  return friendlyError(e, fallback);
}

export async function addMedia(
  slug: string,
  path: string,
  size: { width?: number; height?: number; seconds?: number },
): Promise<MediaResult> {
  const { supabase, club } = await requireClubAccess(slug);
  if (!isMediaPath(club.id, path)) return { error: "That upload isn't in your club's folder." };
  const n = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && v > 0 ? v : undefined);
  const { data, error } = await supabase.rpc("add_club_media", {
    target_club: club.id,
    object_path: path,
    media_width: n(size.width) && Math.round(size.width!),
    media_height: n(size.height) && Math.round(size.height!),
    media_seconds: n(size.seconds) && Math.round(size.seconds! * 10) / 10,
  });
  const bucket = supabase.storage.from(MEDIA_BUCKET);
  if (error) {
    await bucket.remove([path]);
    return { error: mediaError(error, "Couldn't add that file. Try again.") };
  }
  const replaced = (data as { replaced_path?: string | null } | null)?.replaced_path;
  if (replaced) await bucket.remove([replaced]);
  refresh(club.slug);
  refreshPage();
  return { ok: true };
}

export async function removeMedia(slug: string, id: number): Promise<MediaResult> {
  const { supabase, club } = await requireClubAccess(slug);
  const { data: path, error } = await supabase.rpc("remove_club_media", { media_id: id });
  if (error) return { error: mediaError(error, "Couldn't remove that. Try again.") };
  if (path) await supabase.storage.from(MEDIA_BUCKET).remove([path]);
  refresh(club.slug);
  refreshPage();
  return { ok: true };
}

export async function moveMedia(slug: string, id: number, step: -1 | 1): Promise<MediaResult> {
  const { supabase, club } = await requireClubAccess(slug);
  const { error } = await supabase.rpc("move_club_media", { media_id: id, step: step < 0 ? -1 : 1 });
  if (error) return { error: mediaError(error, "Couldn't move that. Try again.") };
  refresh(club.slug);
  refreshPage();
  return { ok: true };
}

/** Spends one of a Gold club's Double XP tokens on a week starting on the chosen day. */
export async function startDoubleXp(_: FormState, form: FormData): Promise<FormState> {
  const { supabase, club } = await requireClubAccess(slugOf(form));
  const day = String(form.get("start_day") ?? "").trim();
  const { error } = await supabase.rpc("start_double_xp", {
    club_slug: club.slug,
    start_day: /^\d{4}-\d{2}-\d{2}$/.test(day) ? day : undefined,
  });
  if (error) return { error: friendlyError(error, "Couldn't book the week. Try again.") };
  refresh(club.slug);
  refreshPage();
  return { ok: true, message: "Booked. Players see 2x XP on your club while it runs." };
}

/** Cancels a Double XP week that hasn't started, giving the token back. */
export async function cancelDoubleXp(form: FormData) {
  const { supabase, club } = await requireClubAccess(slugOf(form));
  const id = Number(form.get("id"));
  if (!Number.isInteger(id)) return;
  const { error } = await supabase.rpc("cancel_double_xp", { boost: id });
  if (error) throw new Error(error.message);
  refresh(club.slug);
  refreshPage();
}

const PRIZE_KINDS = ["wallet_credit", "free_hour", "drink_merch", "custom"] as const;

/** The monthly Club Crown prize (Gold). Optional: the club gives it to the winner at the desk. */
export async function saveCrownPrize(_: FormState, form: FormData): Promise<FormState> {
  const { supabase, club } = await requireClubAccess(slugOf(form));
  const offer = form.get("offer") === "on";
  const kind = String(form.get("kind") ?? "custom");
  const title = String(form.get("title") ?? "").trim();
  const details = String(form.get("details") ?? "").trim();
  if (!PRIZE_KINDS.includes(kind as (typeof PRIZE_KINDS)[number])) return { error: "Pick a kind of prize." };
  if (offer && (title.length < 3 || title.length > 80)) return { error: "Say what the prize is in 3 to 80 characters." };
  if (details.length > 300) return { error: "Keep the details under 300 characters." };
  const { data, error } = await supabase.rpc("set_crown_prize", {
    club_slug: club.slug,
    offer,
    prize_kind: kind,
    prize_title: title || undefined,
    prize_details: details || undefined,
  });
  if (error) return { error: friendlyError(error, "Couldn't save. Try again.") };
  refresh(club.slug);
  refreshPage();
  const starts = (data as { starts?: string } | null)?.starts;
  const nextMonth = starts && starts.slice(0, 7) !== new Date().toISOString().slice(0, 7);
  return {
    ok: true,
    message: nextMonth
      ? "Saved. This month's race keeps the prize players were promised, so the change starts next month."
      : offer
        ? "Saved. Players see the prize on your Crown now."
        : "Prize switched off.",
  };
}

/** Marks a Crown winner's prize as given at the desk (or undoes it). */
export async function markCrownPrize(form: FormData) {
  const { supabase } = await requireClubAccess(slugOf(form));
  const id = Number(form.get("id"));
  if (!Number.isInteger(id)) return;
  const { error } = await supabase.rpc("mark_crown_prize_given", { winner: id, given: form.get("given") !== "false" });
  if (error) throw new Error(error.message);
  refreshPage();
}

/** The club says it has fixed something a player reported. The player is told; the club never learns who it was. */
export async function fixedReport(form: FormData) {
  const { supabase } = await requireClubAccess(slugOf(form));
  const id = Number(form.get("id"));
  if (!Number.isInteger(id)) return;
  const { error } = await supabase.rpc("club_fixed_report", { report: id });
  if (error) throw new Error(error.message);
  refreshPage();
}
