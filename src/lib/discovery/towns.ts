/**
 * Works out which town and city a club is in, from the club's own website (Sam, 23 Dec 2026).
 * Used by scripts/tag-club-towns.ts. No "server-only" here: the script runs under plain Node.
 *
 * Town = the place named next to the postcode on the website, else the nearest place to it.
 * City = the place a club counts towards for city quests: North, South, East, West or Central London
 * for a London postcode, else
 * the town or city the council area is named after (Bradford for Shipley, Edinburgh for Barnton),
 * else a city of 100,000+ people within 8 km (Brighton for Hove), else the club's own town.
 */

import COUNTIES from "./counties.json";

/** [name, lat, lng, population in thousands, nation, near] from mobile/src/lib/uk-places.json. */
export type Place = [string, number, number, number, string, string];

export type PostcodeFacts = {
  postcode: string;
  lat: number;
  lng: number;
  county: string | null;
  district: string | null;
  region: string | null;
  country: string | null;
};

const API = "https://api.postcodes.io";
const PC_IN_TEXT = /\b([A-Z]{1,2}\d[A-Z\d]?) ?(\d[ABD-HJLNP-UW-Z]{2})\b/g;

export function km(aLat: number, aLng: number, bLat: number, bLng: number) {
  const x = (((bLng - aLng) * Math.PI) / 180) * Math.cos((((aLat + bLat) / 2) * Math.PI) / 180);
  const y = ((bLat - aLat) * Math.PI) / 180;
  return Math.hypot(x, y) * 6371;
}

/** Visible text of a page plus any structured address data, without scripts and styles. */
export function pageText(html: string) {
  const ld = [...html.matchAll(/<script[^>]*application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)]
    .map((m) => m[1])
    .join(" ");
  const body = html
    .replace(/<(script|style|noscript|svg)[\s\S]*?<\/\1>/gi, " ")
    .replace(/<br\s*\/?>/gi, ", ")
    .replace(/<\/(p|div|li|span|td|h\d|address)>/gi, ", ")
    .replace(/<[^>]+>/g, " ");
  return decodeEntities(`${body} ${ld}`).replace(/\s+/g, " ");
}

function decodeEntities(s: string) {
  return s
    .replace(/&nbsp;|&#160;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&#39;|&rsquo;|&#8217;/gi, "'")
    .replace(/&quot;/gi, '"')
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)));
}

/** UK postcodes on a page, most mentioned first, as "AB1 2CD". */
export function findPostcodes(text: string) {
  const counts = new Map<string, number>();
  for (const m of text.toUpperCase().matchAll(PC_IN_TEXT)) {
    const pc = `${m[1]} ${m[2]}`;
    counts.set(pc, (counts.get(pc) ?? 0) + 1);
  }
  return [...counts.entries()].sort((a, b) => b[1] - a[1]).map(([pc]) => pc);
}

/** Same-site links that usually hold the address (contact, find us, location, about). */
export function addressLinks(html: string, pageUrl: string, max = 3) {
  const base = new URL(pageUrl);
  const out: string[] = [];
  for (const m of html.matchAll(/<a\b[^>]*href=["']([^"'#]+)["'][^>]*>([\s\S]*?)<\/a>/gi)) {
    const label = `${m[1]} ${m[2].replace(/<[^>]+>/g, " ")}`.toLowerCase();
    if (!/contact|find[- ]?us|location|getting[- ]?here|directions|visit|about/.test(label)) continue;
    let url: URL;
    try {
      url = new URL(m[1], base);
    } catch {
      continue;
    }
    if (
      !/^https?:$/.test(url.protocol) ||
      url.hostname.replace(/^www\./, "") !== base.hostname.replace(/^www\./, "")
    )
      continue;
    url.hash = "";
    const href = url.toString();
    if (href !== base.toString() && !out.includes(href)) out.push(href);
    if (out.length >= max) break;
  }
  return out;
}

const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

/** The place named just before a postcode on the page ("…Trescobeas Rd, Falmouth TR11 4JB"). */
export function townBeforePostcode(
  text: string,
  postcode: string,
  places: Place[],
  near: { lat: number; lng: number },
) {
  const [out, inn] = postcode.split(" ");
  const at = text.toUpperCase().search(new RegExp(`\\b${out} ?${inn}\\b`));
  if (at < 0) return null;
  const before = norm(text.slice(Math.max(0, at - 120), at));
  const nearby = places.filter((p) => km(near.lat, near.lng, p[1], p[2]) <= 20);
  let best: { place: Place; pos: number } | null = null;
  for (const p of nearby) {
    const name = norm(p[0]);
    const pos = ` ${before} `.lastIndexOf(` ${name} `);
    if (pos < 0) continue;
    // The name closest to the postcode wins; on a tie, the longer name ("Sutton Coldfield" over "Sutton").
    if (!best || pos + name.length > best.pos + norm(best.place[0]).length) best = { place: p, pos };
  }
  return best?.place[0] ?? null;
}

