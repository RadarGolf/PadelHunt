/** Crew tables, fixtures between crews, and Rivals. */
import { ask, person, standing, type Figure, type Player, type RawFull, type RawPerson } from "./people";
import type { Sets } from "./league-words";
import { supabase } from "./supabase";

export type Season = { starts: string; ends: string; name: string; last_day: boolean };
type Tally = { rank: number; w: number; d: number; l: number; pts: number };
export type TableRow = Figure & Tally;
export type CrewMatch = {
  id: number;
  day: string;
  club: { slug: string; name: string };
  us: Player[];
  them: Player[];
  /** [ours, theirs] for each set. */
  sets: Sets;
  finished: boolean;
  result: "won" | "lost" | "draw";
  added_by: string | null;
  mine: boolean;
  counts: boolean;
  my_turn: boolean;
};
export type LastGame = { day: string; slug: string; club: string; players: Player[] };
export type CrewTable = {
  crew: string;
  season: Season;
  played: number;
  rows: TableRow[];
  toAnswer: CrewMatch[];
  recent: CrewMatch[];
  lastGame: LastGame | null;
  ended: (Season & { rows: TableRow[] }) | null;
};

type RawRow = RawFull & Tally;
type RawMatch = Omit<CrewMatch, "us" | "them"> & { us: RawPerson[]; them: RawPerson[] };
const row = (r: RawRow): TableRow => ({ ...standing(r), rank: r.rank, w: r.w, d: r.d, l: r.l, pts: r.pts });
// You're always named first in your own pair.
const pair = (p: RawPerson[]) => p.map(person).sort((a, b) => Number(b.me) - Number(a.me));
const match = (m: RawMatch): CrewMatch => ({ ...m, us: pair(m.us), them: pair(m.them) });

/** Null when you're not in a crew. */
export async function getCrewTable(): Promise<CrewTable | null> {
  const r = await ask<{
    crew: string;
    season: Season;
    played: number;
    rows: RawRow[];
    to_answer: RawMatch[];
    recent: RawMatch[];
    last_game: (Omit<LastGame, "players"> & { players: RawPerson[] }) | null;
    ended: (Season & { rows: RawRow[] }) | null;
  } | null>(supabase.rpc("crew_table"));
  return (
    r && {
      crew: r.crew,
      season: r.season,
      played: r.played,
      rows: r.rows.map(row),
      toAnswer: r.to_answer.map(match),
      recent: r.recent.map(match),
      lastGame: r.last_game && { ...r.last_game, players: r.last_game.players.map(person) },
      ended: r.ended && { ...r.ended, rows: r.ended.rows.map(row) },
    }
  );
}
export const seasonSeen = (): Promise<void> => ask(supabase.rpc("season_seen"));

export const addCrewScore = (s: { club: string; day: string; partner: string; against: string[]; sets: Sets; finished: boolean }): Promise<string> =>
  ask(supabase.rpc("add_crew_score", { club_slug: s.club, day: s.day, partner: s.partner, against: s.against, sets: s.sets, finished: s.finished }));
/** With no sets it agrees the score as it stands; with sets it sends back the right one. */
export const answerCrewScore = (id: number, sets?: Sets, finished = true): Promise<string> => ask(supabase.rpc("answer_crew_score", { match: id, ...(sets ? { sets } : {}), finished }));
export const dropCrewScore = (id: number): Promise<boolean> => ask(supabase.rpc("drop_crew_score", { match: id }));

/* ---------- fixtures ---------- */

export type CrewCard = { id: number; name: string; hunters: number; town: string | null; people: Figure[] };
export type CourtScore = { /** Our points for this match: 3, 1 or 0. */ us: 3 | 1 | 0; pair: Player[] };
export type FixtureDate = {
  id: number;
  home: boolean;
  startsAt: string | null;
  club: { slug: string; name: string; town: string | null; bookingUrl: string | null; new: boolean } | null;
  players: Player[];
  coming: boolean | null;
  free: number;
  score: CourtScore[] | null;
  points: [number, number] | null;
  counts: boolean;
  agreed: boolean;
  /** Their captain has sent a score for us to check. */
  weAnswer: boolean;
};
export type Fixture = {
  id: string;
  status: "asked" | "on" | "declined" | "off";
  twoDates: boolean;
  courts: number;
  askedAt: string;
  weAsked: boolean;
  ourTurn: boolean;
  captain: boolean;
  datesChanged: boolean;
  us: CrewCard;
  them: CrewCard;
  bothFree: number;
  dates: FixtureDate[];
};
type RawCard = Omit<CrewCard, "people"> & { people: RawFull[] };
type RawFixture = {
  id: string;
  status: Fixture["status"];
  two_dates: boolean;
  courts: number;
  asked_at: string;
  we_asked: boolean;
  our_turn: boolean;
  captain: boolean;
  dates_changed: boolean;
  us: RawCard;
  them: RawCard;
  both_free: number;
  dates: {
    id: number;
    home: boolean;
    starts_at: string | null;
    club: { slug: string; name: string; town: string | null; booking_url: string | null; new: boolean } | null;
    players: RawPerson[];
    coming: boolean | null;
    free: number;
    score: { us: 3 | 1 | 0; pair: RawPerson[] }[] | null;
    points: [number, number] | null;
    counts: boolean;
    agreed: boolean;
    we_answer: boolean;
  }[];
};
const card = (c: RawCard): CrewCard => ({ ...c, people: c.people.map(standing) });
const fixture = (f: RawFixture): Fixture => ({
  id: f.id,
  status: f.status,
  twoDates: f.two_dates,
  courts: f.courts,
  askedAt: f.asked_at,
  weAsked: f.we_asked,
  ourTurn: f.our_turn,
  captain: f.captain,
  datesChanged: f.dates_changed,
  us: card(f.us),
  them: card(f.them),
  bothFree: f.both_free,
  dates: f.dates.map((d) => ({
    id: d.id,
    home: d.home,
    startsAt: d.starts_at,
    club: d.club && { slug: d.club.slug, name: d.club.name, town: d.club.town, bookingUrl: d.club.booking_url, new: d.club.new },
    players: d.players.map(person),
    coming: d.coming,
    free: d.free,
    score: d.score && d.score.map((c) => ({ us: c.us, pair: c.pair.map(person) })),
    points: d.points,
    counts: d.counts,
    agreed: d.agreed,
    weAnswer: d.we_answer,
  })),
});

