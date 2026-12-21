import "server-only";
import { notFound, redirect } from "next/navigation";
import { getStaffRoles, getUserId, requireTwoStep } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

const CLUB_FIELDS =
  "id, slug, name, status, partner_status, description, website_url, booking_url, instagram_handle, indoor_courts, outdoor_courts, has_booking, price_from_pence, public_phone";

/**
 * Loads a club for its own team (or PadelHunt editors). Anyone else gets a 404.
 * Row level security enforces the same rule in the database; this keeps pages honest.
 */
export async function requireClubAccess(slug: string) {
  const userId = await getUserId();
  if (!userId) redirect(`/sign-in?next=/manage/${encodeURIComponent(slug)}`);
  const supabase = await createClient();
  const { data: club } = await supabase.from("clubs").select(CLUB_FIELDS).eq("slug", slug).maybeSingle();
  if (!club) notFound();
  const { data: member } = await supabase
    .from("club_members")
    .select("role")
    .eq("club_id", club.id)
    .eq("user_id", userId)
    .maybeSingle();
  if (!member) {
    const roles = await getStaffRoles(userId);
    if (!roles.some((r) => r === "admin" || r === "editor")) notFound();
    await requireTwoStep(`/manage/${encodeURIComponent(slug)}`);
  }
  return { supabase, club, userId, role: member?.role ?? "staff" };
}

type Db = Awaited<ReturnType<typeof createClient>>;

/** Players waiting at the desk for a staff check. Requests expire after 2 hours. */
export function getDeskRequests(supabase: Db, clubId: number) {
  return supabase
    .from("scan_requests")
    .select("id, short_code, reason, created_at")
    .eq("club_id", clubId)
    .eq("status", "pending")
    .gt("created_at", new Date(Date.now() - 2 * 3600_000).toISOString())
    .order("created_at", { ascending: false });
}

export type ManagedClub = Awaited<ReturnType<typeof requireClubAccess>>["club"];
