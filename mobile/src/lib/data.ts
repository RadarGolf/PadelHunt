import { useFocusEffect } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "./supabase";
import { londonToday, streakSince, weekStreak, type StreakWeek } from "./streak";
import type { ScanResult } from "./scan-result";

/* ---------- a tiny fetch hook: loads on mount and again whenever the screen comes back into focus ---------- */

export type Loaded<T> = { data: T | null; error: string | null; loading: boolean; reload: () => void };

export function useLoad<T>(fn: () => Promise<T>, deps: unknown[] = []): Loaded<T> {
  const [state, set] = useState<{ data: T | null; error: string | null; loading: boolean }>({
    data: null,
    error: null,
    loading: true,
  });
  const seq = useRef(0);
  const fnRef = useRef(fn);
  useEffect(() => {
    fnRef.current = fn;
  });
  // Re-run when any dependency changes; deps are plain values (ids), so a string key is enough.
  const key = JSON.stringify(deps);
  const run = useCallback(() => {
    const n = ++seq.current;
    set((s) => ({ ...s, loading: true }));
    fnRef.current()
      .then((data) => n === seq.current && set({ data, error: null, loading: false }))
      .catch((e: unknown) =>
        n === seq.current &&
        set((s) => ({ data: s.data, error: e instanceof Error ? e.message : "Couldn't load", loading: false })),
      );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  // Runs when the screen first shows, and again each time it comes back into focus.
  useFocusEffect(useCallback(() => run(), [run]));
  return { ...state, reload: run };
}

function must<T>(r: { data: T | null; error: { message: string } | null }): T {
  if (r.error) throw new Error(r.error.message);
  return r.data as T;
}

/* ---------- clubs ---------- */

export type Pin = {
  id: number;
  slug: string;
  name: string;
  town: string | null;
  lat: number;
  lng: number;
  partner: boolean;
  courts: number | null;
  indoor: number | null;
  score: number | null;
  reviews: number;
  inQuest: boolean;
  hasPerk: boolean;
  chappers: boolean;
  facilities: string[];
};

export async function getPins(): Promise<Pin[]> {
  const rows = must(
    await supabase
      .from("club_map_pins")
      .select(
        "id, slug, name, town, lat, lng, partner_status, total_courts, indoor_courts, player_score, review_count, in_quest, has_perk, on_chappers_tour, facilities",
      )
      .order("name"),
  );
  return (rows ?? [])
    .filter((r) => r.lat != null && r.lng != null)
    .map((r) => ({
      id: r.id,
      slug: r.slug,
      name: r.name,
      town: r.town,
      lat: r.lat!,
      lng: r.lng!,
      partner: r.partner_status === "active",
      courts: r.total_courts,
      indoor: r.indoor_courts,
      score: r.player_score == null ? null : Number(r.player_score),
      reviews: r.review_count ?? 0,
      inQuest: Boolean(r.in_quest),
      hasPerk: Boolean(r.has_perk),
      chappers: r.on_chappers_tour,
      facilities: r.facilities ?? [],
    }));
}

export type CollectedClub = {
  clubId: number;
  slug: string;
  name: string;
  town: string | null;
  tier: "bronze" | "silver" | "gold" | null;
  visits: number;
  first: string | null;
};

export async function getCollection(): Promise<CollectedClub[]> {
  const rows = must(
    await supabase
      .from("my_collection")
      .select("club_id, slug, name, town, tier, visits, first_scanned_at")
      .order("first_scanned_at", { ascending: false }),
  );
  return (rows ?? []).map((r) => ({
    clubId: r.club_id,
    slug: r.slug,
    name: r.name,
    town: r.town,
    tier: r.tier,
    visits: r.visits ?? 0,
    first: r.first_scanned_at,
  }));
}

export async function getClub(slug: string) {
  const { data: club, error } = await supabase
      .from("clubs")
      .select(
        `id, slug, name, partner_status, address_line, town, postcode, website_url, booking_url,
         instagram_handle, indoor_courts, outdoor_courts, description, chappers_rating, on_chappers_tour,
         club_facilities ( facilities ( slug, label ) )`,
      )
      .eq("slug", slug)
      .in("status", ["unclaimed", "claim_pending", "claimed"])
      .maybeSingle();
  if (error) throw new Error(error.message);
  if (!club) return null;
  const [{ data: pin }, { data: perk }] = await Promise.all([
    supabase.from("club_map_pins").select("lat, lng, player_score, review_count").eq("slug", slug).maybeSingle(),
    supabase.from("club_perks").select("title, details").eq("club_id", club.id).eq("active", true).limit(1).maybeSingle(),
  ]);
  return { ...club, pin, perk };
}

/* ---------- player ---------- */

export type PlayerSummary = {
  xp: number;
  level: number;
  coins: number;
  title: string | null;
  nextLevel: number | null;
  nextXp: number | null;
  bar: number; // 0..1
  streak: number;
  weeks: StreakWeek[];
};

export async function getPlayer(userId: string): Promise<PlayerSummary> {
  const today = londonToday();
  const [{ data: p }, { data: level2 }, { data: scanDays }] = await Promise.all([
    supabase
      .from("my_progress")
      .select("xp, level, coins, level_xp, level_title, next_level, next_level_xp")
      .maybeSingle(),
    supabase.from("levels").select("level, xp_required").eq("level", 2).maybeSingle(),
    supabase
      .from("scans")
      .select("scan_day")
      .eq("user_id", userId)
      .eq("flagged", false)
      .gte("scan_day", streakSince(today)),
  ]);
  const xp = p?.xp ?? 0;
  const levelXp = p?.level_xp ?? 0;
  const nextXp = p ? p.next_level_xp : (level2?.xp_required ?? null);
  const bar = nextXp == null || nextXp <= levelXp ? 1 : Math.max(0, Math.min(1, (xp - levelXp) / (nextXp - levelXp)));
  const { streak, weeks } = weekStreak((scanDays ?? []).map((s) => s.scan_day), today);
  return {
    xp,
    level: p?.level ?? 1,
    coins: p?.coins ?? 0,
    title: p?.level_title ?? null,
    nextLevel: p ? p.next_level : (level2?.level ?? null),
    nextXp,
    bar,
    streak,
    weeks,
  };
}

export type Profile = {
  handle: string | null;
  displayName: string | null;
  isPublic: boolean;
  homeArea: { id: number; name: string } | null;
};

export async function getProfile(userId: string): Promise<Profile | null> {
  const { data: row, error } = await supabase
    .from("profiles")
    .select("handle, display_name, is_public, home_area_id, areas ( id, name )")
    .eq("id", userId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!row) return null;
  const area = (row as unknown as { areas: { id: number; name: string } | null }).areas;
  return { handle: row.handle, displayName: row.display_name, isPublic: row.is_public, homeArea: area };
}

export type ShowcaseBadge = { id: number; slug: string; name: string; tier: "bronze" | "silver" | "gold" | null };

export async function getShowcase(): Promise<ShowcaseBadge[]> {
  const { data } = await supabase.rpc("my_showcase");
  return (data as ShowcaseBadge[] | null) ?? [];
}

export async function getRewards() {
  return must(
    await supabase
      .from("my_rewards")
      .select("title, details, retailer, code, terms, website_url, expires_at, assigned_at")
      .order("assigned_at", { ascending: false }),
  );
}

export async function searchAreas(q: string) {
  if (q.trim().length < 2) return [];
  return must(await supabase.rpc("search_home_areas", { q: q.trim() })) ?? [];
}

export async function saveHomeArea(userId: string, areaId: number) {
  const { error } = await supabase.from("profiles").update({ home_area_id: areaId }).eq("id", userId);
  if (error) throw new Error(error.message);
}

/* ---------- quests ---------- */

export type Quest = {
  id: number;
  slug: string;
  title: string;
  description: string | null;
  category: string | null;
  cadence: string;
  target: number;
  goal: number | null;
  progress: number;
  completedAt: string | null;
  endsAt: string | null;
  startsAt: string | null;
  badgeName: string | null;
  badgeTier: "bronze" | "silver" | "gold" | null;
  tier: "bronze" | "silver" | "gold" | null;
  tierTargets: number[] | null;
  reward: string | null;
  xp: number | null;
  coins: number | null;
};

export async function getQuests(): Promise<Quest[]> {
  const rows = must(
    await supabase
      .from("my_quests")
      .select(
        "id, slug, title, description, category, cadence, target, goal, progress, completed_at, ends_at, starts_at, badge_name, badge_tier, tier, tier_targets, reward_title, xp, coins, sort_order, pro_only",
      )
      .eq("pro_only", false)
      .order("sort_order")
      .order("title"),
  );
  const now = Date.now();
  return (rows ?? [])
    .filter((q) => q.completed_at || !q.ends_at || new Date(q.ends_at).getTime() > now)
    .map((q) => ({
      id: q.id,
      slug: q.slug,
      title: q.title,
      description: q.description,
      category: q.category,
      cadence: q.cadence,
      target: q.target,
      goal: q.goal,
      progress: q.progress ?? 0,
      completedAt: q.completed_at,
      endsAt: q.ends_at,
      startsAt: q.starts_at,
      badgeName: q.badge_name,
      badgeTier: q.badge_tier,
      tier: q.tier,
      tierTargets: q.tier_targets,
      reward: q.reward_title,
      xp: q.xp,
      coins: q.coins,
    }));
}

/** How far through a quest the player is, 0..1. */
export const questShare = (q: Quest) => {
  const goal = q.goal ?? q.target;
  return q.completedAt ? 1 : goal > 0 ? Math.min(1, q.progress / goal) : 0;
};

/* ---------- friends ---------- */

export type Friend = {
  userId: string;
  handle: string;
  displayName: string;
  homeClub: string;
  since: string;
  state: string; // friend | incoming | outgoing
};

export async function getFriends(): Promise<Friend[]> {
  const rows = must(await supabase.rpc("my_friends")) ?? [];
  return rows.map((r) => ({
    userId: r.user_id,
    handle: r.handle,
    displayName: r.display_name,
    homeClub: r.home_club,
    since: r.since,
    state: r.state,
  }));
}

export async function getInviteCode(): Promise<string | null> {
  const { data } = await supabase.rpc("my_invite_code");
  return data ?? null;
}

const FRIEND_WORDS: Record<string, string> = {
  sent: "Request sent.",
  accepted: "You're now friends.",
  already_friends: "You're already friends.",
  already_sent: "Request already sent.",
  not_found: "No player with that handle.",
  self: "That's you!",
  held: "You can't add friends right now.",
  too_many: "You've sent a lot of requests. Try again tomorrow.",
};

export async function sendFriendRequest(handle: string): Promise<string> {
  const h = handle.trim().replace(/^@/, "");
  if (!/^[A-Za-z0-9_]{3,24}$/.test(h)) return "Handles are 3 to 24 letters, numbers or underscores.";
  const { data, error } = await supabase.rpc("send_friend_request", { target_handle: h });
  if (error) return "Couldn't send that. Try again.";
  return FRIEND_WORDS[data ?? ""] ?? "Done.";
}

export async function respondFriend(other: string, accept: boolean) {
  const { error } = await supabase.rpc("respond_friend_request", { other, accept });
  if (error) throw new Error(error.message);
}

/* ---------- scanning ---------- */

export async function recordScan(
  slug: string,
  code: string,
  where: { lat: number; lng: number; accuracy: number | null } | null,
): Promise<ScanResult> {
  const { data, error } = await supabase.rpc("record_scan", {
    club_slug: slug,
    scan_code: code,
    lat: where?.lat,
    lng: where?.lng,
    accuracy_m: where?.accuracy ?? undefined,
  });
  if (error) {
    return {
      result: "error",
      message: error.code === "28000" ? "Sign in to collect clubs." : "Couldn't record the scan. Check your signal and try again.",
    };
  }
  return data as unknown as ScanResult;
}
