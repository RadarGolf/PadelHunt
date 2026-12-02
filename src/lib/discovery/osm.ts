import type { FoundVenue } from "./types";

export const OVERPASS_URL = "https://overpass-api.de/api/interpreter";

/** Every padel court or venue mapped in the UK on OpenStreetMap. */
export const OVERPASS_QUERY = `
[out:json][timeout:180];
area["ISO3166-1"="GB"][admin_level=2]->.uk;
(
  nwr["sport"~"(^|;)padel(;|$)"](area.uk);
  nwr["leisure"="sports_centre"]["name"~"[Pp]adel"](area.uk);
);
out center tags;
`;

type OverpassElement = {
  type: "node" | "way" | "relation";
  id: number;
  lat?: number;
  lon?: number;
  center?: { lat: number; lon: number };
  tags?: Record<string, string>;
};

/**
 * Turns Overpass results into venues. Single courts inside a named sports centre are
 * mapped separately on OSM, so unnamed pitches are grouped by the caller (mergeVenues)
 * and only named features become venues here.
 */
export function parseOverpass(json: { elements: OverpassElement[] }): FoundVenue[] {
  const out: FoundVenue[] = [];
  for (const el of json.elements) {
    const tags = el.tags ?? {};
    const lat = el.lat ?? el.center?.lat;
    const lng = el.lon ?? el.center?.lon;
    const name = tags.name ?? tags.operator;
    if (lat == null || lng == null || !name) continue;
    const address = [tags["addr:housenumber"], tags["addr:street"], tags["addr:city"]]
      .filter(Boolean)
      .join(" ");
    out.push({
      source: "osm",
      sourceId: `${el.type}/${el.id}`,
      name,
      lat,
      lng,
      address: address || undefined,
      postcode: tags["addr:postcode"]?.toUpperCase(),
      website: tags.website ?? tags["contact:website"],
      closed: tags["disused:sport"] !== undefined || tags.opening_hours === "closed",
    });
  }
  return out;
}

export async function fetchOsm(fetchImpl: typeof fetch = fetch): Promise<FoundVenue[]> {
  const res = await fetchImpl(OVERPASS_URL, {
    method: "POST",
    // Overpass refuses requests without a descriptive User-Agent (HTTP 406).
    headers: {
      "content-type": "application/x-www-form-urlencoded",
      accept: "application/json",
      "user-agent": "PadelHunt-club-discovery/1.0 (+https://padelhunt.co.uk)",
    },
    body: `data=${encodeURIComponent(OVERPASS_QUERY)}`,
  });
  if (!res.ok) throw new Error(`Overpass ${res.status}`);
  return parseOverpass(await res.json());
}
