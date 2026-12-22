/**
 * Fills a real listed club with sample content so its card and page can be checked while the design
 * is being worked on, and takes the sample parts off again.
 *
 *   npx tsx scripts/sample-club.ts the-padel-farm load
 *   npx tsx scripts/sample-club.ts the-padel-farm remove
 *
 * Content lives in supabase/data/sample-clubs/<name>.json. Both actions are safe to re-run.
 * "remove" takes off the plan, partner status, photos, logo, perk and Double XP. Facts from the club's own
 * website (address, courts, hours, facilities, links) stay.
 * A club that is claimed or pays through Stripe is never touched.
 * Env: NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SECRET_KEY.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "../src/lib/database.types";

type Sample = {
  googlePlaceId: string;
  tier: "basic" | "gold";
  facts: Database["public"]["Tables"]["clubs"]["Update"];
  hours: { opens: string; closes: string };
  facilities: string[];
  perk: { title: string; details: string };
  doubleXpDays: number;
  /** Sanity image addresses ending in -<width>x<height>.jpg. The first is the cover. */
  photos: string[];
  /** Square 512px PNG next to the JSON file. */
  logo?: string;
};

const BUCKET = "club-media";
const DATA = "supabase/data/sample-clubs";
const PHOTO_WIDTH = 1600;
const DAY = 24 * 60 * 60 * 1000;

const [name, action] = process.argv.slice(2);
if (!name || !/^[a-z0-9-]+$/.test(name) || !["load", "remove"].includes(action)) {
  console.error("Usage: sample-club.ts <name> load|remove");
  process.exit(1);
}
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const secret = process.env.SUPABASE_SECRET_KEY;
if (!url || !secret) throw new Error("Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SECRET_KEY");
const db = createClient<Database>(new URL(url).origin, secret, { auth: { persistSession: false } });
const sample: Sample = JSON.parse(readFileSync(join(DATA, `${name}.json`), "utf8"));

/** Unwraps a Supabase answer, stopping the run on any error. */
function must<T>(what: string, res: { data: T; error: { message: string } | null }): T {
  if (res.error) throw new Error(`${what}: ${res.error.message}`);
  return res.data;
}

async function findClub() {
  const club = must(
    "Find club",
    await db
      .from("clubs")
      .select("id, slug, name, status")
      .eq("google_place_id", sample.googlePlaceId)
      .maybeSingle(),
  );
  if (!club) throw new Error("That club isn't in the database.");
  if (club.status !== "unclaimed")
    throw new Error(`${club.name} is ${club.status}, so sample content is not allowed on it.`);
  const plan = must(
    "Read plan",
    await db
      .from("club_subscriptions")
      .select("stripe_customer_id, stripe_subscription_id")
      .eq("club_id", club.id)
      .maybeSingle(),
  );
  if (plan?.stripe_customer_id || plan?.stripe_subscription_id)
    throw new Error(`${club.name} pays through Stripe.`);
  return club;
}

/** Everything the sample adds on top of the club's facts. Sample files all start "sample-". */
async function removeSample(clubId: number) {
  const media = must(
    "Remove photos",
    await db
      .from("club_media")
      .delete()
      .eq("club_id", clubId)
      .like("path", `${clubId}/%/sample-%`)
      .select("path"),
  );
  if (media?.length)
    must("Remove photo files", await db.storage.from(BUCKET).remove(media.map((m) => m.path)));
  must(
    "Remove perk",
    await db.from("club_perks").delete().eq("club_id", clubId).eq("title", sample.perk.title),
  );
  must(
    "Remove Double XP",
    await db.from("club_boosts").delete().eq("club_id", clubId).eq("source", "staff").is("created_by", null),
  );
}

