import { useFocusEffect } from "expo-router";
import { ownersOf, type Owned, type OwnerRow } from "@/lib/coinOwners";
import { useCallback, useEffect, useRef, useState } from "react";
import { maskBlocked, withoutBlocked } from "./blocks";
import { env } from "./env";
import { avatarUri } from "./character";
import { supabase } from "./supabase";
import { londonToday, streakSince, weekStreak, type StreakWeek } from "./streak";
import type { SavedScan } from "./saved-words";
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
  /** The club's plan: Basic or Gold (null = free, not live). Gold is featured and can be rated. */
  plan: Plan | null;
  /** Club photos for its card, cover first (only clubs on a plan have any). */
  photos: Photo[];
  logo: string | null;
  /** Booking page, for clubs whose plan includes Book here. */
  bookingUrl: string | null;
};

export type Plan = "basic" | "gold";
export type Photo = { uri: string; width: number | null; height: number | null };

/** Public URL of a file in the club-media storage bucket. */
export function mediaUri(path: string) {
  return `${env.supabaseUrl}/storage/v1/object/public/club-media/${path.split("/").map(encodeURIComponent).join("/")}`;
}

const asPlan = (t: string | null | undefined): Plan | null => (t === "basic" || t === "gold" ? t : null);

export async function getPins(): Promise<Pin[]> {
  const [pinRes, cardRes] = await Promise.all([
    supabase
      .from("club_map_pins")
      .select(
        "id, slug, name, town, lat, lng, partner_status, total_courts, indoor_courts, player_score, review_count, in_quest, has_perk, on_chappers_tour, facilities",
      )
      .order("name"),
    supabase.rpc("club_cards"),
  ]);
  const rows = must(pinRes);
  // Plans and photos are extras: if they fail to load, the map still works without them.
  const cards = new Map((cardRes.data ?? []).map((c) => [c.club_id, c]));
  return (rows ?? [])
    .filter((r) => r.lat != null && r.lng != null)
    .map((r) => {
      const card = r.id != null ? cards.get(r.id) : undefined;
      const plan = asPlan(card?.tier);
      const photos = ((card?.photos as { path: string; width: number | null; height: number | null }[] | null) ?? []).map((p) => ({
        uri: mediaUri(p.path),
        width: p.width,
        height: p.height,
      }));
      return {
      id: r.id,
      slug: r.slug,
      name: r.name,
      town: r.town,
      lat: r.lat!,
      lng: r.lng!,
      partner: r.partner_status === "active",
      courts: r.total_courts,
      indoor: r.indoor_courts,
      // Ratings are a Gold feature: other clubs show none.
      score: plan === "gold" && r.player_score != null ? Number(r.player_score) : null,
      reviews: plan === "gold" ? (r.review_count ?? 0) : 0,
      inQuest: Boolean(r.in_quest),
      hasPerk: Boolean(r.has_perk),
      chappers: r.on_chappers_tour,
      facilities: r.facilities ?? [],
      plan,
      photos,
      logo: card?.logo_path ? mediaUri(card.logo_path) : null,
      bookingUrl: card?.booking_url ?? null,
    };
    });
}

/** QR scans per partner club in the last 90 days (totals only), for ranking town and city search. */
export async function getRecentScans(): Promise<Map<number, number>> {
  const rows = must(await supabase.rpc("club_recent_scans", { days: 90 })) ?? [];
  return new Map(rows.map((r) => [r.club_id, r.scans]));
}

