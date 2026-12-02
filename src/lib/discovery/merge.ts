import { distanceMetres } from "../geo";
import type { FoundVenue } from "./types";

/** Words that don't help tell two clubs apart. */
const NOISE = new Set([
  "padel",
  "club",
  "the",
  "and",
  "tennis",
  "sports",
  "centre",
  "center",
  "court",
  "courts",
  "ltd",
  "uk",
  "at",
]);

export function nameTokens(name: string): Set<string> {
  return new Set(
    name
      .toLowerCase()
      .normalize("NFKD")
      .replace(/[̀-ͯ]/g, "")
      .split(/[^a-z0-9]+/)
      .filter((t) => t.length > 1 && !NOISE.has(t)),
  );
}

export function similarNames(a: string, b: string): boolean {
  const ta = nameTokens(a);
  const tb = nameTokens(b);
  if (!ta.size || !tb.size) return true; // e.g. "Padel Club" vs "The Padel Club": rely on distance
  let shared = 0;
  for (const t of ta) if (tb.has(t)) shared++;
  return shared / Math.min(ta.size, tb.size) >= 0.5;
}

export type MergedVenue = {
  name: string;
  lat: number;
  lng: number;
  googlePlaceId?: string;
  osmId?: string;
  address?: string;
  postcode?: string;
  website?: string;
  sources: FoundVenue["source"][];
};

/** Same place if within 150 m with similar names, or within 40 m whatever the names. */
export function samePlace(
  a: { name: string; lat: number; lng: number },
  b: { name: string; lat: number; lng: number },
) {
  const d = distanceMetres(a, b);
  return d < 40 || (d < 150 && similarNames(a.name, b.name));
}

/**
 * Merges venues from all sources into one list of clubs. OSM is preferred for stored
 * facts (open licence); Google is kept as the place id for matching and as the finder.
 */
export function mergeVenues(venues: FoundVenue[]): MergedVenue[] {
  const merged: MergedVenue[] = [];
  const ordered = [...venues].filter((v) => !v.closed).sort((a) => (a.source === "osm" ? -1 : 1));
  for (const v of ordered) {
    const match = merged.find((m) => samePlace(m, v));
    if (!match) {
      merged.push({
        name: v.name,
        lat: v.lat,
        lng: v.lng,
        googlePlaceId: v.source === "google" ? v.sourceId : undefined,
        osmId: v.source === "osm" ? v.sourceId : undefined,
        address: v.address,
        postcode: v.postcode,
        website: v.website,
        sources: [v.source],
      });
      continue;
    }
    if (v.source === "google" && !match.googlePlaceId) match.googlePlaceId = v.sourceId;
    if (v.source === "osm" && !match.osmId) match.osmId = v.sourceId;
    match.postcode ??= v.postcode;
    match.website ??= v.website;
    match.address ??= v.address;
    if (!match.sources.includes(v.source)) match.sources.push(v.source);
  }
  return merged;
}

/** Google's text search also returns padel shops, bars and the odd unrelated business. */
export function needsReview(v: MergedVenue): boolean {
  return !v.sources.includes("osm") && !/padel/i.test(v.name);
}

export type ExistingClub = {
  slug: string;
  name: string;
  town: string | null;
  lat: number;
  lng: number;
  approximate: boolean;
};

/** Name match that ignores the town, so "Pukka Padel Leeds" never matches "New Padel Leeds". */
export function distinctiveMatch(a: string, b: string, town: string | null): boolean {
  const townTokens = nameTokens(town ?? "");
  const strip = (n: string) => new Set([...nameTokens(n)].filter((t) => !townTokens.has(t)));
  const ta = strip(a);
  const tb = strip(b);
  if (!ta.size || !tb.size) return false;
  let shared = 0;
  for (const t of ta) if (tb.has(t)) shared++;
  return shared > 0 && shared / Math.min(ta.size, tb.size) >= 0.5;
}

/**
 * Finds the club already in our database that a discovered venue refers to.
 * Approximate pins (postcode-district centres) can be a few km out, so for those we
 * accept up to 8 km but only when the distinctive part of the name matches.
 */
export function matchExisting(v: MergedVenue, clubs: ExistingClub[]): ExistingClub | undefined {
  let best: { club: ExistingClub; d: number } | undefined;
  for (const c of clubs) {
    const d = distanceMetres(v, c);
    const ok = c.approximate ? d < 8000 && distinctiveMatch(c.name, v.name, c.town) : samePlace(c, v);
    if (ok && (!best || d < best.d)) best = { club: c, d };
  }
  return best?.club;
}
