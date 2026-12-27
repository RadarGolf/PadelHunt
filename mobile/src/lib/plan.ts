/** Everything Home, the calendar and crews read from the server. */
import { avatarUri } from "./character";
import type { FeedItem } from "./data";
import type { Forecast } from "./plan-words";
import { supabase } from "./supabase";

export type { Forecast, ForecastQuest } from "./plan-words";

type Metal = "bronze" | "silver" | "gold";
export type CoinStyle = "metal" | "glass" | "trophy";

/** Someone in a game or a crew. `head` is a full address, ready to show. */
export type Player = { handle: string; name: string | null; me: boolean; head: string | null };
export type GamePlayer = Player & { status: "in" | "interested" | "invited" | "out"; host: boolean };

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
};
export type DayScan = { day: string; slug: string; name: string; new: boolean };
export type Calendar = { games: Game[]; scans: DayScan[] };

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
  clubs: number;
  unread: number;
  nextGame: (Game & { forecast: Forecast | null }) | null;
  week: Calendar;
  nextQuest: NextQuest | null;
  crew: { name: string; streak: number; members: Player[] } | null;
  latest: FeedItem[];
};

type RawPerson = { handle: string; name?: string | null; me?: boolean; head_path?: string | null };
type RawGame = {
  id: string;
  day: string;
  starts_at: string | null;
  club: { slug: string; name: string; town: string | null; can_scan: boolean };
  host: RawPerson;
  is_host: boolean;
  my_status: GamePlayer["status"] | null;
  spots_left: number;
  players?: (RawPerson & { status: GamePlayer["status"]; host: boolean })[];
};
type RawCalendar = { games: RawGame[]; scans: DayScan[] };

const person = (p: RawPerson): Player => ({ handle: p.handle, name: p.name ?? null, me: !!p.me, head: p.head_path ? avatarUri(p.head_path) : null });
const game = (g: RawGame): Game => ({
  id: g.id,
  day: g.day,
  startsAt: g.starts_at,
  club: { slug: g.club.slug, name: g.club.name, town: g.club.town, canScan: g.club.can_scan },
  host: { ...person(g.host), me: g.is_host },
  isHost: g.is_host,
  myStatus: g.my_status,
  spotsLeft: g.spots_left,
  players: (g.players ?? []).map((p) => ({ ...person(p), status: p.status, host: p.host })),
});
const calendar = (c: RawCalendar): Calendar => ({ games: c.games.map(game), scans: c.scans });

async function ask<T>(call: PromiseLike<{ data: unknown; error: { message: string } | null }>): Promise<T> {
  const { data, error } = await call;
  if (error) throw new Error(error.message);
  return data as T;
}

/* ---------- home and calendar ---------- */

export async function getHome(): Promise<HomeFeed> {
  const r = await ask<{
    today: string;
    clubs: number;
    unread: number;
    next_game: (RawGame & { forecast: Forecast | null }) | null;
    week: RawCalendar;
    next_quest: { slug: string; title: string; description: string | null; progress: number; goal: number; tier: Metal | null; tier_targets: number[] | null; xp: number | null } | null;
    crew: { name: string; streak: number; members: RawPerson[] } | null;
    latest: FeedItem[] | null;
  }>(supabase.rpc("home_feed"));
  return {
    today: r.today,
    clubs: r.clubs,
    unread: r.unread,
    nextGame: r.next_game && { ...game(r.next_game), forecast: r.next_game.forecast },
    week: calendar(r.week),
    nextQuest: r.next_quest && { ...r.next_quest, tierTargets: r.next_quest.tier_targets },
    crew: r.crew && { ...r.crew, members: r.crew.members.map(person) },
    latest: r.latest ?? [],
  };
}

export const getCalendar = async (from: string, to: string): Promise<Calendar> => calendar(await ask<RawCalendar>(supabase.rpc("my_calendar", { from_day: from, to_day: to })));

export const getForecast = (slug: string, at?: string): Promise<Forecast | null> => ask(supabase.rpc("quest_forecast", at ? { club_slug: slug, play_at: at } : { club_slug: slug }));

/** Answers a game. The server says what actually happened: a full game answers "full". */
export const answerGame = (id: string, answer: "in" | "interested" | "out"): Promise<string> => ask(supabase.rpc("answer_game", { game: id, answer }));

/* ---------- crews ---------- */

export type CrewMember = Player & { captain: boolean; full: string | null; level: number; clubs: number };
export type Crew = { id: number; name: string; isCaptain: boolean; max: number; streak: number; clubs: number; members: CrewMember[] };

export async function getCrew(): Promise<Crew | null> {
  const r = await ask<{
    crew: { id: number; name: string; is_captain: boolean; max: number; streak: number; clubs: number; members: (RawPerson & { captain: boolean; full_path: string | null; level: number; clubs: number })[] } | null;
  }>(supabase.rpc("my_crew"));
  const c = r.crew;
  return (
    c && {
      id: c.id,
      name: c.name,
      isCaptain: c.is_captain,
      max: c.max,
      streak: c.streak,
      clubs: c.clubs,
      members: c.members.map((m) => ({ ...person(m), captain: m.captain, full: m.full_path ? avatarUri(m.full_path) : null, level: m.level, clubs: m.clubs })),
    }
  );
}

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
