/**
 * Town and city search: "York" means the place, so the results are every club in and around York,
 * not only clubs with York in their name. Pure functions (no React Native) so they can be tested in Node.
 */

/** [name, lat, lng, population in thousands, nation E/S/W/N, nearest much bigger city or ""] */
export type PlaceRow = [string, number, number, number, string, string];

export type Place = { name: string; lat: number; lng: number; pop: number; nation: string; near: string };

/** A club as place search needs it (a Pin has all of these). */
export type PlaceClub = { id: number; name: string; town: string | null; lat: number; lng: number; partner: boolean };

export type Ranked<T> = { club: T; km: number; scans: number };

const NATION: Record<string, string> = { E: "England", S: "Scotland", W: "Wales", N: "Northern Ireland" };

export const toPlace = (r: PlaceRow): Place => ({ name: r[0], lat: r[1], lng: r[2], pop: r[3], nation: r[4], near: r[5] });

/** Second line under a place in the suggestions, so two Newports can be told apart. */
export const placeHint = (p: Place) => (p.pop < 100 && p.near ? `Near ${p.near}` : NATION[p.nation] ?? "UK");

/** Lower case, no punctuation, "saint" and "st." both become "st". */
export const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[.'’]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/\bsaint\b/g, "st")
    .trim();

/**
 * Places matching what the player typed: names that start with it first, then names with a word
 * that starts with it. Within each, bigger places first (the list is already biggest first).
 */
export function searchPlaces(q: string, rows: PlaceRow[], limit = 4): Place[] {
  const t = norm(q);
  if (t.length < 2) return [];
  const starts: PlaceRow[] = [];
  const words: PlaceRow[] = [];
  for (const r of rows) {
    const n = norm(r[0]);
    if (n === t || n.startsWith(t)) starts.push(r);
    else if (n.includes(` ${t}`)) words.push(r);
    if (starts.length >= limit) break;
  }
  // An exact name beats a bigger place that merely starts the same ("York" before "Yorkshire ...").
  starts.sort((a, b) => Number(norm(b[0]) === t) - Number(norm(a[0]) === t));
  return [...starts, ...words].slice(0, limit).map(toPlace);
}

/** How far around a place to look: further for big cities, as clubs sit on the outskirts. */
export const reachKm = (p: Place) => (p.pop >= 1000 ? 25 : p.pop >= 300 ? 20 : p.pop >= 100 ? 15 : 10);

export function km(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const r = Math.PI / 180;
  const x = (b.lng - a.lng) * r * Math.cos(((a.lat + b.lat) / 2) * r);
  const y = (b.lat - a.lat) * r;
  return Math.sqrt(x * x + y * y) * 6371;
}

/**
 * Clubs for a place, in the order Sam set (7 Dec): partner clubs first, busiest first by QR scans
 * in the last 90 days, then the rest by distance from the centre. Gold featured placement will sit
 * above all of these once club plans exist. Clubs whose town is the place always count, and if a
 * small town has fewer than 3 clubs nearby the search widens once (to twice the distance).
 */
export function clubsInPlace<T extends PlaceClub>(
  place: Place,
  clubs: T[],
  scans: Map<number, number> = new Map(),
): { results: Ranked<T>[]; reachKm: number } {
  const town = norm(place.name);
  const pick = (reach: number) =>
    clubs
      .map((club) => ({ club, km: km(place, club), scans: club.partner ? scans.get(club.id) ?? 0 : 0 }))
      .filter((r) => r.km <= reach || (r.club.town != null && norm(r.club.town) === town && r.km <= 60));
  let reach = reachKm(place);
  let results = pick(reach);
  if (results.length < 3) {
    reach *= 2;
    results = pick(reach);
  }
  results.sort(
    (a, b) => Number(b.club.partner) - Number(a.club.partner) || b.scans - a.scans || a.km - b.km || a.club.name.localeCompare(b.club.name),
  );
  return { results, reachKm: reach };
}

/** Clubs whose name or town contains the text (for the "Clubs" part of the suggestions). */
export function searchClubs<T extends PlaceClub>(q: string, clubs: T[], limit = 4): T[] {
  const t = norm(q);
  if (t.length < 2) return [];
  return clubs.filter((c) => norm(c.name).includes(t) || norm(c.town ?? "").includes(t)).slice(0, limit);
}

export const kmToMiles = (k: number) => k / 1.609;