/** How many of the player's friends have bagged each club, by club id. */
export async function getFriendsBagged(): Promise<Map<number, number>> {
  const rows = must(await supabase.rpc("friends_bagged")) ?? [];
  return new Map(rows.map((r) => [r.club_id, r.friends]));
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

/** A club's page. A card already knows the club's id, and passing it asks for everything in one go. */
export async function getClub(slug: string, id?: number) {
  const main = supabase
      .from("clubs")
      .select(
        `id, slug, name, partner_status, address_line, town, postcode, website_url, booking_url,
         instagram_handle, indoor_courts, outdoor_courts, description, chappers_rating, on_chappers_tour,
         price_from_pence, public_phone, club_facilities ( facilities ( slug, label ) )`,
      )
      .eq("slug", slug)
      .in("status", ["unclaimed", "claim_pending", "claimed"])
      .maybeSingle();
  const extras = (clubId: number) =>
    Promise.all([
      supabase.from("club_map_pins").select("lat, lng, player_score, review_count").eq("slug", slug).maybeSingle(),
      supabase.from("club_perks").select("title, details, first_scan_only").eq("club_id", clubId).eq("active", true).limit(1).maybeSingle(),
      supabase.rpc("club_media_public", { club_slug: slug }),
      supabase.rpc("club_tier", { target_club: clubId }),
      supabase.from("club_hours").select("weekday, opens, closes, closed").eq("club_id", clubId),
    ]);
  const [{ data: club, error }, early] = await Promise.all([main, id ? extras(id) : null]);
  if (error) throw new Error(error.message);
  if (!club) return null;
  const [{ data: pin }, { data: perk }, { data: media }, { data: tier }, { data: hours }] = early ?? (await extras(club.id));
  const plan = asPlan(tier);
  const photos: Photo[] = (media ?? [])
    .filter((m) => m.kind === "photo")
    .map((m) => ({ uri: mediaUri(m.path), width: m.width, height: m.height }));
  const logo = (media ?? []).find((m) => m.kind === "logo");
  const video = (media ?? []).find((m) => m.kind === "video");
  return {
    ...club,
    // Book here comes with Basic and Gold; free clubs keep their link saved but hidden.
    booking_url: plan ? club.booking_url : null,
    pin: pin && plan !== "gold" ? { ...pin, player_score: null, review_count: 0 } : pin,
    perk,
    plan,
    photos,
    logoUri: logo ? mediaUri(logo.path) : null,
    videoUri: video ? mediaUri(video.path) : null,
    video: video ? { uri: mediaUri(video.path), width: video.width, height: video.height, seconds: video.seconds } : null,
    hours: (hours ?? []) as ClubHour[],
    // Shown to players only while the club is on a plan.
    public_phone: plan ? club.public_phone : null,
  };
}

export type Club = NonNullable<Awaited<ReturnType<typeof getClub>>>;
export type ClubHour = { weekday: number; opens: string | null; closes: string | null; closed: boolean };

/* ---------- "I want to collect this club" ---------- */

export type ClubWants = { count: number; mine: boolean; open: boolean };

export async function getClubWants(slug: string): Promise<ClubWants | null> {
  const { data, error } = await supabase.rpc("club_wants_summary", { club_slug: slug });
  if (error) throw new Error(error.message);
  return (data as unknown as ClubWants | null) ?? null;
}

export async function setClubWant(slug: string, wanted: boolean): Promise<ClubWants> {
  const { data, error } = await supabase.rpc("want_club", { club_slug: slug, wanted });
  if (error) throw new Error(error.code === "28000" ? "Sign in first." : "Couldn't save that. Check your signal and try again.");
  return data as unknown as ClubWants;
}

/* ---------- notifications (in the app now; push later sends the same ones) ---------- */

export type PlayerNote = {
  id: number;
  kind: "club_joined" | "prize_held" | "prize_expiring" | "prize_released" | "crown_won" | "crown_on_board" | "crown_nudge" | "report_fixed" | "friend_request" | "friend_accepted";
  created_at: string;
  club_slug: string | null;
  club_name: string | null;
  club_town: string | null;
  /** Prize notes: which reminder (a week, a day, 2 hours before it goes). */
  stage: "7d" | "1d" | "2h" | "mid" | "final_week" | "2d" | "last_day" | null;
  hold_until: string | null;
  level: number | null;
  reward_title: string | null;
  retailer: string | null;
};

export async function getNotifications(): Promise<PlayerNote[]> {
  const { data, error } = await supabase.rpc("my_notifications", { max_rows: 20 });
  if (error) throw new Error(error.message);
  return (data as unknown as PlayerNote[] | null) ?? [];
}

/** Inbox row: the same title and body the push carries, and the screen it opens. */
export type InboxNote = {
  id: number;
  kind: string;
  /** The face of whoever it's about. */
  head: string | null;
  created_at: string;
  read: boolean;
  title: string | null;
  body: string | null;
  url: string | null;
};

export async function getInbox(): Promise<InboxNote[]> {
  const { data, error } = await supabase.rpc("notification_inbox", { max_rows: 40 });
  if (error) throw new Error(error.message);
  return ((data as unknown as (Omit<InboxNote, "head"> & { head_path: string | null })[] | null) ?? []).map(({ head_path, ...n }) => ({ ...n, head: head_path ? avatarUri(head_path) : null }));
}

export async function getUnreadCount(): Promise<number> {
  const { data, error } = await supabase.rpc("unread_notification_count");
  if (error) throw new Error(error.message);
  return data ?? 0;
}

/** Mark these notifications read, or all of the player's when ids is null. */
export async function markNotificationsRead(ids: number[] | null): Promise<void> {
  const { error } = await supabase.rpc("mark_notifications_read", ids ? { ids } : {});
  if (error) throw new Error(error.message);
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
  homeClub: { id: number; slug: string; name: string } | null;
};

export async function getProfile(userId: string): Promise<Profile | null> {
  const { data: row, error } = await supabase
    .from("profiles")
    .select("handle, display_name, is_public, home_area_id, areas ( id, name ), clubs ( id, slug, name )")
    .eq("id", userId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!row) return null;
  const { areas: area, clubs: club } = row as unknown as { areas: Profile["homeArea"]; clubs: Profile["homeClub"] };
  return { handle: row.handle, displayName: row.display_name, isPublic: row.is_public, homeArea: area, homeClub: club };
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
      .select("id, title, details, retailer, code, terms, website_url, expires_at, assigned_at, used_at, state, code_expires_at, value_pence")
      .order("assigned_at", { ascending: false }),
  );
}

