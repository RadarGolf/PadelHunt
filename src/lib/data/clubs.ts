import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { createPublicClient } from "@/lib/supabase/public";
import type { Facility, MapPin } from "./types";

export const CLUBS_TAG = "clubs";

/** All visible clubs for the map. Cached; editors' changes call revalidateTag("clubs"). */
export async function getMapPins(): Promise<MapPin[]> {
  "use cache";
  cacheLife("minutes");
  cacheTag(CLUBS_TAG);

  const supabase = createPublicClient();
  const { data, error } = await supabase.from("club_map_pins").select("*").order("name");
  if (error) throw new Error(`Could not load clubs: ${error.message}`);

  return (data ?? []).map((r) => ({
    id: r.id!,
    slug: r.slug!,
    name: r.name!,
    town: r.town,
    lat: r.lat!,
    lng: r.lng!,
    status: r.status!,
    partner: r.partner_status === "active",
    chappersTour: Boolean(r.on_chappers_tour),
    chappersRating: r.chappers_rating,
    approximate: r.location_precision === "district" || r.location_precision === "town",
    hasBooking: Boolean(r.has_booking),
    totalCourts: r.total_courts,
    facilities: r.facilities ?? [],
    areas: r.areas ?? [],
    hasPerk: Boolean(r.has_perk),
    inQuest: Boolean(r.in_quest),
    playerScore: r.player_score == null ? null : Number(r.player_score),
    reviewCount: r.review_count ?? 0,
    // Double XP tokens arrive with club plans; until then no club has it on.
    doubleXp: false,
    collected: false,
  }));
}

export async function getFacilities(): Promise<Facility[]> {
  "use cache";
  cacheLife("hours");
  cacheTag(CLUBS_TAG);
  const supabase = createPublicClient();
  const { data } = await supabase
    .from("facilities")
    .select("id, slug, label, icon, category")
    .order("sort_order");
  return data ?? [];
}

export async function getClub(slug: string) {
  "use cache";
  cacheLife("minutes");
  cacheTag(CLUBS_TAG, `club:${slug}`);
  const supabase = createPublicClient();
  const { data } = await supabase
    .from("clubs")
    .select(
      `id, slug, name, status, partner_status, address_line, town, postcode, website_url, booking_url,
       instagram_handle, indoor_courts, outdoor_courts, courts_note, description, chappers_rating,
       chappers_episode_url, on_chappers_tour, location_precision, has_booking, public_phone,
       club_facilities ( facilities ( slug, label, icon ) ),
       club_hours ( weekday, opens, closes, closed ),
       club_areas ( areas ( slug, name, kind ) )`,
    )
    .eq("slug", slug)
    .in("status", ["unclaimed", "claim_pending", "claimed"])
    .maybeSingle();
  if (!data) return null;
  const { data: pin } = await supabase
    .from("club_map_pins")
    .select("lat, lng")
    .eq("slug", slug)
    .maybeSingle();
  const { data: media } = await supabase.rpc("club_media_public", { club_slug: slug });
  return { ...data, lat: pin?.lat ?? null, lng: pin?.lng ?? null, media: media ?? [] };
}
