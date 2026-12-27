"use server";

import { refresh, updateTag } from "next/cache";
import { requireStaff } from "@/lib/auth";
import { reviewsTag } from "@/lib/data/reviews";
import { friendlyError, type FormState } from "@/lib/forms";
import { createClient } from "@/lib/supabase/server";

type Target = "review" | "reply" | "profile";

function readTarget(form: FormData) {
  const target = String(form.get("target")) as Target;
  if (!["review", "reply", "profile"].includes(target)) return null;
  const review = Number(form.get("review")) || undefined;
  const profile = String(form.get("profile") ?? "") || undefined;
  if (target !== "profile" && !review) return null;
  if (target === "profile" && !profile) return null;
  return { target, review, profile, slug: String(form.get("slug") ?? "") };
}

async function decide(form: FormData, decision: "approve" | "remove"): Promise<FormState> {
  await requireStaff(["moderator"]);
  const t = readTarget(form);
  if (!t) return { error: "Couldn't find that item." };
  const reason = String(form.get("reason") ?? "").trim();
  if (decision === "remove" && !reason) return { error: "Give the author a reason." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("moderate", {
    target: t.target,
    decision,
    review: t.review,
    profile: t.profile,
    reason: reason || undefined,
    hold_account: form.get("hold_account") === "on",
  });
  if (error) return { error: friendlyError(error, "Couldn't save that decision.") };
  if (/^[a-z0-9-]+$/.test(t.slug)) updateTag(reviewsTag(t.slug));
  refresh();
  return { ok: true, message: decision === "approve" ? "Approved." : "Removed." };
}

export async function approveItem(_: FormState, form: FormData) {
  return decide(form, "approve");
}

export async function removeItem(_: FormState, form: FormData) {
  return decide(form, "remove");
}

export async function releaseAccount(_: FormState, form: FormData): Promise<FormState> {
  await requireStaff(["moderator"]);
  const user = String(form.get("user") ?? "");
  if (!/^[0-9a-f-]{36}$/.test(user)) return { error: "Couldn't find that account." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("set_account_hold", { target_user: user, hold: false });
  if (error) return { error: friendlyError(error, "Couldn't release the account.") };
  refresh();
  return { ok: true, message: "Released." };
}

const CLUB_REPORT_STATUSES = ["checking", "sent_to_club", "fixed", "dismissed"] as const;

/** Moves a player's club report on: send it to the club, mark it fixed (we did it), or dismiss it. */
export async function handleClubReport(_: FormState, form: FormData): Promise<FormState> {
  await requireStaff(["moderator", "editor"]);
  const id = Number(form.get("id"));
  const status = String(form.get("status") ?? "");
  if (!Number.isInteger(id) || id <= 0) return { error: "Couldn't find that report." };
  if (!CLUB_REPORT_STATUSES.includes(status as (typeof CLUB_REPORT_STATUSES)[number])) return { error: "Pick what to do." };
  const message = String(form.get("message") ?? "").trim();
  if (message.length > 500) return { error: "Keep the message under 500 characters." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("handle_club_report", { report: id, new_status: status, message: message || undefined });
  if (error) return { error: friendlyError(error, "Couldn't save that.") };
  refresh();
  return {
    ok: true,
    message: status === "sent_to_club" ? "Sent to the club." : status === "fixed" ? "Marked fixed. The player has been told." : "Done.",
  };
}

/** Keeps a reported crew name, or takes it away and asks the captain for a new one. */
export async function decideCrewName(_: FormState, form: FormData): Promise<FormState> {
  await requireStaff(["moderator"]);
  const crew = Number(form.get("crew"));
  const decision = String(form.get("decision") ?? "");
  if (!Number.isInteger(crew) || crew <= 0) return { error: "Couldn't find that crew." };
  if (decision !== "keep" && decision !== "remove") return { error: "Pick what to do." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("moderate_crew_name", { crew, remove: decision === "remove" });
  if (error) return { error: friendlyError(error, "Couldn't save that decision.") };
  refresh();
  return { ok: true, message: decision === "remove" ? "Name removed. The captain has been asked for a new one." : "Kept." };
}