export type Reward = NonNullable<Awaited<ReturnType<typeof getRewards>>>[number];

/** The player marks a code used (or not used after all). */
export async function markRewardUsed(id: number, used: boolean) {
  const { error } = await supabase.rpc("mark_reward_used", { code_id: id, used });
  if (error) throw new Error("Couldn't save that. Check your signal and try again.");
}

/* ---------- Hunter Pro ---------- */

export type ProState = {
  pro: boolean;
  status: "trial" | "active" | "grace" | "cancelled" | "expired" | null;
  period: "month" | "year" | null;
  source: string | null;
  expires_at: string | null;
  will_renew: boolean | null;
  multiplier: number;
  monthly_label: string | null;
  annual_label: string | null;
  held: number;
  saved_pence: number;
};

/** Hunter Pro's XP multiplier from its public setting (200 = 2x), so the words follow Admin > Settings. */
export async function getProMultiplier(): Promise<number> {
  const { data } = await supabase.from("settings").select("value").eq("key", "pro.xp_multiplier_pct").maybeSingle();
  const pct = Number(data?.value);
  return Number.isFinite(pct) && pct > 0 ? pct / 100 : 2;
}

/** What a first scan and a repeat visit pay before any boost, from their public settings. */
export async function getScanXp(): Promise<{ first: number; again: number }> {
  const { data } = await supabase.from("settings").select("key, value").in("key", ["xp.new_club", "xp.repeat_visit"]);
  const of = (key: string, or: number) => {
    const n = Number(data?.find((r) => r.key === key)?.value ?? NaN);
    return Number.isFinite(n) ? n : or;
  };
  return { first: of("xp.new_club", 100), again: of("xp.repeat_visit", 10) };
}

/** "2x", "1.5x": a multiplier as players read it. */
export const timesLabel = (m: number) => `${Number(m.toFixed(2))}x`;

export async function getPro(): Promise<ProState | null> {
  const { data, error } = await supabase.rpc("my_pro");
  if (error) throw new Error(error.message);
  return (data as unknown as ProState | null) ?? null;
}

export type HeldPrize = {
  id: number;
  source: "level" | "quest";
  level: number | null;
  holdUntil: string;
  title: string;
  details: string | null;
  retailer: string;
  quest: string | null;
};

export async function getHeldPrizes(): Promise<HeldPrize[]> {
  const rows = must(
    await supabase
      .from("my_held_rewards")
      .select("id, source, level, hold_until, title, details, retailer, quest_title")
      .order("hold_until"),
  );
  return (rows ?? []).map((r) => ({
    id: r.id!,
    source: r.source as HeldPrize["source"],
    level: r.level,
    holdUntil: r.hold_until!,
    title: r.title!,
    details: r.details,
    retailer: r.retailer!,
    quest: r.quest_title,
  }));
}

/** After going Pro: hands out every held prize. Returns how many. */
export async function claimHeldPrizes(): Promise<number> {
  const { data, error } = await supabase.rpc("claim_held_rewards");
  if (error) throw new Error("Couldn't fetch your prizes. Try again in a moment.");
  return data ?? 0;
}

export type RoadStep = {
  level: number;
  xp_required: number;
  coins: number;
  title: string | null;
  reached: boolean;
  prize: {
    title: string;
    retailer: string;
    details: string | null;
    value_pence: number | null;
    state: "claimed" | "held" | "missed" | "locked";
    hold_until: string | null;
  } | null;
};

export async function getLevelRoad(): Promise<RoadStep[]> {
  const { data, error } = await supabase.rpc("level_road", { max_level: 30 });
  if (error) throw new Error(error.message);
  return (data as unknown as RoadStep[] | null) ?? [];
}

/** "3 days" / "20 hours" / "45 minutes" left until a time. */
export function timeLeft(until: string, now = Date.now()): string {
  const ms = new Date(until).getTime() - now;
  if (ms <= 0) return "no time";
  const h = ms / 3_600_000;
  if (h >= 48) return `${Math.floor(h / 24)} days`;
  if (h >= 2) return `${Math.floor(h)} hours`;
  const m = Math.max(1, Math.floor(ms / 60_000));
  return m >= 60 ? "1 hour" : `${m} minutes`;
}