async function load(clubId: number) {
  must("Save facts", await db.from("clubs").update(sample.facts).eq("id", clubId));
  must(
    "Save hours",
    await db
      .from("club_hours")
      .upsert(
        Array.from({ length: 7 }, (_, weekday) => ({
          club_id: clubId,
          weekday,
          ...sample.hours,
          closed: false,
        })),
      ),
  );
  const facilities =
    must("Read facilities", await db.from("facilities").select("id, slug").in("slug", sample.facilities)) ??
    [];
  const unknown = sample.facilities.filter((s) => !facilities.some((f) => f.slug === s));
  if (unknown.length) throw new Error(`Unknown facilities: ${unknown.join(", ")}`);
  must(
    "Save facilities",
    await db.from("club_facilities").upsert(
      facilities.map((f) => ({ club_id: clubId, facility_id: f.id })),
      { ignoreDuplicates: true },
    ),
  );

  await removeSample(clubId);
  for (const [i, source] of sample.photos.entries()) {
    const size = /-(\d+)x(\d+)\.jpg$/.exec(source);
    if (!size) throw new Error(`Photo ${i + 1} has no size in its address`);
    const width = Math.min(PHOTO_WIDTH, Number(size[1]));
    const height = Math.round((Number(size[2]) * width) / Number(size[1]));
    const res = await fetch(`${source}?w=${width}&q=80&fm=jpg`);
    if (!res.ok || res.headers.get("content-type") !== "image/jpeg")
      throw new Error(`Photo ${i + 1} did not download (${res.status})`);
    const body = await res.arrayBuffer();
    const path = `${clubId}/photo/sample-${String(i + 1).padStart(2, "0")}.jpg`;
    must(
      "Upload photo",
      await db.storage.from(BUCKET).upload(path, body, { contentType: "image/jpeg", upsert: true }),
    );
    must(
      "List photo",
      await db
        .from("club_media")
        .insert({
          club_id: clubId,
          kind: "photo",
          path,
          mime: "image/jpeg",
          bytes: body.byteLength,
          width,
          height,
          sort: i,
        }),
    );
  }

  if (sample.logo) {
    const body = readFileSync(join(DATA, sample.logo));
    const path = `${clubId}/logo/sample-logo.png`;
    must(
      "Upload logo",
      await db.storage.from(BUCKET).upload(path, body, { contentType: "image/png", upsert: true }),
    );
    must(
      "List logo",
      await db
        .from("club_media")
        .insert({
          club_id: clubId,
          kind: "logo",
          path,
          mime: "image/png",
          bytes: body.byteLength,
          width: 512,
          height: 512,
        }),
    );
  }

  must("Add perk", await db.from("club_perks").insert({ club_id: clubId, ...sample.perk }));
  const now = Date.now();
  must(
    "Add Double XP",
    await db.from("club_boosts").insert({
      club_id: clubId,
      starts_at: new Date(now).toISOString(),
      ends_at: new Date(now + sample.doubleXpDays * DAY).toISOString(),
      source: "staff",
    }),
  );

  // Last, so the club only turns Gold once everything else is in place.
  must(
    "Set plan",
    await db
      .from("club_subscriptions")
      .upsert({ club_id: clubId, tier: sample.tier, billing: "year", status: "active" }),
  );
  must("Make partner", await db.from("clubs").update({ partner_status: "active" }).eq("id", clubId));
  // Becoming a partner tells everyone who asked for the club that it has joined. It hasn't.
  must(
    "Withdraw notes",
    await db.from("player_notifications").delete().eq("club_id", clubId).eq("kind", "club_joined"),
  );
}

async function remove(clubId: number) {
  must("Remove plan", await db.from("club_subscriptions").delete().eq("club_id", clubId));
  must(
    "Stop partner",
    await db.from("clubs").update({ partner_status: "none", partner_since: null }).eq("id", clubId),
  );
  await removeSample(clubId);
}

async function main() {
  const club = await findClub();
  await (action === "load" ? load(club.id) : remove(club.id));

  const [pin, cards] = await Promise.all([
    db
      .from("club_map_pins")
      .select("partner_status, total_courts, indoor_courts, has_perk, in_quest, player_score")
      .eq("id", club.id)
      .single(),
    db.rpc("club_cards"),
  ]);
  const card = must("Check card", cards)?.find((c) => c.club_id === club.id);
  console.log(`${club.name} (${club.slug}): ${action} done.`);
  console.log({
    ...must("Check pin", pin),
    tier: card?.tier ?? "none",
    photosOnCard: (card?.photos as unknown[] | undefined)?.length ?? 0,
  });
}

main().catch((e) => {
  console.error(`::error::${e instanceof Error ? e.message : e}`);
  process.exit(1);
});
