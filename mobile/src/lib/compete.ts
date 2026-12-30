/** Crew Matches, Rivals, Seasons, Crew Levels, head-to-heads and City Leagues. */
import { avatarUri } from "./character";
import type { Sets } from "./compete-words";
import { ask, type Figure } from "./people";
import type { Part } from "./when-words";
import { supabase } from "./supabase";

export type { Sets } from "./compete-words";
export type { Figure } from "./people";

/** Everyone in an answer gets a full address for their pictures, wherever they are in it. A hunter who keeps private has no name. */
export function people<T>(x: unknown): T {
  if (Array.isArray(x)) return x.map(people) as T;
  if (!x || typeof x !== "object") return x as T;
  const o = Object.fromEntries(Object.entries(x).map(([k, v]) => [k, people(v)])) as Record<string, unknown>;
  if ("head_path" in o) {
    const { head_path, full_path, ...rest } = o as { head_path: string | null; full_path?: string | null };
    return { ...rest, handle: o.handle ?? "", name: o.name ?? (o.handle ? null : "A Hunter"), me: !!o.me, head: head_path ? avatarUri(head_path) : null, full: full_path ? avatarUri(full_path) : null } as T;
  }
  return o as T;
}
const get = async <T>(call: PromiseLike<{ data: unknown; error: { message: string } | null }>): Promise<T> => people<T>(await ask<unknown>(call));

/* ---------- matches ---------- */

type CrewName = { id: number; name: string };
export type Side = { crew: CrewName; players: (Figure | null)[]; answers: { answer: "in" | "out" | null; guest: boolean; link: boolean }[] };
export type Match = {
  id: string;
  kind: "crew" | "rival" | "league";
  stage: "choosing" | "no_time" | "waiting" | "book" | "ready" | "scan" | "score" | "confirm" | "counted" | "off";
  off_reason: string | null;
  i_play: boolean;
  my_answer: "in" | "out" | null;
  captain: boolean;
  can_pick: boolean;
  us: Side;
  them: Side;
  we_started: boolean;
  started_by: Figure | null;
  i_started: boolean;
  starts_at: string | null;
  suggested_by: Figure | null;
  club: { slug: string; name: string; town: string | null; booking_url: string | null; can_scan: boolean; new: boolean; new_for: number } | null;
  booked: boolean;
  booked_by: Figure | null;
  booking_url: string | null;
  guest_code: string | null;
  scanned_by: Figure | null;
  scanned_at: string | null;
  i_scanned: boolean;
  score_by: string | null;
  /** [ours, theirs] for each set. */
  sets: Sets | null;
  finished: boolean;
  result: "won" | "lost" | "draw" | null;
  scored_by: Figure | null;
  i_scored: boolean;
  can_confirm: boolean;
  game_id: string | null;
  league_id: number | null;
};
export type Matches = Record<"to_confirm" | "to_pick" | "to_answer" | "to_score" | "coming" | "waiting", Match[]>;
/** Matches that came inside another answer, such as the calendar’s. */
export const matches = (x: unknown): Match[] => people<(Match | null)[]>(x ?? []).filter((m): m is Match => !!m);
type R = "w" | "d" | "l";

export const getMatch = (id: string): Promise<Match | null> => get(supabase.rpc("crew_match", { match: id }));
/** A guest who isn't on the app yet: they join from a link. */
export const LINK = "+link";
export const startMatch = (partner: string, against: string[] | null, rival: number | null): Promise<{ result: string; id?: string; code?: string }> =>
  ask(supabase.rpc("start_match", { partner, ...(against ? { against } : {}), ...(rival ? { rival } : {}) }));
