import type { Pin } from "@/lib/data";

export type Region = { latitude: number; longitude: number; latitudeDelta: number; longitudeDelta: number };

/** Someone is playing here soon: you (the day and time) or a friend (their face). */
export type PinNote = { kind: "game"; day: string; time: string } | { kind: "friend"; handle: string; head: string | null };

export type ClubMapProps = {
  pins: Pin[];
  collected: Set<number>;
  /** The coin the player holds at each club. */
  tiers: Map<number, "bronze" | "silver" | "gold">;
  /** Clubs with a game coming up, by club id. */
  notes?: Map<number, PinNote>;
  selected: number | null;
  onSelect: (pin: Pin | null) => void;
  focus: Region | null; // when this changes, the map flies there
  onRegion?: (r: Region) => void;
  bottomInset: number;
  showUser: boolean;
};

export const UK: Region = { latitude: 54.3, longitude: -2.5, latitudeDelta: 9.5, longitudeDelta: 9.5 };

export type PinKind = "bagged" | "gold" | "partner" | "other";
export const pinKind = (p: Pin, collected: Set<number>): PinKind =>
  collected.has(p.id) ? "bagged" : !p.partner ? "other" : p.plan === "gold" ? "gold" : "partner";

/** Pins worth drawing in view: partner and bagged clubs first, capped so the map stays smooth. */
export function visiblePins(pins: Pin[], r: Region, collected: Set<number>, selected: number | null, notes?: Map<number, PinNote>, cap = 140) {
  const latMin = r.latitude - r.latitudeDelta * 0.6;
  const latMax = r.latitude + r.latitudeDelta * 0.6;
  const lngMin = r.longitude - r.longitudeDelta * 0.6;
  const lngMax = r.longitude + r.longitudeDelta * 0.6;
  const inView = pins.filter((p) => p.lat >= latMin && p.lat <= latMax && p.lng >= lngMin && p.lng <= lngMax);
  const rank = (p: Pin) => (p.id === selected || notes?.has(p.id) ? 0 : collected.has(p.id) ? 1 : p.partner ? 2 : 3);
  inView.sort((a, b) => rank(a) - rank(b));
  // Zoomed far out: only partner/bagged clubs, so the UK view isn't a solid smear.
  const far = r.latitudeDelta > 3;
  return (far ? inView.filter((p) => rank(p) < 3) : inView).slice(0, cap);
}
