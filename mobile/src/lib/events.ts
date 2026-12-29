/** Club events: what's on, who's going, and the places you've taken. */
import { ask, person, type Player, type RawPerson } from "./people";
import { supabase } from "./supabase";
import { court, type Court, type RawCourt } from "./courts";

export type EventKind = "americano" | "social" | "women" | "beginners" | "coaching" | "tournament" | "open_day";
export type Spot = { lat: number; lng: number } | null;

export type ClubEvent = {
  id: string;
  kind: EventKind;
  title: string;
  details: string | null;
  startsAt: string;
  endsAt: string;
  day: string;
  part: "morning" | "afternoon" | "evening";
  level: string;
  adultsOnly: boolean;
  /** Booked on the club's own page, or a list kept here. */
  booking: "link" | "list";
  bookingUrl: string | null;
  price: number | null;
  places: number | null;
  /** Places gone on a list. Null when the club takes the bookings. */
  taken: number | null;
  waiting: number;
  off: boolean;
  offMessage: string | null;
  over: boolean;
  /** A scan counts for it right now, and until when: an hour either side (Sam, 29 Dec). */
  scanOpen: boolean;
  scanUntil: string | null;
  weekly: boolean;
  doubleXp: boolean;
  gold: boolean;
  club: { slug: string; name: string; town: string | null; canScan: boolean };
  metres: number | null;
  bagged: boolean;
  imFree: boolean;
  mine: "going" | "waiting" | "offered" | "out" | "removed" | null;
  offeredUntil: string | null;
  scanned: boolean;
  going: number;
  friends: Player[];
};
export type EventQuest = { slug: string; title: string; to: number; goal: number };

export type RawEvent = {
  id: string;
  kind: EventKind;
  title: string;
  details: string | null;
  starts_at: string;
  ends_at: string;
  day: string;
  part: ClubEvent["part"];
  level: string;
  adults_only: boolean;
  booking: ClubEvent["booking"];
  booking_url: string | null;
  price_pence: number | null;
  places: number | null;
  taken: number | null;
  waiting: number;
  off: boolean;
  off_message: string | null;
  over: boolean;
  scan_open?: boolean;
  scan_until?: string;
  weekly: boolean;
  double_xp: boolean;
  gold: boolean;
  club: { slug: string; name: string; town: string | null; can_scan: boolean };
  metres: number | null;
  bagged: boolean;
  im_free: boolean;
  mine: ClubEvent["mine"];
  offered_until: string | null;
  scanned: boolean;
  going: number;
  friends: RawPerson[];
};

export const event = (e: RawEvent): ClubEvent => ({
  id: e.id,
  kind: e.kind,
  title: e.title,
  details: e.details,
  startsAt: e.starts_at,
  endsAt: e.ends_at,
  day: e.day,
  part: e.part,
  level: e.level,
  adultsOnly: e.adults_only,
  booking: e.booking,
  bookingUrl: e.booking_url,
  price: e.booking === "list" ? 0 : e.price_pence,
  places: e.places,
  taken: e.taken,
  waiting: e.waiting,
  off: e.off,
  offMessage: e.off_message,
  over: e.over,
  scanOpen: !!e.scan_open,
  scanUntil: e.scan_until ?? null,
  weekly: e.weekly,
  doubleXp: e.double_xp,
  gold: e.gold,
  club: { slug: e.club.slug, name: e.club.name, town: e.club.town, canScan: e.club.can_scan },
  metres: e.metres,
  bagged: e.bagged,
  imFree: e.im_free,
  mine: e.mine,
  offeredUntil: e.offered_until,
  scanned: e.scanned,
  going: e.going,
  friends: e.friends.map(person),
});

const from = (at: Spot) => (at ? { lat: at.lat, lng: at.lng } : {});

export async function getEvent(id: string, at: Spot): Promise<(ClubEvent & { quest: EventQuest | null }) | null> {
  const r = await ask<(RawEvent & { quest: EventQuest | null }) | null>(supabase.rpc("event_detail", { event: id, ...from(at) }));
  return r && { ...event(r), quest: r.quest };
}

export async function getWhatsOn(at: Spot, find = ""): Promise<{ placed: boolean; interests: EventKind[]; events: ClubEvent[] }> {
  const r = await ask<{ placed: boolean; interests: EventKind[]; events: RawEvent[] }>(supabase.rpc("whats_on", { ...from(at), ...(find ? { find } : {}) }));
  return { ...r, events: r.events.map(event) };
}

export async function getClubWhatsOn(slug: string): Promise<{ following: boolean; events: ClubEvent[]; courts: Court[] } | null> {
  const r = await ask<{ following: boolean; events: RawEvent[]; courts: RawCourt[] } | null>(supabase.rpc("club_whats_on", { club_slug: slug }));
  return r && { following: r.following, events: r.events.map(event), courts: r.courts.map(court) };
}

export const followClub = (slug: string, following: boolean): Promise<boolean> => ask(supabase.rpc("follow_club", { club_slug: slug, following }));
/** Tell me when a club near me adds one of these. Answers "on", "off" or "no_place". */
export const setInterest = (kind: EventKind, wanted: boolean, at: Spot): Promise<string> => ask(supabase.rpc("set_event_interest", { event_kind: kind, wanted, ...from(at) }));

export const joinEvent = (id: string, name: string, adult: boolean): Promise<string> => ask(supabase.rpc("join_event", { event: id, first_name: name, over_18: adult }));
export const leaveEvent = (id: string): Promise<boolean> => ask(supabase.rpc("leave_event", { event: id }));
/** For events booked on the club's page, only the player knows whether they booked. */
export const sayBooked = (id: string, booked: boolean): Promise<string> => ask(supabase.rpc("say_booked", { event: id, booked }));
export const tapEvent = (id: string) => ask(supabase.rpc("tap_event", { event: id })).catch(() => {});
/** How many people were told. */
export const inviteToEvent = (id: string, handles: string[], wholeCrew = false): Promise<number> => ask(supabase.rpc("invite_to_event", { event: id, handles, whole_crew: wholeCrew }));
