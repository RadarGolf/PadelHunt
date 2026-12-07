/**
 * Finds every padel venue in the UK and loads them as unclaimed clubs.
 *
 *   npx tsx scripts/discover-clubs.ts --google --osm            # find and save to data/discovery/
 *   npx tsx scripts/discover-clubs.ts --from <file.json> --apply # load a saved run into Supabase
 *
 * Env: GOOGLE_PLACES_API_KEY (for --google), NEXT_PUBLIC_SUPABASE_URL + SUPABASE_SECRET_KEY (for --apply).
 * Options: --max-calls N (default 3000, a cost safety limit), --step DEG (start grid size, default 1).
 * Venues Google finds without "padel" in the name and no OpenStreetMap match load as hidden, for review in /admin/clubs.
 * Places Google files as shops, brands or trade businesses (and not somewhere to play) load as rejected.
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { discoverGoogle, gridRects } from "../src/lib/discovery/google";
import {
  importStatus,
  mergeVenues,
  matchExisting,
  needsReview,
  type MergedVenue,
} from "../src/lib/discovery/merge";
import { fetchOsm } from "../src/lib/discovery/osm";
import { UK_RECT, type FoundVenue } from "../src/lib/discovery/types";

const args = process.argv.slice(2);
const flag = (name: string) => args.includes(`--${name}`);
const value = (name: string) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : undefined;
};

async function find(): Promise<FoundVenue[]> {
  const found: FoundVenue[] = [];
  if (flag("osm")) {
    // OpenStreetMap is a bonus source: if it's down, carry on with Google.
    try {
      const osm = await fetchOsm();
      console.log(`OpenStreetMap: ${osm.length} named padel venues`);
      found.push(...osm);
    } catch (e) {
      console.warn(`OpenStreetMap skipped: ${(e as Error).message}`);
    }
  }
  if (flag("google")) {
    // Without GOOGLE_PLACES_API_KEY we rely on a network proxy that adds the key header.
    const key = process.env.GOOGLE_PLACES_API_KEY ?? "";
    if (!key) console.log("GOOGLE_PLACES_API_KEY not set: expecting the network proxy to add the key");
    const maxCalls = Number(value("max-calls") ?? 3000);
    const step = Number(value("step") ?? 1);
    let calls = 0;
    const seen = new Map<string, FoundVenue>();
    for (const rect of gridRects(UK_RECT, step)) {
      const res = await discoverGoogle(key, rect, { maxCalls: maxCalls - calls });
      calls += res.calls;
      res.venues.forEach((v) => seen.set(v.sourceId, v));
      process.stdout.write(`\rGoogle: ${seen.size} venues, ${calls} calls`);
    }
    console.log(`\nGoogle: ${seen.size} venues from ${calls} searches`);
    found.push(...seen.values());
  }
  return found;
}

async function apply(merged: MergedVenue[]) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const secret = process.env.SUPABASE_SECRET_KEY;
  if (!url || !secret) throw new Error("Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SECRET_KEY to apply");
  // Accept the project URL however it was copied ("…supabase.co/", "…/rest/v1/").
  const base = new URL(url).origin;
  const db = createClient(base, secret, { auth: { persistSession: false } });

  const { data: pins, error } = await db
    .from("club_map_pins")
    .select("slug, name, town, lat, lng, location_precision");
  if (error) throw error;
  const existing = (pins ?? []).map((p) => ({
    slug: p.slug!,
    name: p.name!,
    town: p.town,
    lat: p.lat!,
    lng: p.lng!,
    approximate: p.location_precision === "district" || p.location_precision === "town",
  }));

  const rows = merged.map((v) => {
    const match = matchExisting(v, existing);
    return {
      slug: match?.slug,
      name: v.name,
      lat: v.lat,
      lng: v.lng,
      precision: "exact",
      google_place_id: v.googlePlaceId,
      osm_ref: v.osmId,
      address: v.address,
      postcode: v.postcode,
      website: v.website,
      status: importStatus(v),
      source: v.sources.includes("osm") ? "osm" : "google",
    };
  });

  let totals = { inserted: 0, updated: 0, skipped: 0 };
  for (let i = 0; i < rows.length; i += 200) {
    const { data, error: e } = await db.rpc("import_clubs", { rows: rows.slice(i, i + 200) });
    if (e) throw e;
    const r = data as typeof totals;
    totals = {
      inserted: totals.inserted + r.inserted,
      updated: totals.updated + r.updated,
      skipped: totals.skipped + r.skipped,
    };
  }
  const review = rows.filter((r) => r.status === "hidden").length;
  const shops = rows.filter((r) => r.status === "rejected").length;
  console.log(
    `Applied: ${totals.inserted} new, ${totals.updated} matched existing clubs, ${review} hidden for review, ${shops} shops or brands rejected`,
  );
}

async function main() {
  const from = value("from");
  const venues: FoundVenue[] = from ? JSON.parse(readFileSync(from, "utf8")).venues : await find();
  if (!from) {
    mkdirSync("data/discovery", { recursive: true });
    const file = `data/discovery/${new Date().toISOString().slice(0, 10)}.json`;
    writeFileSync(file, JSON.stringify({ createdAt: new Date().toISOString(), venues }, null, 1));
    console.log(`Saved ${venues.length} raw venues to ${file}`);
  }
  const merged = mergeVenues(venues);
  console.log(
    `${merged.length} distinct venues after merging (${merged.filter(needsReview).length} need review)`,
  );
  if (flag("apply")) await apply(merged);
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