/* ---------- Double XP weeks ---------- */

export type Boost = { clubId: number; slug: string; multiplier: number; startsAt: string; endsAt: string };

export async function getBoosts(): Promise<Boost[]> {
  const rows = must(await supabase.rpc("live_boosts")) ?? [];
  return rows.map((b) => ({ clubId: b.club_id, slug: b.slug, multiplier: b.multiplier, startsAt: b.starts_at, endsAt: b.ends_at }));
}

/** The boost running at a club right now, if any. */
export const boostNow = (boosts: Boost[] | null | undefined, slug: string, now = Date.now()) =>
  (boosts ?? []).find((b) => b.slug === slug && new Date(b.startsAt).getTime() <= now && new Date(b.endsAt).getTime() > now) ?? null;

/* ---------- reviews (Gold clubs) ---------- */

export type ClubReview = {
  id: number;
  overall: number;
  body: string | null;
  author: string | null;
  handle: string | null;
  playedMonth: string | null;
  createdAt: string;
  reply: string | null;
};

export type ReviewSort = "recent" | "highest" | "lowest" | "replied";

export async function getClubReviews(clubId: number, sort: ReviewSort = "recent", max = 20): Promise<ClubReview[]> {
  let q = supabase
    .from("club_reviews")
    .select("id, overall, body, author_name, author_handle, played_month, created_at, reply_body")
    .eq("club_id", clubId);
  if (sort === "replied") q = q.not("reply_body", "is", null);
  q = sort === "highest" || sort === "lowest" ? q.order("overall", { ascending: sort === "lowest" }).order("created_at", { ascending: false })
    : q.order("created_at", { ascending: false });
  const rows = await withoutBlocked(must(await q.limit(max)) ?? [], (r) => r.author_handle);
  return rows.map((r) => ({
    id: r.id!,
    overall: r.overall!,
    body: r.body,
    author: r.author_name,
    handle: r.author_handle,
    playedMonth: r.played_month,
    createdAt: r.created_at!,
    reply: r.reply_body,
  }));
}

export type ReviewSummary = { count: number; average: number | null; stars: number[]; replied: number };

/** Star split for a Gold club's reviews (null for clubs that can't be rated). */
export async function getReviewSummary(clubId: number): Promise<ReviewSummary | null> {
  const { data, error } = await supabase.rpc("club_review_summary", { target_club: clubId });
  if (error) throw new Error(error.message);
  return (data as unknown as ReviewSummary | null) ?? null;
}

export async function getMyReview(clubId: number, userId: string) {
  const { data } = await supabase
    .from("reviews")
    .select("overall, courts, facilities, atmosphere, value, body, status")
    .eq("club_id", clubId)
    .eq("user_id", userId)
    .maybeSingle();
  return data;
}

export type ReviewInput = {
  overall: number;
  courts: number | null;
  facilities: number | null;
  atmosphere: number | null;
  value: number | null;
  body: string;
};

export async function submitReview(slug: string, r: ReviewInput): Promise<{ status: string; holdReason: string | null }> {
  const { data, error } = await supabase.rpc("submit_review", {
    club_slug: slug,
    overall: r.overall,
    courts: r.courts ?? undefined,
    facilities: r.facilities ?? undefined,
    atmosphere: r.atmosphere ?? undefined,
    value_score: r.value ?? undefined,
    body: r.body.trim() || undefined,
  });
  if (error) throw new Error(error.code === "P0001" || error.code === "P0002" ? error.message : "Couldn't post that. Try again.");
  const d = data as unknown as { status: string; hold_reason: string | null };
  return { status: d.status, holdReason: d.hold_reason };
}

/* ---------- Badge Showcase ---------- */

export type EarnedBadge = { id: number; slug: string; name: string; tier: "bronze" | "silver" | "gold" | null };

export async function getEarnedBadges(): Promise<EarnedBadge[]> {
  const rows = must(
    await supabase
      .from("user_badges")
      .select("badge_id, tier, earned_at, badges ( id, slug, name, tier )")
      .order("earned_at", { ascending: false }),
  );
  return (rows ?? []).map((r) => {
    const b = (r as unknown as { badges: { id: number; slug: string; name: string; tier: EarnedBadge["tier"] } }).badges;
    return { id: b.id, slug: b.slug, name: b.name, tier: r.tier ?? b.tier };
  });
}

export async function saveShowcase(ids: number[]): Promise<void> {
  const { error } = await supabase.rpc("set_showcase", { badge_ids: ids });
  if (error) throw new Error("Couldn't save your showcase. Try again.");
}