export const pickPair = (id: string, pair: string[], side?: "a" | "b"): Promise<string> => ask(supabase.rpc("pick_match_pair", { match: id, pair, ...(side ? { side } : {}) }));
export const swapPartner = (id: string, partner: string): Promise<string> => ask(supabase.rpc("swap_match_partner", { match: id, partner }));
export type CrewPlayer = Figure & { captain: boolean; /** The next day they've said they're free. */ free: string | null };
export const getPlayers = (crew: number): Promise<CrewPlayer[]> => get(supabase.rpc("rival_players", { crew }));
export type Free = { day: string; part: Part };
export const getMatchFree = (id: string): Promise<{ all: Free[]; ours: Free[]; unsaid: Figure[] } | null> => get(supabase.rpc("match_free", { match: id }));
export const suggestTime = (id: string, club: string, starts: string): Promise<string> => ask(supabase.rpc("suggest_match_time", { match: id, club_slug: club, starts }));
export const answerMatch = (id: string, yes: boolean): Promise<string> => ask(supabase.rpc("answer_match", { match: id, yes }));
export const nudgeMatch = (id: string): Promise<string> => ask(supabase.rpc("nudge_match", { match: id }));
export const callOff = (id: string): Promise<string> => ask(supabase.rpc("call_off_match", { match: id }));
export const bookMatch = (id: string, link: string | null): Promise<string> => ask(supabase.rpc("book_match", { match: id, ...(link ? { link } : {}) }));
export const scoreMatch = (id: string, sets: Sets, finished: boolean): Promise<string> => ask(supabase.rpc("score_match", { match: id, sets, finished }));
/** With no sets it confirms the score as it stands; with sets it sends back the right one. */
export const answerScore = (id: string, sets?: Sets, finished = true): Promise<string> => ask(supabase.rpc("answer_match_score", { match: id, ...(sets ? { sets } : {}), finished }));
export const notPlayed = (id: string): Promise<string> => ask(supabase.rpc("match_not_played", { match: id }));
export const getMatches = (): Promise<Matches> => get(supabase.rpc("my_matches"));

export type Guests = { friends: (Figure & { free: string | null })[]; lately: (Figure & { club: string; day: string })[]; others: Figure[] };
export const findGuests = (words: string): Promise<Guests> => get(supabase.rpc("find_guests", { words }));
export type MatchLink = { by: string; crew: string; head: string | null; open: boolean };
export const getMatchLink = (code: string): Promise<MatchLink | null> => get(supabase.rpc("match_link", { code }));
export const joinMatch = (code: string): Promise<{ result: string; id?: string }> => ask(supabase.rpc("join_match", { code }));

export type Offer = { kind: "crew" | "rival"; rival_name: string | null; guests: Figure[] };
export const getOffer = (game: string): Promise<Offer | null> => get(supabase.rpc("match_offer", { game }));
export const matchFromGame = (game: string): Promise<{ result: string; id?: string }> => ask(supabase.rpc("match_from_game", { game }));

/* ---------- tables ---------- */

export type Season = { starts: string; ends: string; name: string; last_day: boolean };
export type Form = { r: R; counts: boolean }[];
export type BoardRow = Figure & { ours: boolean; rank: number; pts: number; played: number; form: Form };
export type CrewBoard = { crew: CrewName; season: Season | null; played: number; rows: BoardRow[]; recent: Match[]; ended: (Season & { rows: BoardRow[] }) | null };
export const getCrewBoard = (): Promise<CrewBoard | null> => get(supabase.rpc("crew_board"));
export const crewSeasonSeen = (): Promise<void> => ask(supabase.rpc("season_seen"));

export type Banner = string | null;
export type CrewCard = { id: number; name: string; level: number; initials: string; banner: Banner; hunters: number; town: string | null; people: Figure[] };
export type Rival = { crew: CrewCard; ours: number; theirs: number; played: number; next: string | null };
export const getRivals = (): Promise<Rival[]> => get(supabase.rpc("my_rivals"));
export type RivalBoard = { season: Season | null; us: CrewCard; them: CrewCard; ours: number; theirs: number; played: number; form: Form; rows: BoardRow[]; next: Match | null; recent: Match[] };
export const getRivalBoard = (crew: number): Promise<RivalBoard | null> => get(supabase.rpc("rival_board", { crew }));
/** `known`: a friend is in it, or we've played it before. */
export type CrewFound = CrewCard & { known: boolean };
export const findCrews = (words: string, at: { lat: number; lng: number } | null): Promise<CrewFound[]> => get(supabase.rpc("find_crews", { ...(words.trim() ? { words: words.trim() } : {}), ...(at ?? {}) }));

