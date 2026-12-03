import "server-only";
import { cookies } from "next/headers";
import type { createClient } from "@/lib/supabase/server";

type Client = Awaited<ReturnType<typeof createClient>>;

/** Set by /invite/[code] for someone who isn't signed in yet. */
export const INVITE_COOKIE = "ph_invite";

/** Makes the player friends with whoever invited them, if they arrived through an invite link. */
async function claimInvite(supabase: Client) {
  const jar = await cookies();
  const code = jar.get(INVITE_COOKIE)?.value;
  if (!code) return;
  jar.delete(INVITE_COOKIE);
  await supabase.rpc("accept_invite", { code });
}

/** Where a person goes right after signing in: the welcome questions first if they haven't seen them. */
export async function landingPath(
  supabase: Client,
  userId: string | undefined,
  next: string,
): Promise<string> {
  if (!userId) return next;
  await claimInvite(supabase);
  const { data: prefs } = await supabase
    .from("player_preferences")
    .select("user_id")
    .eq("user_id", userId)
    .maybeSingle();
  return prefs ? next : `/welcome?next=${encodeURIComponent(next)}`;
}
