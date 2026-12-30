/** Everything Home, the calendar and crews read from the server. */
import { matches, people, type Match, type SeasonCard } from "./compete";
import type { FeedItem } from "./data";
import { event, type ClubEvent, type RawEvent } from "./events";
import { ask, person, standing, type Player, type RawFull, type RawPerson } from "./people";
import type { Forecast } from "./plan-words";
import { supabase } from "./supabase";

export type { Player } from "./people";
export type { Forecast, ForecastQuest } from "./plan-words";

type Metal = "bronze" | "silver" | "gold";
export type CoinStyle = "metal" | "glass" | "trophy";

export type GamePlayer = Player & { status: "in" | "interested" | "invited" | "out"; host: boolean; /** They say they've booked their spot. */ booked: boolean; /** They scanned in at this club that day. */ scanned: boolean };

export type Game = {
  id: string;
  day: string;
  /** Null for a friend's game: friends see the day, never the time. */
  startsAt: string | null;
  club: { slug: string; name: string; town: string | null; canScan: boolean };
  host: Player;
  isHost: boolean;
  myStatus: GamePlayer["status"] | null;
  spotsLeft: number;
  players: GamePlayer[];
  /** False for a friend's game you're not in: no time, no names. */
  full: boolean;
  cancelled: boolean;
  spots: number;
  note: string | null;
  bookingUrl: string | null;
  linkCode: string | null;
  friendsCanSee: boolean;
  /** People who came by the shared link, without the app. */
  guests: Guest[];
  /** The Crew Match it became. */
  matchId: string | null;
};
export type Guest = { id: number; name: string; booked: boolean; hasSpot: boolean };
export type DayScan = { day: string; slug: string; name: string; new: boolean };
export type Calendar = { games: Game[]; scans: DayScan[]; events: ClubEvent[]; /** Crew Matches with a time: mine, and my Crew’s. */ matches: Match[] };

export type NextQuest = {
  slug: string;
  title: string;
  description: string | null;
  progress: number;
  goal: number;
  tier: Metal | null;
  tierTargets: number[] | null;
  xp: number | null;
};
export type HomeFeed = {
  today: string;
  /** Weeks in a row with a scan. */
  streak: number;
  clubs: number;
  unread: number;
  coins: number;
  nextGame: (Game & { forecast: Forecast | null }) | null;
  nextMatch: Match | null;
  /** Played, scanned in, and still without a score. */
  toScore: Match | null;
  /** Null until the first Season starts. */
  season: SeasonCard | null;
  week: Calendar;
  nextQuest: NextQuest | null;
  crew: { name: string; streak: number; members: Player[] } | null;
  latest: FeedItem[];
};

type RawGame = {
  id: string;
  day: string;
  starts_at: string | null;
  club: { slug: string; name: string; town: string | null; can_scan: boolean };
  host: RawPerson;
  is_host: boolean;
  my_status: GamePlayer["status"] | null;
  spots_left: number;
  players?: (RawPerson & { status: GamePlayer["status"]; host: boolean; booked: boolean; scanned?: boolean })[];
  full?: boolean;
  cancelled?: boolean;
  spots?: number;
  note?: string | null;
  booking_url?: string | null;
  link_code?: string | null;
  friends_can_see?: boolean;
  guests?: { id: number; name: string; booked: boolean; has_spot: boolean }[];
  match_id?: string | null;
};
type RawCalendar = { games: RawGame[]; scans: DayScan[]; events?: RawEvent[]; matches?: unknown };

const game = (g: RawGame): Game => ({
  id: g.id,
  day: g.day,
  startsAt: g.starts_at,
  club: { slug: g.club.slug, name: g.club.name, town: g.club.town, canScan: g.club.can_scan },
  host: { ...person(g.host), me: g.is_host },
  isHost: g.is_host,
  myStatus: g.my_status,
  spotsLeft: g.spots_left,
  players: (g.players ?? []).map((p) => ({ ...person(p), status: p.status, host: p.host, booked: !!p.booked, scanned: !!p.scanned })),
  full: !!g.full,
  cancelled: !!g.cancelled,
  spots: g.spots ?? 0,
  note: g.note ?? null,
  bookingUrl: g.booking_url ?? null,
  linkCode: g.link_code ?? null,
  friendsCanSee: !!g.friends_can_see,
  guests: (g.guests ?? []).map((x) => ({ id: x.id, name: x.name, booked: x.booked, hasSpot: x.has_spot })),
  matchId: g.match_id ?? null,
});
const calendar = (c: RawCalendar): Calendar => ({ games: c.games.map(game), scans: c.scans, events: (c.events ?? []).map(event), matches: matches(c.matches) });

/* ---------- home and calendar ---------- */

