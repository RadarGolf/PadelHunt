import "server-only";
import { mediaUrl } from "@/lib/club-media";
import { requireClubAccess } from "@/lib/manage";

/** What the event form needs to know about the club. */
export async function formSetup(slug: string) {
  const { supabase, club } = await requireClubAccess(slug);
  const [{ data: more }, { data: photo }, { data: tier }, { data: boost }, { data: limit }] = await Promise.all([
    supabase.from("clubs").select("town").eq("id", club.id).single(),
    supabase.from("club_media").select("path").eq("club_id", club.id).eq("kind", "photo").order("sort").order("id").limit(1).maybeSingle(),
    supabase.rpc("club_tier", { target_club: club.id }),
    supabase.rpc("club_boost_status", { club_slug: club.slug }),
    supabase.from("settings").select("value").eq("key", "events.basic_limit").maybeSingle(),
  ]);
  return {
    supabase,
    club,
    tier: tier ?? "inactive",
    props: {
      slug: club.slug,
      club: { name: club.name, town: more?.town ?? null, photo: photo ? mediaUrl(photo.path) : null },
      gold: tier === "gold",
      limit: Number(limit?.value ?? 2),
      tokens: (boost as { left?: number } | null)?.left ?? 0,
    },
  };
}