export async function searchAreas(q: string) {
  if (q.trim().length < 2) return [];
  return must(await supabase.rpc("search_home_areas", { q: q.trim() })) ?? [];
}

/** Sets the club you play at most. Null when it worked, or why not, in words. */
export async function saveHomeClub(userId: string, clubId: number): Promise<string | null> {
  const { error } = await supabase.from("profiles").update({ home_club_id: clubId }).eq("id", userId);
  if (!error) return null;
  return /30 days|home club/i.test(error.message) ? `${error.message}.`.replace(/\.\.$/, ".") : "Couldn’t save it. Check your signal and try again.";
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
  /** A Hunter Pro quest: free players see it locked. */
  proOnly: boolean;
  /** The brand or influencer behind a featured quest, and its poster colour. */
  featuredBy: string | null;
  colour: string | null;
  /** How many hunters own this quest's coin. Null when signed out or the count didn't load. */
  owned: Owned | null;
};

/** Owners of every quest coin. A bonus stat, so quests still load without it. */
async function getCoinOwners(): Promise<OwnerRow[] | null> {
  const { data: auth } = await supabase.auth.getSession();
  if (!auth.session) return null;
  const { data, error } = await supabase.rpc("coin_owners");
  return error ? null : (data as OwnerRow[]);
}

export async function getQuests(): Promise<Quest[]> {
  const owners = getCoinOwners().catch(() => null);
  const rows = must(
    await supabase
      .from("my_quests")
      .select(
        "id, slug, title, description, category, cadence, target, goal, progress, completed_at, ends_at, starts_at, badge_name, badge_tier, tier, tier_targets, reward_title, xp, coins, sort_order, pro_only, featured_by, featured_colour",
      )
      .order("sort_order")
      .order("title"),
  );
  const now = Date.now();
  const ownerRows = await owners;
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
      proOnly: Boolean(q.pro_only),
      featuredBy: q.featured_by,
      colour: q.featured_colour,
      owned: ownerRows
        ? ownersOf({ id: q.id, progress: q.progress ?? 0, tierTargets: q.tier_targets, completedAt: q.completed_at }, ownerRows)
        : null,
    }));
}

/**
 * An "every partner club near you" quest that can't be finished yet, because too few clubs have joined
 * there. It has no goal, so it must not read as "1 of 1".
 */
export const isWaiting = (q: Quest) => !q.completedAt && q.goal == null && q.progress > 0;

/** How far through a quest the player is, 0..1. */
export const questShare = (q: Quest) => {
  if (isWaiting(q)) return 0;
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
  blocked: "You blocked them. Unblock them in Settings first.",
};

export async function sendFriendRequest(handle: string): Promise<string> {
  const h = handle.trim().replace(/^@/, "");
  if (!/^[A-Za-z0-9_]{3,24}$/.test(h)) return "Handles are 3 to 24 letters, numbers or underscores.";
  const { data, error } = await supabase.rpc("send_friend_request", { target_handle: h });
  if (error) return "Couldn't send that. Try again.";
  return FRIEND_WORDS[data ?? ""] ?? "Done.";
}

/** The same request from a button beside someone, with what to do next as well as the words. */
export async function askToBeFriends(handle: string): Promise<{ ok: boolean; friends: boolean; words: string }> {
  const { data, error } = await supabase.rpc("send_friend_request", { target_handle: handle });
  if (error) return { ok: false, friends: false, words: "Couldn’t send that. Try again." };
  const friends = data === "accepted" || data === "already_friends";
  return { ok: friends || data === "sent" || data === "already_sent", friends, words: FRIEND_WORDS[data ?? ""] ?? "Couldn’t send that. Try again." };
}

export async function respondFriend(other: string, accept: boolean) {
  const { error } = await supabase.rpc("respond_friend_request", { other, accept });
  if (error) throw new Error(error.message);
}

/* ---------- scanning ---------- */

/** How long to wait for an answer before treating it as no signal. */
const SCAN_WAIT = 12_000;
type ScanCall = PromiseLike<{ data: unknown; error: { code?: string } | null; status: number }>;

async function scanAnswer(call: ScanCall): Promise<ScanResult> {
  const { data, error, status } = await Promise.race([
    call,
    new Promise<Awaited<ScanCall>>((ok) => setTimeout(() => ok({ data: null, error: {}, status: 0 }), SCAN_WAIT)),
  ]).catch(() => ({ data: null, error: {} as { code?: string }, status: 0 }));
  if (error) {
    return {
      result: "error",
      // Nothing answered at all, so it never reached us (or we never heard back).
      offline: status === 0,
      message: error.code === "28000" ? "Sign in to collect clubs." : "Couldn't record the scan. Check your signal and try again.",
    };
  }
  return data as ScanResult;
}