export function nearestPlace(places: Place[], lat: number, lng: number, minPopK = 0, maxKm = Infinity) {
  let best: Place | null = null;
  let bestKm = maxKm;
  for (const p of places) {
    if (p[3] < minPopK) continue;
    const d = km(lat, lng, p[1], p[2]);
    if (d <= bestKm) {
      best = p;
      bestKm = d;
    }
  }
  return best;
}

/**
 * London is split into five by postcode area (Sam, 23 Dec 2026). Outer London areas go to the
 * side of London they sit on.
 */
const LONDON_PARTS: Record<string, string> = {
  EC: "Central",
  WC: "Central",
  N: "North",
  NW: "North",
  EN: "North",
  E: "East",
  IG: "East",
  RM: "East",
  DA: "East",
  SE: "South",
  SW: "South",
  BR: "South",
  CR: "South",
  SM: "South",
  KT: "South",
  W: "West",
  HA: "West",
  UB: "West",
  TW: "West",
};

export function londonPart(postcode: string) {
  const area = postcode.toUpperCase().match(/^[A-Z]+/)?.[0] ?? "";
  return `${LONDON_PARTS[area] ?? "Central"} London`;
}

export function cityFor(facts: PostcodeFacts, town: string | null, places: Place[]) {
  if (facts.region === "London") return londonPart(facts.postcode);
  if (facts.district) {
    const district = ` ${norm(facts.district)} `;
    const named = places
      .filter(
        (p) =>
          p[3] >= 50 && district.includes(` ${norm(p[0])} `) && km(facts.lat, facts.lng, p[1], p[2]) <= 15,
      )
      .sort((a, b) => b[3] - a[3])[0];
    if (named) return named[0];
  }
  const own = town ? places.find((p) => p[0] === town) : undefined;
  if (own && own[3] >= 100) return own[0];
  const big = nearestPlace(places, facts.lat, facts.lng, 100, 8);
  if (big) return big[0];
  return town ?? nearestPlace(places, facts.lat, facts.lng)?.[0] ?? null;
}

/**
 * The traditional county a club counts towards (Sam, 23 Dec 2026): Greater London, West Yorkshire,
 * Berkshire and so on, not council areas. Two-tier areas already name their county; cities and
 * unitary councils are looked up in counties.json (Wales: preserved counties; Scotland: traditional
 * counties; Northern Ireland: the six counties).
 */
export function countyOf(f: PostcodeFacts) {
  if (f.region === "London") return "Greater London";
  if (f.county) return f.county;
  return f.district ? ((COUNTIES as Record<string, string>)[f.district] ?? f.district) : null;
}

function toFacts(r: Record<string, unknown>): PostcodeFacts {
  return {
    postcode: String(r.postcode),
    lat: Number(r.latitude),
    lng: Number(r.longitude),
    county: (r.admin_county as string) ?? null,
    district: (r.admin_district as string) ?? null,
    region: (r.region as string) ?? null,
    country: (r.country as string) ?? null,
  };
}

/** Looks up full postcodes, 100 per request. Unknown ones are left out. */
export async function lookupPostcodes(postcodes: string[], fetchImpl: typeof fetch = fetch) {
  const out = new Map<string, PostcodeFacts>();
  const unique = [...new Set(postcodes)];
  for (let i = 0; i < unique.length; i += 100) {
    const res = await fetchImpl(`${API}/postcodes`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ postcodes: unique.slice(i, i + 100) }),
    });
    if (!res.ok) throw new Error(`postcodes.io returned ${res.status}`);
    const body = (await res.json()) as {
      result: { query: string; result: Record<string, unknown> | null }[];
    };
    for (const { query, result } of body.result)
      if (result?.latitude != null) out.set(query.toUpperCase(), toFacts(result));
  }
  return out;
}

/** The nearest postcode to each point (within 2 km), 100 per request. */
export async function nearestPostcodes(
  points: { id: number; lat: number; lng: number }[],
  fetchImpl: typeof fetch = fetch,
) {
  const out = new Map<number, PostcodeFacts>();
  for (let i = 0; i < points.length; i += 100) {
    const batch = points.slice(i, i + 100);
    const res = await fetchImpl(`${API}/postcodes`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        geolocations: batch.map((p) => ({ latitude: p.lat, longitude: p.lng, radius: 2000, limit: 1 })),
      }),
    });
    if (!res.ok) throw new Error(`postcodes.io returned ${res.status}`);
    const body = (await res.json()) as { result: { result: Record<string, unknown>[] | null }[] };
    body.result.forEach((r, j) => {
      const hit = r.result?.[0];
      if (hit) out.set(batch[j].id, toFacts(hit));
    });
  }
  return out;
}
