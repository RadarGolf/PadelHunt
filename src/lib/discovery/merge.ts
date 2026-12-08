import { distanceMetres } from "../geo";
import { isUkAddress } from "./google";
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
  /** Google business types, kept only for the import decision. */
  types?: string[];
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
  const ordered = [...venues]
    .filter((v) => !v.closed && !(v.address && v.source === "google" && !isUkAddress(v.address)))
    .sort((a) => (a.source === "osm" ? -1 : 1));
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
        types: v.types,
        sources: [v.source],
      });
      continue;
    }
    if (v.source === "google" && !match.googlePlaceId) match.googlePlaceId = v.sourceId;
    if (v.source === "osm" && !match.osmId) match.osmId = v.sourceId;
    match.postcode ??= v.postcode;
    match.website ??= v.website;
    match.address ??= v.address;
    if (v.types?.length) match.types = [...new Set([...(match.types ?? []), ...v.types])];
    if (!match.sources.includes(v.source)) match.sources.push(v.source);
  }
  return merged;
}

export type ExistingClub = {
  slug: string;
  name: string;
  town: string | null;
  lat: number;
  lng: number;
  approximate: boolean;
};

const compact = (name: string, town: string | null) => {
  const townTokens = new Set(
    (town ?? "")
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter(Boolean),
  );
  return name
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .split(/[^a-z0-9]+/)
    .filter((t) => t && t !== "the" && !townTokens.has(t))
    .join("");
};

/**
 * How well two names match once the town is ignored, so "Pukka Padel Leeds" never matches
 * "New Padel Leeds". 2 = same name ("Driffield Padel Court" both sides), 1 = one name contains
 * the other ("The Padel Hub RG1" / "PADELHUB") or they share their distinctive words, 0 = no match.
 */
export function nameMatchScore(a: string, b: string, town: string | null): 0 | 1 | 2 {
  const ca = compact(a, town);
  const cb = compact(b, town);
  if (ca && ca === cb) return 2;
  const townTokens = nameTokens(town ?? "");
  const strip = (n: string) => new Set([...nameTokens(n)].filter((t) => !townTokens.has(t)));
  const ta = strip(a);
  const tb = strip(b);
  // Containment only counts when the shorter name has a distinctive word, so the generic
  // "The Padel Club Wilmslow" doesn't swallow "The Padel Club Handforth Dean".
  const shorterIsDistinct = (ca.length <= cb.length ? ta : tb).size > 0;
  if (shorterIsDistinct && Math.min(ca.length, cb.length) >= 6 && (ca.includes(cb) || cb.includes(ca)))
    return 1;
  if (!ta.size || !tb.size) return 0;
  let shared = 0;
  for (const t of ta) if (tb.has(t)) shared++;
  return shared > 0 && shared / Math.min(ta.size, tb.size) >= 0.5 ? 1 : 0;
}

/** @deprecated kept for readability in tests: true when nameMatchScore > 0. */
export function distinctiveMatch(a: string, b: string, town: string | null): boolean {
  return nameMatchScore(a, b, town) > 0;
}

/**
 * Finds the club already in our database that a discovered venue refers to.
 * Approximate pins (postcode-district centres) can be a few km out, so for those we
 * accept up to 8 km but only when the distinctive part of the name matches.
 */
export function matchExisting(v: MergedVenue, clubs: ExistingClub[]): ExistingClub | undefined {
  let best: { club: ExistingClub; score: number; d: number } | undefined;
  for (const c of clubs) {
    const d = distanceMetres(v, c);
    let score = 0;
    if (c.approximate) {
      if (d < 8000) score = nameMatchScore(c.name, v.name, c.town);
    } else if (samePlace(c, v)) {
      score = 1;
    }
    if (score && (!best || score > best.score || (score === best.score && d < best.d)))
      best = { club: c, score, d };
  }
  return best?.club;
}

/** Names that are usually a person, company, shop or service rather than a place to play. */
const NOT_A_VENUE =
  /\b(coach(ing)?|holidays?|breaks|travel|agency|shop|store|ltd|limited|consult\w*|marketing|events?|re-?string\w*|stringers?|stringing|strings|rackets?|apparel|clothing|wear|maintenance|clean(ing)?|install\w*|manufactur\w*|construction|builders?|surfaces?|suppl\w*|wholesale\w*|distribut\w*|sports direct|decathlon)\b/i;

/** Google types that mean a shop, brand or trade business. */
const RETAIL_TYPES = new Set([
  "store",
  "sporting_goods_store",
  "sportswear_store",
  "clothing_store",
  "shoe_store",
  "gift_shop",
  "department_store",
  "wholesaler",
  "supplier",
  "manufacturer",
  "general_contractor",
  "building_materials_store",
  "corporate_office",
  "consultant",
  "travel_agency",
  "tour_agency",
  "finance",
]);

/** Google types that mean somewhere you can actually go and play. */
const PLAY_TYPES = new Set([
  "sports_club",
  "sports_activity_location",
  "sports_complex",
  "tennis_court",
  "athletic_field",
  "gym",
  "fitness_center",
  "swimming_pool",
  "golf_course",
  "indoor_golf_course",
  "adventure_sports_center",
  "park",
  "community_center",
  "event_venue",
  "hotel",
  "resort_hotel",
  "lodging",
]);

/**
 * True when Google says the place is a shop, brand or trade business (court builder,
 * wholesaler, travel agent) and nothing about it is somewhere to play. These load as
 * "rejected", so they never reach the map or the review queue, and a re-run keeps them out.
 */
export function isRetailer(v: { types?: string[] }): boolean {
  const types = v.types ?? [];
  return types.some((t) => RETAIL_TYPES.has(t)) && !types.some((t) => PLAY_TYPES.has(t));
}

/**
 * Google's text search also returns tennis clubs, gyms, shops, coaches and companies.
 * Anything without "padel" in its name, or that looks like a business rather than a venue,
 * is loaded hidden for a person to approve in /admin/clubs. OSM venues are trusted.
 */
export function needsReview(v: MergedVenue): boolean {
  if (v.sources.includes("osm")) return false;
  return !/padel/i.test(v.name) || NOT_A_VENUE.test(v.name);
}

/** What a discovered venue loads as: rejected (a shop), hidden (needs a look) or listed. */
export function importStatus(v: MergedVenue): "rejected" | "hidden" | "unclaimed" {
  if (!v.sources.includes("osm") && isRetailer(v)) return "rejected";
  return needsReview(v) ? "hidden" : "unclaimed";
}