export const recordScan = (slug: string, code: string, where: { lat: number; lng: number; accuracy: number | null } | null): Promise<ScanResult> =>
  scanAnswer(supabase.rpc("record_scan", { club_slug: slug, scan_code: code, lat: where?.lat, lng: where?.lng, accuracy_m: where?.accuracy ?? undefined }));

/** Sends a scan the phone kept. Answers the same way, plus "too_late" and "not_placed". */
export const sendSavedScan = (s: SavedScan): Promise<ScanResult> =>
  scanAnswer(supabase.rpc("record_saved_scan", { club_slug: s.slug, scan_code: s.code, taken_at: new Date(s.at).toISOString(), lat: s.lat, lng: s.lng, accuracy_m: s.accuracy }));

/* ---------- crowns, leaderboards, feed ---------- */

export type CrownRow = { rank: number; handle: string; name: string | null; visits: number; me: boolean; crown: boolean };
export type CrownPrize = { kind: "wallet_credit" | "free_hour" | "drink_merch" | "custom"; title: string; details: string | null };
export type CrownBoard = {
  club: string;
  monthly: boolean;
  /** First day of the month being raced for (UK). */
  month: string;
  ends_at: string;
  window_days: number;
  min_visits: number;
  total: number;
  prize: CrownPrize | null;
  history: { month: string; handle: string; visits: number }[];
  holder: { handle: string; visits: number; me: boolean } | null;
  rows: CrownRow[];
  /** The player and those either side, when the player is below the top rows. */
  near: CrownRow[];
  me: { visits: number; rank: number | null; ranked: boolean; holds: boolean; to_crown: number; to_top: number } | null;
};

export async function getCrownBoard(slug: string, rows = 10): Promise<CrownBoard | null> {
  const { data, error } = await supabase.rpc("club_crown_board", { club_slug: slug, max_rows: rows });
  if (error) throw new Error(error.message);
  const b = data as unknown as CrownBoard | null;
  return b && { ...b, rows: await maskBlocked(b.rows), near: await maskBlocked(b.near), history: await maskBlocked(b.history), holder: b.holder && (await maskBlocked([b.holder]))[0]! };
}

export type BoardScope = "friends" | "town" | "uk";
export type BoardMetric = "clubs" | "visits" | "crowns";
export type BoardPeriod = "month" | "all";
export type BoardRow = { rank: number; handle: string; name: string | null; score: number; me: boolean };
export type Board = {
  scope: BoardScope;
  metric: BoardMetric;
  period: BoardPeriod;
  area?: string | null;
  needs_home?: boolean;
  players?: number;
  rows: BoardRow[];
  me: { rank: number; score: number; ranked: boolean; next_handle: string | null; to_next: number | null } | null;
};

export async function getLeaderboard(scope: BoardScope, metric: BoardMetric, period: BoardPeriod): Promise<Board> {
  const { data, error } = await supabase.rpc("leaderboard", { scope, metric, period, max_rows: 50 });
  if (error) throw new Error(error.message);
  const b = data as unknown as Board;
  return { ...b, rows: await maskBlocked(b.rows) };
}

export type FeedItem = {
  kind: "bagged" | "quest";
  handle: string;
  name: string | null;
  day: string;
  title: string;
  club_slug: string | null;
  n: number | null;
};
export type Feed = { scope: "friends" | "town"; area: string | null; needs_home?: boolean; items: FeedItem[] };

export async function getFeed(scope: "friends" | "town"): Promise<Feed> {
  const { data, error } = await supabase.rpc("activity_feed", { scope, max_rows: 40 });
  if (error) throw new Error(error.message);
  const f = data as unknown as Feed;
  return { ...f, items: await withoutBlocked(f.items, (x) => x.handle) };
}

/** Clubs where the player has won the Crown (wins = month-end wins) or leads it right now. */
export type MyCrown = { clubId: number; slug: string; name: string; town: string | null; visits: number; wins: number; leadingNow: boolean };

export async function getMyCrowns(): Promise<MyCrown[]> {
  const rows = must(await supabase.rpc("my_crowns")) ?? [];
  return rows.map((r) => ({
    clubId: r.club_id,
    slug: r.slug,
    name: r.name,
    town: r.town,
    visits: r.visits,
    wins: r.wins,
    leadingNow: r.leading_now,
  }));
}

/* ---------- posted rewards ---------- */

export type Shipment = {
  id: number;
  title: string;
  details: string | null;
  status: "needs_address" | "address_given" | "shipped" | "cancelled";
  fullName: string | null;
  line1: string | null;
  line2: string | null;
  town: string | null;
  postcode: string | null;
  shippedAt: string | null;
};

