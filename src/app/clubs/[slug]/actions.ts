"use server";

import { refresh, updateTag } from "next/cache";
import { getUserId } from "@/lib/auth";
import { reviewsTag } from "@/lib/data/reviews";
import { friendlyError, type FormState } from "@/lib/forms";
import { HOLD_REASON_TEXT, parseReviewForm, REPORT_REASONS, type ReportReason } from "@/lib/reviews";
import { createClient } from "@/lib/supabase/server";

const slugOk = (s: unknown): s is string => typeof s === "string" && /^[a-z0-9-]{1,120}$/.test(s);

export async function saveReview(_: FormState, form: FormData): Promise<FormState> {
  const slug = form.get("slug");
  if (!slugOk(slug)) return { error: "Club not found." };
  if (!(await getUserId())) return { error: "Sign in to rate clubs." };
  const parsed = parseReviewForm(form);
  if (!parsed.ok) return { error: parsed.error };
  const d = parsed.data;
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("submit_review", {
    club_slug: slug,
    overall: d.overall,
    courts: d.courts ?? undefined,
    facilities: d.facilities ?? undefined,
    atmosphere: d.atmosphere ?? undefined,
    value_score: d.value ?? undefined,
    body: d.body ?? undefined,
    played_month: d.playedMonth ?? undefined,
  });
  if (error) return { error: friendlyError(error, "Couldn't save your review. Try again.") };
  updateTag(reviewsTag(slug));
  refresh();
  const result = data as { status: string; hold_reason: string | null };
  if (result.status === "held") {
    const why = result.hold_reason ? HOLD_REASON_TEXT[result.hold_reason] : null;
    return {
      ok: true,
      message: `Saved. A moderator will check it before it goes live${why ? `, because ${why}` : ""}.`,
    };
  }
  if (result.status === "removed")
    return { error: "This review was taken down by a moderator, so it can't be changed." };
  return { ok: true, message: "Thanks! Your review is live." };
}

export async function deleteReview(_: FormState, form: FormData): Promise<FormState> {
  const slug = form.get("slug");
  const userId = await getUserId();
  if (!slugOk(slug) || !userId) return { error: "Sign in first." };
  const supabase = await createClient();
  const { data: club } = await supabase.from("clubs").select("id").eq("slug", slug).maybeSingle();
  if (!club) return { error: "Club not found." };
  const { error } = await supabase.from("reviews").delete().eq("club_id", club.id).eq("user_id", userId);
  if (error) return { error: "Couldn't delete it. Try again." };
  updateTag(reviewsTag(slug));
  refresh();
  return { ok: true, message: "Your review was deleted." };
}

/** Report a review or the club's reply to it. */
export async function reportReview(_: FormState, form: FormData): Promise<FormState> {
  const slug = form.get("slug");
  const reviewId = Number(form.get("review"));
  const target = form.get("target") === "reply" ? "reply" : "review";
  const reason = String(form.get("reason") ?? "") as ReportReason;
  if (!slugOk(slug) || !Number.isInteger(reviewId) || reviewId <= 0)
    return { error: "Couldn't find that review." };
  if (!REPORT_REASONS.some((r) => r.value === reason)) return { error: "Pick a reason." };
  if (!(await getUserId())) return { error: "Sign in to report." };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("report_content", {
    target,
    reason,
    review: reviewId,
    note: String(form.get("note") ?? "").slice(0, 500) || undefined,
  });
  if (error) return { error: friendlyError(error, "Couldn't send your report. Try again.") };
  if (data === "held") updateTag(reviewsTag(slug));
  return {
    ok: true,
    message:
      data === "already_reported"
        ? "You've already reported this. Thanks."
        : "Thanks. A moderator will take a look.",
  };
}
