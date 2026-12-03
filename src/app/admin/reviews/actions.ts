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