export async function getShipments(): Promise<Shipment[]> {
  const rows = must(
    await supabase
      .from("my_shipments")
      .select("id, title, details, status, full_name, address_line1, address_line2, town, postcode, shipped_at")
      .order("created_at", { ascending: false }),
  );
  return (rows ?? []).map((r) => ({
    id: r.id!,
    title: r.title!,
    details: r.details,
    status: r.status as Shipment["status"],
    fullName: r.full_name,
    line1: r.address_line1,
    line2: r.address_line2,
    town: r.town,
    postcode: r.postcode,
    shippedAt: r.shipped_at,
  }));
}

export async function giveAddress(
  id: number,
  a: { fullName: string; line1: string; line2: string; town: string; postcode: string },
): Promise<boolean> {
  const { data, error } = await supabase.rpc("give_shipping_address", {
    shipment: id,
    full_name: a.fullName,
    line1: a.line1,
    line2: a.line2,
    town: a.town,
    postcode: a.postcode,
  });
  if (error) throw new Error(/postcode|check/i.test(error.message) ? "Check the postcode and try again." : error.message);
  return data === "saved";
}

/** Friendly day label: Today, Yesterday, or "3 Dec". */
export function dayLabel(day: string, today = londonToday()): string {
  if (day === today) return "Today";
  const d = new Date(`${day}T12:00:00Z`);
  const t = new Date(`${today}T12:00:00Z`);
  const diff = Math.round((t.getTime() - d.getTime()) / 86_400_000);
  if (diff === 1) return "Yesterday";
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
}

/** Partner clubs in the player's home town that they haven't bagged yet: the empty slots in their album. */
export async function getTownSlots(userId: string): Promise<{ area: string | null; clubs: Pin[] }> {
  const profile = await getProfile(userId);
  if (!profile?.homeArea) return { area: null, clubs: [] };
  const [links, pins, mine] = await Promise.all([
    supabase.from("club_areas").select("club_id").eq("area_id", profile.homeArea.id),
    getPins(),
    getCollection(),
  ]);
  const inTown = new Set((links.data ?? []).map((l) => l.club_id));
  const bagged = new Set(mine.map((c) => c.clubId));
  return {
    area: profile.homeArea.name,
    clubs: pins.filter((p) => p.partner && inTown.has(p.id) && !bagged.has(p.id)),
  };
}

/* ---------- club pages: figures, passes, Crown wins, reports ---------- */

export type Figure = { head: string | null; full: string | null };

/** Full-body and head pictures for hunters (the Crown podium and pills). */
export async function getFigures(handles: string[]): Promise<Map<string, Figure>> {
  const clean = [...new Set(handles.filter(Boolean))];
  if (!clean.length) return new Map();
  const { data, error } = await supabase.rpc("player_figures", { handles: clean });
  if (error) return new Map();
  const uri = (p: string | null) => (p ? `${env.supabaseUrl}/storage/v1/object/public/avatars/${p.split("/").map(encodeURIComponent).join("/")}` : null);
  return new Map((data ?? []).map((r) => [r.handle, { head: uri(r.head_path), full: uri(r.full_path) }]));
}

export type Pass = {
  kind: "perk" | "crown";
  id?: number;
  slug: string;
  club: string;
  plan: Plan | null;
  title: string;
  details: string | null;
  at: string;
  month?: string;
  until?: string;
};
export type Passes = { ready: Pass[]; later: Omit<Pass, "kind" | "at">[] };

export async function getPasses(): Promise<Passes> {
  const { data, error } = await supabase.rpc("my_passes");
  if (error) throw new Error(error.message);
  return (data as unknown as Passes | null) ?? { ready: [], later: [] };
}

export type CrownWin = {
  id: number;
  slug: string;
  club: string;
  town: string | null;
  month: string;
  visits: number;
  prize: CrownPrize | null;
  prize_until: string | null;
  prize_given_at: string | null;
  wins_here: number;
  margin: number;
  runner_up: string | null;
};

export async function getCrownWin(id: number): Promise<CrownWin | null> {
  const { data, error } = await supabase.rpc("crown_win", { winner: id });
  if (error) throw new Error(error.message);
  return (data as unknown as CrownWin | null) ?? null;
}

export async function getUnseenCrownWin(): Promise<number | null> {
  const { data, error } = await supabase.rpc("unseen_crown_win");
  if (error) return null;
  return (data as number | null) ?? null;
}

export type CrownCoin = { club_id: number; slug: string; name: string; wins: number; last_month: string };

export async function getCrownCoins(): Promise<CrownCoin[]> {
  const { data, error } = await supabase.rpc("my_crown_coins");
  if (error) throw new Error(error.message);
  return (data as unknown as CrownCoin[] | null) ?? [];
}

export type ReportReason = "wrong_info" | "qr_missing" | "closed" | "media" | "other";

