/** Free days, last-minute courts and quest plans: everything that turns "when can you play" into a game. */
import { ask, person, type Player, type RawPerson } from "./people";
import type { Part } from "./when-words";
import { supabase } from "./supabase";

type At = { lat: number; lng: number } | null;
const from = (at: At) => (at ? { lat: at.lat, lng: at.lng } : {});

/* ---------- free days ---------- */

export type Slot = { day: string; part: Part };
export type FreeDays = {
  today: string;
  /** The same days every week. */
  weekly: boolean;
  slots: Slot[];
  games: (Slot & { id: string })[];
  /** The best time enough of you are free, or null. You're in `people`. */
  match: (Slot & { starts_at: string; people: Player[] }) | null;
};

export async function getFreeDays(): Promise<FreeDays> {
  const r = await ask<Omit<FreeDays, "match"> & { match: (Slot & { starts_at: string; people: RawPerson[] }) | null }>(supabase.rpc("my_free_days"));
  return { ...r, match: r.match && { ...r.match, people: r.match.people.map(person) } };
}
export const saveFreeDays = (slots: Slot[], weekly: boolean): Promise<number> => ask(supabase.rpc("save_free_days", { slots, weekly }));

/* ---------- last-minute courts ---------- */

export type Court = {
  id: number;
  startsAt: string;
  minutes: number;
  price: number | null;
  bookingUrl: string;
  gone: boolean;
  club: { slug: string; name: string; town: string | null; canScan: boolean };
  /** Null when the club has both, or hasn't said. */
  indoor: boolean | null;
  metres: number | null;
  bagged: boolean;
  imFree: boolean;
  friends: Player[];
};
export type RawCourt = {
  id: number;
  starts_at: string;
  minutes: number;
  price_pence: number | null;
  booking_url: string;
  gone: boolean;
  club: { slug: string; name: string; town: string | null; can_scan: boolean };
  indoor: boolean | null;
  metres: number | null;
  bagged: boolean;
  im_free: boolean;
  friends: RawPerson[];
};
export const court = (c: RawCourt): Court => ({
  id: c.id,
  startsAt: c.starts_at,
  minutes: c.minutes,
  price: c.price_pence,
  bookingUrl: c.booking_url,
  gone: c.gone,
  club: { slug: c.club.slug, name: c.club.name, town: c.club.town, canScan: c.club.can_scan },
  indoor: c.indoor,
  metres: c.metres,
  bagged: c.bagged,
  imFree: c.im_free,
  friends: c.friends.map(person),
});

export async function getCourts(at: At, miles = 25): Promise<{ placed: boolean; courts: Court[] }> {
  const r = await ask<{ placed: boolean; courts: RawCourt[] }>(supabase.rpc("courts_near", { ...from(at), miles }));
  return { placed: r.placed, courts: r.courts.map(court) };
}

export type Asked = Player & { answer: "yes" | "no" | null; at: string };
export type CourtPage = Court & { asked: Asked[]; /** A friend who asked you to play here. */ askedMe: (Player & { answer: "yes" | "no" | null }) | null };
export async function getCourt(id: number, at: At): Promise<CourtPage | null> {
  const r = await ask<(RawCourt & { asked: (RawPerson & { answer: "yes" | "no" | null; at: string })[]; asked_me: (RawPerson & { answer: "yes" | "no" | null }) | null }) | null>(
    supabase.rpc("court_detail", { post: id, ...from(at) }),
  );
  return r && { ...court(r), asked: r.asked.map((a) => ({ ...person(a), answer: a.answer, at: a.at })), askedMe: r.asked_me && { ...person(r.asked_me), answer: r.asked_me.answer } };
}
export const askAboutCourt = (id: number, handles: string[]): Promise<number> => ask(supabase.rpc("ask_about_court", { post: id, handles }));
export const answerCourtAsk = (id: number, yes: boolean): Promise<boolean> => ask(supabase.rpc("answer_court_ask", { post: id, yes }));

export type CourtAlerts = { miles: number; only_free: boolean; only_new: boolean };
export const getCourtAlerts = (): Promise<CourtAlerts | null> => ask(supabase.rpc("my_court_alerts"));
export const setCourtAlerts = (a: CourtAlerts, at: At): Promise<string> => ask(supabase.rpc("set_court_alerts", { ...a, ...from(at) }));
export const stopCourtAlerts = (): Promise<void> => ask(supabase.rpc("stop_court_alerts"));

/* ---------- quest plans ---------- */

export type PlanClub = { slug: string; name: string; town: string | null; metres: number | null; new_club?: boolean; friends_been?: number; first_in_town?: boolean; also?: string | null; finishes?: boolean };
export type Visit = Slot & { game_id: string | null; starts_at: string; friends: Player[]; club: PlanClub };
export type FreeDay = Slot & { starts_at: string; friends: Player[] };
export type QuestPlan =
  | { result: "not_found" | "done" | "no_place" | "no_clubs" | "no_days" }
  | { result: "ok"; from: number; to: number; target: number; step: "bronze" | "silver" | "gold" | null; finish: string | null; miles: number; visits: Visit[]; days: FreeDay[]; clubs: PlanClub[] };

export async function getQuestPlan(slug: string, at: At): Promise<QuestPlan> {
  type Raw<T> = Omit<T, "friends"> & { friends?: RawPerson[] };
  const r = await ask<QuestPlan & { visits?: Raw<Visit>[]; days?: Raw<FreeDay>[] }>(supabase.rpc("quest_plan", { quest_slug: slug, ...from(at) }));
  if (r.result !== "ok") return r;
  const people = <T extends { friends?: RawPerson[] }>(x: T) => ({ ...x, friends: (x.friends ?? []).map(person) });
  return { ...r, visits: (r.visits as Raw<Visit>[]).map(people), days: (r.days as Raw<FreeDay>[]).map(people) };
}