/* ---------- Compete ---------- */

export type SeasonCard = { points: number; area: string | null; rank: number | null; private: boolean; ahead: (Figure & { by: number }) | null; behind: (Figure & { by: number }) | null };
export type Compete = {
  /** Null until the first Season starts. */
  season: SeasonCard | null;
  intro_seen: boolean;
  ending: boolean;
  coins: number;
  allowed: boolean;
  crew_invites: number;
  crew: CrewCard | null;
  board: { played: number; rank: number | null; pts: number; level: boolean; lead: number | null; behind: number | null } | null;
  rivals: { count: number; ahead: number } | null;
  matches: Matches;
  league: { id: number; city: string; status: "open" | "on" | "done"; need: number; entered: number; in: boolean; rank: number | null; pts: number | null } | null;
};
export const getCompete = (): Promise<Compete> => get(supabase.rpc("compete_home"));

/* ---------- Seasons ---------- */

export type SeasonRow = Figure & { points: number; clubs: number; rank: number | null };
export type SeasonBoard = {
  scope: "county" | "app";
  season: Season;
  needs_home?: boolean;
  weeks_left: number;
  area: string | null;
  with: string[];
  players: number;
  rows: SeasonRow[];
  countries: number;
  me: SeasonRow | null;
  private: boolean;
  shop_coins: number[];
  prizes: boolean;
};
export const getSeasonBoard = (scope: "county" | "app"): Promise<SeasonBoard | null> => get(supabase.rpc("season_board", { scope }));
export type MySeason = {
  season: Season;
  resets: string;
  points: number;
  clubs: number;
  abroad: { country: string; clubs: number; points: number }[];
  new: { clubs: number; points: number };
  again: { scans: number; points: number };
  coins: number[];
  county: { name: string; rank: number | null } | null;
  app_rank: number | null;
  private: boolean;
  prizes: boolean;
  intro_seen: boolean;
};
export const getMySeason = (): Promise<MySeason | null> => get(supabase.rpc("my_season"));
export const introSeen = (): Promise<void> => ask(supabase.rpc("season_intro_seen"));
export type SeasonEnding = Season & { year: number; points: number; clubs: number; county: string | null; county_rank: number | null; app_rank: number | null; shop_coins: number; trophy: "gold" | "silver" | "bronze" | null; season_coins: number };
export const getSeasonEnding = (onlyNew: boolean): Promise<SeasonEnding | null> => get(supabase.rpc("season_ending", { only_new: onlyNew }));
export const seasonEndingSeen = (): Promise<void> => ask(supabase.rpc("season_ending_seen"));
export type SeasonCoin = { id: number; kind: "points" | "county" | "league"; value: number | null; title: string; tier: "gold" | "silver" | "bronze" | null; season: string; won_at: string };
export const getSeasonCoins = (handle?: string): Promise<SeasonCoin[]> => get(supabase.rpc("season_coins_of", handle ? { profile_handle: handle } : {}));

/* ---------- Crew Levels ---------- */

export type CrewLevel = { level: number; xp: number; from: number; next_xp: number | null; to_go: number | null; next_unlock: string | null; initials: string; banner: Banner; banners: string[]; earns: { quest: number; rival: number; new_club: number; together: number }; captain: boolean };
export const getCrewLevel = (): Promise<CrewLevel | null> => get(supabase.rpc("my_crew_level"));
/** The captain only: what the Crew badge says. */
export const setInitials = (letters: string): Promise<string> => ask(supabase.rpc("set_crew_initials", { letters }));
export const setBanner = (colour: string | null): Promise<string> => ask(supabase.rpc("set_crew_banner", { colour: colour as string }));

