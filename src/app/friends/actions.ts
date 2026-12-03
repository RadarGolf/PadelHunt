"use server";

import { refresh } from "next/cache";
import { getUserId } from "@/lib/auth";
import { friendlyError, type FormState } from "@/lib/forms";
import { createClient } from "@/lib/supabase/server";

const SENT: Record<string, string> = {
  sent: "Request sent. You'll be friends once they accept.",
  accepted: "They'd already asked you, so you're now friends.",
  already_friends: "You're already friends.",
  already_sent: "You've already asked them. Waiting for them to accept.",
  not_found: "No player has that username.",
  self: "That's you!",
  too_many: "One of you has reached the friend limit.",
  held: "Your account is on hold, so you can't add friends right now.",
};

export async function addFriend(_: FormState, form: FormData): Promise<FormState> {
  if (!(await getUserId())) return { error: "Sign in first." };
  const handle = String(form.get("handle") ?? "")
    .trim()
    .replace(/^@/, "");
  if (!/^[A-Za-z0-9_]{3,24}$/.test(handle)) return { error: "Enter their username, like padel_hunter." };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("send_friend_request", { target_handle: handle });
  if (error) return { error: friendlyError(error, "Couldn't send that. Try again.") };
  refresh();
  const message = SENT[data ?? ""] ?? "Done.";
  return ["sent", "accepted", "already_friends", "already_sent"].includes(data ?? "")
    ? { ok: true, message }
    : { error: message };
}

function otherId(form: FormData): string | null {
  const id = String(form.get("user_id") ?? "");
  return /^[0-9a-f-]{36}$/i.test(id) ? id : null;
}

export async function respondToFriend(form: FormData) {
  const other = otherId(form);
  if (!other || !(await getUserId())) return;
  const supabase = await createClient();
  const { error } = await supabase.rpc("respond_friend_request", {
    other,
    accept: form.get("accept") === "1",
  });
  if (error) throw new Error(error.message);
  refresh();
}

export async function removeFriend(form: FormData) {
  const other = otherId(form);
  if (!other || !(await getUserId())) return;
  const supabase = await createClient();
  const { error } = await supabase.rpc("remove_friend", { other });
  if (error) throw new Error(error.message);
  refresh();
}