export async function getFixtures(): Promise<{ crew: number | null; captain: boolean; fixtures: Fixture[] }> {
  const r = await ask<{ crew: number | null; captain: boolean | null; fixtures: RawFixture[] }>(supabase.rpc("my_fixtures"));
  return { crew: r.crew, captain: !!r.captain, fixtures: r.fixtures.map(fixture) };
}
export async function getFixture(id: string): Promise<Fixture | null> {
  const r = await ask<RawFixture | null>(supabase.rpc("crew_fixture", { fixture: id }));
  return r && fixture(r);
}
/** A crew to challenge. `known`: a friend is in it, or we've played it before. */
export type CrewFound = CrewCard & { known: boolean };
/** Crews we know first, then the rest with the nearest first. `words` looks in names and towns. */
export const findCrews = async (words: string, at: { lat: number; lng: number } | null): Promise<CrewFound[]> =>
  (await ask<(RawCard & { known: boolean })[]>(supabase.rpc("find_crews", { ...(words.trim() ? { words: words.trim() } : {}), ...(at ?? {}) }))).map((c) => ({ ...card(c), known: c.known }));
export const challengeCrew = (c: { crew: number; twoDates: boolean; courts: number; club: string; startsAt: string }): Promise<{ result: string; id?: string }> =>
  ask(supabase.rpc("challenge_crew", { crew: c.crew, two_dates: c.twoDates, courts: c.courts, club_slug: c.club, starts: c.startsAt }));
export const answerChallenge = (id: string, answer: "accept" | "decline" | "dates", home?: { club?: string; startsAt?: string }, otherStarts?: string): Promise<string> =>
  ask(supabase.rpc("answer_challenge", { fixture: id, answer, ...(home?.club ? { club_slug: home.club } : {}), ...(home?.startsAt ? { starts: home.startsAt } : {}), ...(otherStarts ? { other_starts: otherStarts } : {}) }));
export const cancelFixture = (id: string): Promise<string> => ask(supabase.rpc("cancel_fixture", { fixture: id }));
export const joinFixture = (date: number, coming: boolean): Promise<string> => ask(supabase.rpc("join_fixture", { date_id: date, coming }));
/** Tells the rest of the crew there's room. Answers how many were told. */
export const askCrewToFixture = (date: number): Promise<number> => ask(supabase.rpc("ask_crew_to_fixture", { date_id: date }));
export const scoreFixture = (date: number, courts: { us: 3 | 1 | 0; pair: string[] }[] | null): Promise<string> => ask(supabase.rpc("score_fixture", { date_id: date, ...(courts ? { courts } : {}) }));

export type RivalRow = Tally & { id: number; name: string; us: boolean; face: Player | null };
export type Rivals = { season: Season; captain: boolean; rows: RivalRow[]; heads: { crew: CrewCard; us: number; them: number }[]; coming: number; toAnswer: number };
export async function getRivals(): Promise<Rivals | null> {
  const r = await ask<{
    season: Season;
    captain: boolean | null;
    rows: (Omit<RivalRow, "face"> & { face: RawPerson | null })[];
    heads: { crew: RawCard; us: number; them: number }[];
    coming: number;
    to_answer: number;
  } | null>(supabase.rpc("rivals_table"));
  return r && { season: r.season, captain: !!r.captain, rows: r.rows.map((x) => ({ ...x, face: x.face && person(x.face) })), heads: r.heads.map((h) => ({ ...h, crew: card(h.crew) })), coming: r.coming, toAnswer: r.to_answer };
}
