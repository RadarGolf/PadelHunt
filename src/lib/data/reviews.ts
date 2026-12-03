import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { createPublicClient } from "@/lib/supabase/public";

export const reviewsTag = (slug: string) => `reviews:${slug}`;

/** Live reviews and the player score for a club page. Cached; review changes call updateTag(reviewsTag(slug)). */
export async function getClubReviews(clubId: number, slug: string) {
  "use cache";
  cacheLife("minutes");
  cacheTag(reviewsTag(slug));
  const supabase = createPublicClient();
  const [{ data: reviews }, { data: stats }, { data: minLive }] = await Promise.all([
    supabase
      .from("club_reviews")
      .select(
        "id, overall, courts, facilities, atmosphere, value, body, played_month, verified_visit, created_at, author_handle, author_name, reply_body, reply_at",
      )
      .eq("club_id", clubId)
      .order("verified_visit", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(50),
    supabase
      .from("club_review_stats")
      .select("live_count, verified_count, average, courts, facilities, atmosphere, value")
      .eq("club_id", clubId)
      .maybeSingle(),
    supabase.from("settings").select("value").eq("key", "reviews.min_live").maybeSingle(),
  ]);
  const needed = Number(minLive?.value ?? 5) || 5;
  const count = stats?.live_count ?? 0;
  return {
    reviews: reviews ?? [],
    count,
    needed,
    // The score only shows once enough players have rated the club.
    score: count >= needed && stats?.average != null ? Number(stats.average) : null,
    categories: count >= needed ? stats : null,
  };
}

export type ClubReviews = Awaited<ReturnType<typeof getClubReviews>>;
