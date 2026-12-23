/**
 * Tags every club Sam has accepted (listed clubs) with its town, city, county and country,
 * read from the club's own website, and applies the tags straight away (Sam, 23 Dec 2026).
 *
 *   npx tsx scripts/tag-club-towns.ts            # clubs not tagged yet
 *   npx tsx scripts/tag-club-towns.ts --all      # every listed club again
 *   npx tsx scripts/tag-club-towns.ts --dry-run  # print what it would save, change nothing
 *
 * Env: NEXT_PUBLIC_SUPABASE_URL + SUPABASE_SECRET_KEY. Runs from the "Tag club towns" GitHub Action.
 * For each club: reads the home page and up to 3 contact/location pages, takes the postcode nearest
 * the club's map pin (within 30 km), and looks it up in the ONS postcode data (postcodes.io).
 * Clubs with no website, or no usable postcode on it, are placed from their map pin instead.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import {
  addressLinks,
  cityFor,
  countyOf,
  findPostcodes,
  km,
  lookupPostcodes,
  nearestPlace,
  nearestPostcodes,
  pageText,
  townBeforePostcode,
  type Place,
  type PostcodeFacts,
} from "../src/lib/discovery/towns";

const args = process.argv.slice(2);
const all = args.includes("--all");
const dryRun = args.includes("--dry-run");
const places = JSON.parse(
  readFileSync(new URL("../mobile/src/lib/uk-places.json", import.meta.url), "utf8"),
) as Place[];

type Club = { id: number; name: string; website_url: string | null; lat: number; lng: number };
type Check = {
  club_id: number;
  source: "website" | "map";
  source_url: string | null;
  postcode: string | null;
  town: string | null;
  city: string;
  county: string | null;
  country: string | null;
  distance_m: number | null;
};

async function fetchPage(url: string) {
  const res = await fetch(url, {
    redirect: "follow",
    signal: AbortSignal.timeout(12_000),
    headers: { "user-agent": "PadelHuntBot/1.0 (club town check)", accept: "text/html" },
  });
  if (!res.ok || !(res.headers.get("content-type") ?? "").includes("html")) return null;
  const html = await res.text();
  return { html: html.slice(0, 2_000_000), url: res.url };
}

/** Every postcode on the club's home page and its contact/location pages, with the page text. */
async function readSite(website: string) {
  const found: { postcode: string; url: string; text: string }[] = [];
  const home = await fetchPage(website).catch(() => null);
  if (!home) return found;
  const pages = [
    home,
    ...(await Promise.all(addressLinks(home.html, home.url).map((u) => fetchPage(u).catch(() => null)))),
  ];
  for (const page of pages) {
    if (!page) continue;
    const text = pageText(page.html);
    for (const postcode of findPostcodes(text)) found.push({ postcode, url: page.url, text });
  }
  return found;
}

async function pool<T>(items: T[], size: number, work: (item: T) => Promise<void>) {
  let next = 0;
  await Promise.all(
    Array.from({ length: size }, async () => {
      while (next < items.length) await work(items[next++]);
    }),
  );
}