export async function getHome(): Promise<HomeFeed> {
  const r = await ask<{
    today: string;
    streak: number;
    clubs: number;
    unread: number;
    coins: number;
    next_match: unknown;
    to_score: unknown;
    season: unknown;
    next_game: (RawGame & { forecast: Forecast | null }) | null;
    week: RawCalendar;
    next_quest: { slug: string; title: string; description: string | null; progress: number; goal: number; tier: Metal | null; tier_targets: number[] | null; xp: number | null } | null;
    crew: { name: string; streak: number; members: RawPerson[] } | null;
    latest: FeedItem[] | null;
  }>(supabase.rpc("home_feed"));
  return {
    today: r.today,
    streak: r.streak,
    clubs: r.clubs,
    unread: r.unread,
    coins: r.coins,
    nextMatch: matches([r.next_match])[0] ?? null,
    toScore: matches([r.to_score])[0] ?? null,
    season: people<SeasonCard | null>(r.season),
    nextGame: r.next_game && { ...game(r.next_game), forecast: r.next_game.forecast },
    week: calendar(r.week),
    nextQuest: r.next_quest && { ...r.next_quest, tierTargets: r.next_quest.tier_targets },
    crew: r.crew && { ...r.crew, members: r.crew.members.map(person) },
    latest: r.latest ?? [],
  };
}

export const getCalendar = async (from: string, to: string): Promise<Calendar> => calendar(await ask<RawCalendar>(supabase.rpc("my_calendar", { from_day: from, to_day: to })));

export const getForecast = (slug: string, at?: string): Promise<Forecast | null> => ask(supabase.rpc("quest_forecast", at ? { club_slug: slug, play_at: at } : { club_slug: slug }));

/** The same for up to 15 clubs at once, by slug. Clubs you can't scan at are left out. */
export const getForecasts = (slugs: string[]): Promise<Record<string, Forecast>> => ask(supabase.rpc("quest_forecasts", { club_slugs: slugs }));

/* ---------- games ---------- */

/** One game as this player may see it, or null when it isn't theirs to see. */
export async function getGame(id: string): Promise<Game | null> {
  const g = await ask<RawGame | null>(supabase.rpc("game_detail", { game: id }));
  return g && game(g);
}

export type GamePlan = { club: string; startsAt: string; spots: number; friendsCanSee: boolean; note: string; link: string | null };
type Planned = { result: string; game?: RawGame };

export async function planGame(p: GamePlan, invite: string[]): Promise<{ result: string; id: string | null }> {
  const r = await ask<Planned>(
    supabase.rpc("plan_game", { club_slug: p.club, starts: p.startsAt, player_spots: p.spots, invite, friends_can_see: p.friendsCanSee, game_note: p.note, link: p.link ?? "" }),
  );
  return { result: r.result, id: r.game?.id ?? null };
}

export async function changeGame(id: string, p: GamePlan): Promise<string> {
  const r = await ask<Planned>(
    supabase.rpc("change_game", { game: id, club_slug: p.club, starts: p.startsAt, player_spots: p.spots, friends_can_see: p.friendsCanSee, game_note: p.note, link: p.link ?? "" }),
  );
  return r.result;
}

export const cancelGame = (id: string): Promise<string> => ask(supabase.rpc("cancel_game", { game: id }));
export const inviteToGame = (id: string, handles: string[]): Promise<number> => ask(supabase.rpc("invite_to_game", { game: id, handles }));
/** The host gives someone who's interested a spot, or takes a player off the game. */
export const setGamePlayer = (id: string, handle: string, spot: boolean): Promise<string> => ask(supabase.rpc("set_game_player", { game: id, player_handle: handle, has_spot: spot }));
export const setGameGuest = (guest: number, spot: boolean): Promise<string> => ask(supabase.rpc("set_game_guest", { guest, gets_spot: spot }));
export const removeGuest = (guest: number): Promise<boolean> => ask(supabase.rpc("remove_game_guest", { guest }));

/** Opens a shared link while signed in, which puts you on the host's list as interested. */
export async function openGameLink(code: string): Promise<{ result: string; id: string | null }> {
  const r = await ask<Planned>(supabase.rpc("open_game_link", { code }));
  return { result: r.result, id: r.game?.id ?? null };
}

/** Answers a game. The server says what actually happened: a full game answers "full". */
export const answerGame = (id: string, answer: "in" | "interested" | "booked" | "out"): Promise<string> => ask(supabase.rpc("answer_game", { game: id, answer }));

/* ---------- crews ---------- */

export type CrewMember = Player & { captain: boolean; full: string | null; level: number; clubs: number };
export type Crew = {
  id: number;
  name: string;
  isCaptain: boolean;
  max: number;
  streak: number;
  clubs: number;
  members: CrewMember[];
  /** Asked, and yet to answer. */
  invited: (Player & { canCancel: boolean })[];
  /** Friends who left less than a week ago, and the day they can come back. */
  away: { handle: string; backOn: string }[];
};
export type CrewInvite = { crewId: number; name: string; by: string; byName: string | null; max: number; people: (Player & { full: string | null })[] };

type RawCrew = {
  id: number;
  name: string;
  is_captain: boolean;
  max: number;
  streak: number;
  clubs: number;
  members: (RawFull & { captain: boolean; level: number; clubs: number })[];
  invited: (RawPerson & { can_cancel: boolean })[];
  away: { handle: string; back_on: string }[];
};