/* ---------- normal games, and head-to-heads ---------- */

type Tally = { w: number; d: number; l: number };
export type GameAfter = {
  match_id: string | null;
  score: { us: Figure[]; them: Figure[]; sets: Sets; finished: boolean; result: "won" | "lost" | "draw" } | null;
  others: (Figure & { friend: boolean; asked: boolean; against: Tally; together: number; first: boolean })[];
};
export const getGameAfter = (game: string): Promise<GameAfter | null> => get(supabase.rpc("game_after", { game }));
export const scoreGame = (game: string, partner: string | null, against: string[], sets: Sets, finished: boolean): Promise<string> =>
  ask(supabase.rpc("score_game", { game, partner: partner as string, against, sets, finished }));

type Hunt = { level: number; season: number | null; clubs: number; quests: number; crowns: number };
export type HeadToHead = {
  me: Figure;
  them: Figure & { friend: boolean };
  crew_mate: boolean;
  their_crew: CrewName | null;
  can_challenge: boolean;
  against: Tally & { sets: [number, number]; games: [number, number]; deciders: [number, number]; last: R[] };
  run: { kind: R; n: number } | null;
  latest: { r: R; sets: Sets; finished: boolean; day: string; src: string; ref: string }[];
  together: Tally & { last: R[] };
  hunt: { me: Hunt; them: Hunt; missing: number; clubs: { slug: string; name: string; town: string | null; metres: number | null }[] } | null;
};
export const getHeadToHead = (handle: string, at: { lat: number; lng: number } | null): Promise<HeadToHead | null> => get(supabase.rpc("head_to_head", { player: handle, ...(at ?? {}) }));
type Scorer = (Figure & { pts: number }) | null;
type BestPair = { wins: number; players: Figure[] } | null;
export type CrewHead = Tally & { us: CrewCard; them: CrewCard; last: R[]; sets: [number, number]; clubs: [number, number]; only_us: number; only_them: number; top: [Scorer, Scorer]; pairs: [BestPair, BestPair] };
export const getCrewHead = (crew: number): Promise<CrewHead | null> => get(supabase.rpc("crew_head_to_head", { crew }));
export type CrewRecord = Tally & {
  partner: (Figure & { won: number; played: number }) | null;
  toughest: (Figure & { beat_me: number }) | null;
  mates: (Figure & { against: Tally; together: R[] })[];
};
export const getCrewRecord = (): Promise<CrewRecord | null> => get(supabase.rpc("my_crew_record"));

/* ---------- City Leagues ---------- */

export type League = {
  id: number;
  city: string;
  status: "open" | "on" | "done";
  test: boolean;
  starts_on: string | null;
  ends_on: string | null;
  need: number;
  min_players: number;
  matches_each: number;
  weeks: number;
  us: number | null;
  in: boolean;
  captain: boolean;
  our_players: number;
  crews: CrewCard[];
  played: number;
  total: number;
  rows: (Tally & { crew_id: number; name: string; ours: boolean; pts: number; rank: number })[] | null;
};
/** Null while City Leagues are switched off, or there isn't one for your city. */
export const getLeague = (): Promise<League | null> => get(supabase.rpc("my_league"));
export const getPairsToEnter = (): Promise<Figure[][]> => get(supabase.rpc("league_pairs_to_enter"));
export const enterLeague = (league: number, players: string[]): Promise<string> => ask(supabase.rpc("enter_league", { league, players }));
export const leaveLeague = (league: number): Promise<string> => ask(supabase.rpc("leave_league", { league }));
export type LeagueMatches = { id: number; ends_on: string; captain: boolean; mine: Match[]; crew: Match[]; pairs: { id: number; players: Figure[] }[] | null };
export const getLeagueMatches = (): Promise<LeagueMatches | null> => get(supabase.rpc("league_matches"));
export const changePair = (pair: number, players: string[]): Promise<string> => ask(supabase.rpc("change_league_pair", { pair, players }));
