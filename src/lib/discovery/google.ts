import type { FoundVenue, Rect } from "./types";

const ENDPOINT = "https://places.googleapis.com/v1/places:searchText";
// Only what we need: ids, names, location, address, status. Fewer fields = cheaper calls.
const FIELD_MASK = [
  "places.id",
  "places.displayName",
  "places.location",
  "places.formattedAddress",
  "places.businessStatus",
  "places.websiteUri",
  "places.types",
  "nextPageToken",
].join(",");

/** Google returns at most 20 per page and 3 pages per search. */
export const MAX_RESULTS_PER_SEARCH = 60;

type PlacesResponse = {
  places?: {
    id: string;
    displayName?: { text: string };
    location?: { latitude: number; longitude: number };
    formattedAddress?: string;
    businessStatus?: string;
    websiteUri?: string;
    types?: string[];
  }[];
  nextPageToken?: string;
};

const POSTCODE_RE = /\b([A-Z]{1,2}\d[A-Z\d]?)\s*(\d[A-Z]{2})\b/;

/** Google leaves the country off UK addresses (regionCode GB) but names it for others. */
export function isUkAddress(address: string): boolean {
  const a = address.trim();
  if (postcodeFromAddress(a) || /(UK|United Kingdom)$/i.test(a)) return true;
  return !/,\s*(Ireland|France|Belgium|Netherlands|Isle of Man|Jersey|Guernsey|Norway|Denmark)$/i.test(a);
}

export function postcodeFromAddress(address: string | undefined): string | undefined {
  const m = address?.toUpperCase().match(POSTCODE_RE);
  return m ? `${m[1]} ${m[2]}` : undefined;
}

/** Runs one "padel" text search restricted to a rectangle, following up to 3 pages. */
export async function searchRect(
  rect: Rect,
  apiKey: string,
  fetchImpl: typeof fetch = fetch,
): Promise<{ venues: FoundVenue[]; calls: number }> {
  const venues: FoundVenue[] = [];
  let pageToken: string | undefined;
  let calls = 0;
  do {
    const res = await fetchImpl(ENDPOINT, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "X-Goog-Api-Key": apiKey,
        "X-Goog-FieldMask": FIELD_MASK,
      },
      body: JSON.stringify({
        textQuery: "padel",
        regionCode: "GB",
        pageSize: 20,
        pageToken,
        locationRestriction: {
          rectangle: {
            low: { latitude: rect.south, longitude: rect.west },
            high: { latitude: rect.north, longitude: rect.east },
          },
        },
      }),
    });
    calls++;
    if (!res.ok) throw new Error(`Google Places ${res.status}: ${(await res.text()).slice(0, 300)}`);
    const body = (await res.json()) as PlacesResponse;
    for (const p of body.places ?? []) {
      if (!p.location || !p.displayName?.text) continue;
      // The search grid overlaps the Republic of Ireland and France: keep UK addresses only.
      if (p.formattedAddress && !isUkAddress(p.formattedAddress)) continue;
      venues.push({
        source: "google",
        sourceId: p.id,
        name: p.displayName.text,
        lat: p.location.latitude,
        lng: p.location.longitude,
        address: p.formattedAddress,
        postcode: postcodeFromAddress(p.formattedAddress),
        website: p.websiteUri,
        closed: p.businessStatus === "CLOSED_PERMANENTLY",
        types: p.types,
      });
    }
    pageToken = body.nextPageToken;
  } while (pageToken);
  return { venues, calls };
}

export function splitRect(r: Rect): Rect[] {
  const midLat = (r.south + r.north) / 2;
  const midLng = (r.west + r.east) / 2;
  return [
    { south: r.south, west: r.west, north: midLat, east: midLng },
    { south: r.south, west: midLng, north: midLat, east: r.east },
    { south: midLat, west: r.west, north: r.north, east: midLng },
    { south: midLat, west: midLng, north: r.north, east: r.east },
  ];
}

/**
 * Covers the whole rectangle. Any area that returns a full 60 results may be hiding more,
 * so it is split into quarters and searched again, down to ~1 km squares.
 */
export async function discoverGoogle(
  apiKey: string,
  start: Rect,
  opts: { fetchImpl?: typeof fetch; maxCalls?: number; log?: (m: string) => void } = {},
) {
  const found = new Map<string, FoundVenue>();
  const queue: Rect[] = [start];
  let calls = 0;
  const maxCalls = opts.maxCalls ?? 3000;
  while (queue.length) {
    const rect = queue.shift()!;
    if (calls >= maxCalls) throw new Error(`Stopped at the ${maxCalls}-call safety limit`);
    const { venues, calls: used } = await searchRect(rect, apiKey, opts.fetchImpl);
    calls += used;
    venues.forEach((v) => found.set(v.sourceId, v));
    const tiny = rect.north - rect.south < 0.01;
    if (venues.length >= MAX_RESULTS_PER_SEARCH && !tiny) queue.push(...splitRect(rect));
    opts.log?.(
      `${venues.length} in ${rect.south.toFixed(2)},${rect.west.toFixed(2)} · total ${found.size} · calls ${calls}`,
    );
  }
  return { venues: [...found.values()], calls };
}

/** Starting tiles: the UK cut into a grid so no single search is asked to cover too much. */
export function gridRects(r: Rect, stepDeg: number): Rect[] {
  const out: Rect[] = [];
  for (let s = r.south; s < r.north; s += stepDeg) {
    for (let w = r.west; w < r.east; w += stepDeg) {
      out.push({
        south: s,
        west: w,
        north: Math.min(s + stepDeg, r.north),
        east: Math.min(w + stepDeg, r.east),
      });
    }
  }
  return out;
}