async function main() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const secret = process.env.SUPABASE_SECRET_KEY;
  if (!url || !secret) throw new Error("Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SECRET_KEY");
  const db = createClient(new URL(url).origin, secret, { auth: { persistSession: false } });

  // Listed clubs only: the ones Sam has accepted in the admin panel (never hidden, rejected or closed).
  const LISTED = ["unclaimed", "claim_pending", "claimed"] as const;
  const clubs: Club[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await db
      .from("club_map_pins")
      .select("id, name, lat, lng, status")
      .in("status", LISTED)
      .order("id")
      .range(from, from + 999);
    if (error) throw error;
    clubs.push(
      ...data.map((c) => ({ id: c.id!, name: c.name!, lat: c.lat!, lng: c.lng!, website_url: null })),
    );
    if (data.length < 1000) break;
  }
  const { data: sites, error: siteErr } = await db
    .from("clubs")
    .select("id, website_url")
    .in("status", LISTED)
    .not("website_url", "is", null);
  if (siteErr) throw siteErr;
  const siteOf = new Map(sites.map((s) => [s.id, s.website_url as string]));
  clubs.forEach((c) => (c.website_url = siteOf.get(c.id) ?? null));

  let todo = clubs;
  if (!all) {
    const { data: done, error } = await db
      .from("club_place_checks")
      .select("club_id")
      .not("applied_at", "is", null);
    if (error) throw error;
    const skip = new Set(done.map((d) => d.club_id));
    todo = clubs.filter((c) => !skip.has(c.id));
  }
  console.log(
    `${clubs.length} listed clubs, ${todo.length} to check, ${todo.filter((c) => c.website_url).length} with a website`,
  );

  // 1. Read websites.
  const candidates = new Map<number, { postcode: string; url: string; text: string }[]>();
  let read = 0;
  await pool(
    todo.filter((c) => c.website_url),
    12,
    async (c) => {
      candidates.set(c.id, await readSite(c.website_url!).catch(() => []));
      if (++read % 50 === 0) console.log(`  read ${read} websites`);
    },
  );

  // 2. Look up every postcode found, then keep the one nearest each club's pin.
  const facts = await lookupPostcodes([...candidates.values()].flat().map((f) => f.postcode));
  const checks: Check[] = [];
  const noSite: Club[] = [];
  for (const c of todo) {
    let best: { f: PostcodeFacts; url: string; text: string; d: number } | null = null;
    for (const cand of candidates.get(c.id) ?? []) {
      const f = facts.get(cand.postcode);
      if (!f) continue;
      const d = km(c.lat, c.lng, f.lat, f.lng);
      if (d <= 30 && (!best || d < best.d)) best = { f, url: cand.url, text: cand.text, d };
    }
    if (!best) {
      noSite.push(c);
      continue;
    }
    const town =
      townBeforePostcode(best.text, best.f.postcode, places, best.f) ??
      nearestPlace(places, best.f.lat, best.f.lng)?.[0] ??
      null;
    const city = cityFor(best.f, town, places);
    if (!city) continue;
    checks.push({
      club_id: c.id,
      source: "website",
      source_url: best.url,
      postcode: best.f.postcode,
      town,
      city,
      county: countyOf(best.f),
      country: best.f.country,
      distance_m: Math.round(best.d * 1000),
    });
  }

  // 3. Everyone else: the postcode nearest their map pin.
  const near = await nearestPostcodes(noSite);
  for (const c of noSite) {
    const f = near.get(c.id) ?? null;
    const town = nearestPlace(places, c.lat, c.lng)?.[0] ?? null;
    const city = f ? cityFor(f, town, places) : town;
    if (!city) continue;
    checks.push({
      club_id: c.id,
      source: "map",
      source_url: null,
      postcode: null,
      town,
      city,
      county: f ? countyOf(f) : null,
      country: f?.country ?? null,
      distance_m: null,
    });
  }

  const fromSite = checks.filter((c) => c.source === "website").length;
  console.log(`Found: ${fromSite} from websites, ${checks.length - fromSite} from the map`);
  const tally = (label: string, key: (c: Check) => string | null) => {
    const counts = new Map<string, number>();
    checks.forEach((c) => {
      const k = key(c);
      if (k) counts.set(k, (counts.get(k) ?? 0) + 1);
    });
    const sorted = [...counts.entries()].sort((a, b) => b[1] - a[1]);
    console.log(
      `${label} (this run): ${counts.size} in all, ${sorted.filter(([, v]) => v >= 3).length} with 3+ clubs`,
    );
    console.log("  " + sorted.map(([k, v]) => `${k} ${v}`).join(", "));
  };
  tally("Clubs per city", (c) => c.city);
  tally("Clubs per county", (c) => c.county);
  tally("Clubs per country", (c) => c.country);
  writeFileSync("club-towns.json", JSON.stringify(checks, null, 1));
  if (dryRun) return;

  // 4. Save and apply.
  for (let i = 0; i < checks.length; i += 200) {
    const batch = checks.slice(i, i + 200);
    const { error } = await db.from("club_place_checks").upsert(
      batch.map((b) => ({ ...b, checked_at: new Date().toISOString(), applied_at: null })),
      { onConflict: "club_id" },
    );
    if (error) throw error;
    const { data: applied, error: applyErr } = await db.rpc("apply_club_places", {
      ids: batch.map((b) => b.club_id),
    });
    if (applyErr) throw applyErr;
    console.log(`  applied ${applied} clubs`);
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
