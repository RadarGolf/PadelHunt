import "server-only";
import type { createClient } from "@/lib/supabase/server";

type Client = Awaited<ReturnType<typeof createClient>>;

/** Where a person goes right after signing in: the welcome questions first if they haven't seen them. */
export async function landingPath(
  supabase: Client,
  userId: string | undefined,
  next: string,
): Promise<string> {
  if (!userId) return next;
  const { data: prefs } = await supabase
    .from("player_preferences")
    .select("user_id")
    .eq("user_id", userId)
    .maybeSingle();
  return prefs ? next : `/welcome?next=${encodeURIComponent(next)}`;
}