export async function reportClub(slug: string, reason: ReportReason, note: string): Promise<void> {
  const { error } = await supabase.rpc("report_club", { club_slug: slug, report_reason: reason, report_note: note.trim() || undefined });
  if (error) throw new Error(error.code === "P0001" || error.code === "P0002" ? error.message : "Couldn't send that. Try again.");
}

export type AlertPrefs = { crown: boolean; crew: boolean; games: boolean; friends: boolean; events: boolean };
/** Which alerts a player wants. All on until they say otherwise. */
export async function getAlertPrefs(): Promise<AlertPrefs> {
  const { data: r, error } = await supabase.from("push_prefs").select("crown, crew, games, friends, events").maybeSingle();
  if (error) throw new Error(error.message);
  return { crown: r?.crown ?? true, crew: r?.crew ?? true, games: r?.games ?? true, friends: r?.friends ?? true, events: r?.events ?? true };
}
export async function setAlertPref(topic: keyof AlertPrefs, on: boolean): Promise<void> {
  const { error } = await supabase.rpc("set_note_pref", { topic, wanted: on });
  if (error) throw new Error(error.message);
}

/** Whether we may follow a suggested club through to a visit. Null when they've never been asked. */
export async function getUsageChoice(): Promise<boolean | null> {
  const { data, error } = await supabase.from("usage_choices").select("follow").maybeSingle();
  if (error) throw new Error(error.message);
  return data?.follow ?? null;
}
export async function setUsageChoice(on: boolean): Promise<void> {
  const { error } = await supabase.rpc("set_usage_choice", { wanted: on });
  if (error) throw new Error(error.message);
}

/** "December" for a month's first day. */
export const monthName = (month: string, style: "long" | "short" = "long") =>
  new Date(`${month}T12:00:00Z`).toLocaleDateString("en-GB", { month: style, timeZone: "Europe/London" });

/* ---------- player profiles ---------- */

export type ProfileRel = "me" | "friend" | "outgoing" | "incoming" | "none" | "blocked";
export type ProfileEvent = { kind: "club" | "quest" | "crown"; title: string; slug: string; at: string };
export type PlayerPage = {
  handle: string;
  name: string | null;
  area: string | null;
  rel: ProfileRel;
  private: boolean;
  head: string | null;
  full?: string | null;
  level?: number;
  pro?: boolean;
  homeClub?: string | null;
  stats?: { clubs: number; visits: number; quest_coins: number; streak: number; crowns: number; town_rank: number | null };
  showcase?: { slug: string; name: string; tier: "bronze" | "silver" | "gold" | null }[];
  common?: number;
  /** [mine, theirs] */
  headToHead?: { clubs: [number, number]; month: [number, number]; crowns: [number, number]; theirs_only: number };
  recent?: ProfileEvent[];
  clubs?: { slug: string; name: string; tier: "bronze" | "silver" | "gold" }[];
};

/** A hunter's profile as the signed-in player may see it: friend, stranger or private (null if not found). */
export async function getPlayerPage(handle: string): Promise<PlayerPage | null> {
  const { data, error } = await supabase.rpc("player_profile", { profile_handle: handle });
  if (error) throw new Error("Couldn't load this Hunter. Try again.");
  if (!data) return null;
  const r = data as Record<string, unknown>;
  const uri = (p: unknown) =>
    typeof p === "string" && p ? `${env.supabaseUrl}/storage/v1/object/public/avatars/${p.split("/").map(encodeURIComponent).join("/")}` : null;
  return {
    handle: r.handle as string,
    name: (r.name as string | null) ?? null,
    area: (r.area as string | null) ?? null,
    rel: r.rel as ProfileRel,
    private: Boolean(r.private),
    head: uri(r.head_path),
    full: uri(r.full_path),
    level: r.level as number | undefined,
    pro: r.pro as boolean | undefined,
    homeClub: (r.home_club as string | null | undefined) ?? null,
    stats: r.stats as PlayerPage["stats"],
    showcase: r.showcase as PlayerPage["showcase"],
    common: r.common as number | undefined,
    headToHead: r.head_to_head as PlayerPage["headToHead"],
    recent: r.recent as ProfileEvent[] | undefined,
    clubs: r.clubs as PlayerPage["clubs"],
  };
}

/** Reports a public profile to the moderators. */
export async function reportProfile(handle: string, reason: "spam" | "offensive" | "fake" | "personal_info" | "other"): Promise<string> {
  const { data, error } = await supabase.rpc("report_content", { target: "profile", reason, profile_handle: handle });
  if (error) return "Couldn't send that. Try again.";
  return data === "already_reported" ? "You've already reported this Hunter." : "Thanks. Our moderators will take a look.";
}
