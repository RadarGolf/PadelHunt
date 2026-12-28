import type { EventKind } from "@/lib/club-events";

export type EventLine = {
  id: string;
  title: string;
  kind: EventKind;
  starts_at: string;
  ends_at: string;
  status: "live" | "draft" | "off";
  weekly: boolean;
  booking: "link" | "list";
  booking_url: string | null;
  price_pence: number | null;
  places: number | null;
  taps: number;
  taken: number;
  double_xp: boolean;
  going: number;
  first_visits: number;
};
export type CourtLine = { id: number; starts_at: string; minutes: number; price_pence: number | null; told: number };
export type ClubCalendar = {
  tier: "inactive" | "basic" | "gold";
  live: number;
  /** Null when there isn't one. */
  limit: number | null;
  booking_url: string | null;
  events: EventLine[];
  courts: CourtLine[];
  /** This week and the three after it. Null when too few are coming to show a total. */
  planned: ({ hunters: number; new: number } | null)[];
  wanted: { kind: EventKind; players: number } | null;
};
export type ClubEvent = EventLine & {
  details: string | null;
  level: string;
  adults_only: boolean;
  over: boolean;
  off_message: string | null;
  waiting: number;
  scanned: number;
  people: { id: number; name: string; state: "going" | "offered" | "waiting"; joined_at: string }[];
};