/** Your crew, and any crews asking you to join. */
export async function getCrews(): Promise<{ crew: Crew | null; invites: CrewInvite[] }> {
  const r = await ask<{ crew: RawCrew | null; invites: { crew_id: number; name: string; by: string; by_name: string | null; max: number; people: RawFull[] | null }[] }>(supabase.rpc("my_crew"));
  const c = r.crew;
  return {
    crew: c && {
      id: c.id,
      name: c.name,
      isCaptain: c.is_captain,
      max: c.max,
      streak: c.streak,
      clubs: c.clubs,
      members: c.members.map((m) => ({ ...standing(m), captain: m.captain, level: m.level, clubs: m.clubs })),
      invited: c.invited.map((p) => ({ ...person(p), canCancel: p.can_cancel })),
      away: c.away.map((a) => ({ handle: a.handle, backOn: a.back_on })),
    },
    invites: r.invites.map((i) => ({ crewId: i.crew_id, name: i.name, by: i.by, byName: i.by_name, max: i.max, people: (i.people ?? []).map(standing) })),
  };
}

export const getCrew = async (): Promise<Crew | null> => (await getCrews()).crew;

/** A friend or crew mate you can invite to something. */
export type FriendPick = Player & { level: number; clubs: number; mate: boolean; otherCrew: boolean };
export async function getFriendPicks(): Promise<FriendPick[]> {
  const rows = await ask<(RawPerson & { level: number; clubs: number; mate: boolean; other_crew: boolean })[]>(supabase.rpc("friend_picks"));
  return rows.map((p) => ({ ...person(p), level: p.level, clubs: p.clubs, mate: p.mate, otherCrew: p.other_crew }));
}

export const inviteToCrew = (handle: string): Promise<string> => ask(supabase.rpc("invite_to_crew", { target_handle: handle }));
export const cancelCrewInvite = (handle: string): Promise<string> => ask(supabase.rpc("cancel_crew_invite", { target_handle: handle }));
/** `swap` leaves the crew you're in to join this one. */
export const answerCrewInvite = (crew: number, accept: boolean, swap = false): Promise<string> => ask(supabase.rpc("respond_crew_invite", { crew, accept, switch: swap }));
export const leaveCrew = (): Promise<string> => ask(supabase.rpc("leave_crew"));
export const removeFromCrew = (handle: string): Promise<string> => ask(supabase.rpc("remove_from_crew", { target_handle: handle }));
export const makeCaptain = (handle: string): Promise<string> => ask(supabase.rpc("make_captain", { target_handle: handle }));
export const reportCrewName = (crew: number): Promise<string> => ask(supabase.rpc("report_crew_name", { crew }));

export type CrewHunter = Player & { scans: number; added: number };
export type CrewQuest = {
  id: number;
  slug: string;
  title: string;
  description: string | null;
  endsAt: string | null;
  proOnly: boolean;
  coinStyle: CoinStyle;
  progress: number;
  goal: number | null;
  completedAt: string | null;
  haveCoin: boolean;
  joinedIn: boolean;
  /** It counts clubs, so it makes sense to say who has added the most. */
  race: boolean;
  hunters: CrewHunter[];
};

export async function getCrewQuests(): Promise<CrewQuest[]> {
  const rows = await ask<
    {
      id: number;
      slug: string;
      title: string;
      description: string | null;
      ends_at: string | null;
      pro_only: boolean;
      coin_style: CoinStyle;
      progress: number;
      goal: number | null;
      completed_at: string | null;
      have_coin: boolean;
      joined_in: boolean;
      rule: { count?: string } | null;
      hunters: (RawPerson & { scans: number; added: number })[];
    }[]
  >(supabase.rpc("my_crew_quests"));
  return rows.map((q) => ({
    id: q.id,
    slug: q.slug,
    title: q.title,
    description: q.description,
    endsAt: q.ends_at,
    proOnly: q.pro_only,
    coinStyle: q.coin_style,
    progress: q.progress,
    goal: q.goal,
    completedAt: q.completed_at,
    haveCoin: q.have_coin,
    joinedIn: q.joined_in,
    race: (q.rule?.count ?? "clubs") === "clubs",
    hunters: q.hunters.map((h) => ({ ...person(h), scans: h.scans, added: h.added })),
  }));
}

export type CrewClub = { slug: string; name: string; town: string | null; metres: number; need: number; been: string[] };

/** Clubs near a point that most of the crew still needs, or (with `bagged`) every club the crew has between them. */
export const getCrewClubs = (at: { lat: number; lng: number }, opts: { radius?: number; rows?: number; bagged?: boolean } = {}): Promise<CrewClub[]> =>
  ask(supabase.rpc("crew_club_picks", { lat: at.lat, lng: at.lng, radius_m: opts.radius ?? 80_000, max_rows: opts.rows ?? 20, only_bagged: opts.bagged ?? false }));

/** Starts a crew with this name, or renames the one you captain. Returns the server's word for what happened. */
export const saveCrewName = (name: string, starting: boolean): Promise<string> =>
  starting ? ask(supabase.rpc("create_crew", { crew_name: name })) : ask(supabase.rpc("rename_crew", { crew_name: name }));
