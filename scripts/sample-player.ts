/**
 * Fills one player's account with sample scans so the coins, city quests, levels and streak can be seen in
 * the app, and takes them off again.
 *
 *   npx tsx scripts/sample-player.ts <handle> dry-run   (says which clubs it would use, changes nothing)
 *   npx tsx scripts/sample-player.ts <handle> load
 *   npx tsx scripts/sample-player.ts <handle> places    (keeps the scans, adds county and country quests)
 *   npx tsx scripts/sample-player.ts <handle> remove
 *
 * load: 17 different clubs, up to six of them in York, over the last seven weeks. XP, coins, levels and quest
 * steps come from the game's own rules. City quests normally wait for five partner clubs, so the ones these
 * scans reach are opened early, FOR EVERYONE, by moving them out of the "Local hunts" group that
 * sync_place_quests() looks after.
 * places: opens the county and country quests the player's clubs reach, the same way (load does this too).
 * remove: deletes the sample scans and everything they earned, hides those place quests again and works the
 * account out afresh from any real scans.
 * Both are safe to re-run. Sample scans have flag_reason "sample".
 * Env: NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SECRET_KEY.
 */
import { createClient } from "@supabase/supabase-js";
import type { Database } from "../src/lib/database.types";

const MARK = "sample";
const TOTAL = 17;
const HOME = { slug: "city-york", most: 6, least: 5, lat: 53.96, lng: -1.08, reach: 25 };
/** Places for the other coins, best first. */
const CITIES = ["manchester", "edinburgh", "glasgow", "birmingham", "bristol", "leeds", "sheffield"];
/** One club each, to spread the rest around the UK. */
const SPREAD = [
  "south-london",
  "cardiff",
  "belfast",
  "newcastle-upon-tyne",
  "newcastle",
  "norwich",
  "brighton",
  "southampton",
  "plymouth",
  "liverpool",
];
/** City quests sit here while they're open early. */
const OPEN = "City hunts";
const LOCKED = "Local hunts";
/** The same for the county and country quests. */
const OPEN_KIND: Record<string, string> = { county: "County hunts", country: "Country hunts" };
const DAY = 86_400_000;

type Group = "home" | "a" | "b" | "spread";
/** Days ago, then the clubs scanned that day: every club in "a" and "b" at once, the others by number. */
const TRIPS: [number, [Group, number[]]][] = [
  [47, ["home", [0, 1]]],
  [40, ["home", [0, 2]]],
  [37, ["a", [0, 1, 2, 3, 4]]],
  [33, ["home", [0, 3]]],
  [30, ["b", [0, 1, 2, 3, 4]]],
  [26, ["home", [0, 1]]],
  [22, ["spread", [0, 1]]],
  [19, ["home", [1, 4]]],
  [15, ["spread", [2, 3]]],
  [12, ["home", [0, 5]]],
  [8, ["spread", [4, 5, 6, 7, 8, 9]]],
  [5, ["home", [2]]],
  [1, ["home", [0]]],
];

const [handle, action] = process.argv.slice(2);
if (!handle || !/^[A-Za-z0-9_]{3,24}$/.test(handle) || !["dry-run", "load", "places", "remove"].includes(action)) {
  console.error("Usage: sample-player.ts <handle> dry-run|load|places|remove");
  process.exit(1);
}
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const secret = process.env.SUPABASE_SECRET_KEY;
if (!url || !secret) throw new Error("Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SECRET_KEY");
const db = createClient<Database>(new URL(url).origin, secret, { auth: { persistSession: false } });

/** Unwraps a Supabase answer, stopping the run on any error. */
function must<T>(what: string, res: { data: T; error: { message: string } | null }): T {
  if (res.error) throw new Error(`${what}: ${res.error.message}`);
  return res.data;
}

type Club = { id: number; name: string; town: string | null; lat: number; lng: number };

/** Listed clubs by city slug, from the towns each club is tagged with. */
async function clubsByCity() {
  const cities = must("Read cities", await db.from("areas").select("id, slug").eq("kind", "city")) ?? [];
  const slug = new Map(cities.map((c) => [c.id, c.slug]));
  const pins: Club[] = [];
  const tags: { club_id: number; area_id: number }[] = [];
  for (let from = 0; ; from += 1000) {
    const page =
      must(
        "Read clubs",
        await db
          .from("club_map_pins")
          .select("id, name, town, lat, lng")
          .order("id")
          .range(from, from + 999),
      ) ?? [];
    pins.push(...(page as Club[]));
    if (page.length < 1000) break;
  }
  for (let from = 0; ; from += 1000) {
    const page =
      must(
        "Read towns",
        await db
          .from("club_areas")
          .select("club_id, area_id")
          .order("club_id")
          .order("area_id")
          .range(from, from + 999),
      ) ?? [];
    tags.push(...page);
    if (page.length < 1000) break;
  }
  const club = new Map(pins.map((p) => [p.id, p]));
  const by = new Map<string, Club[]>();
  for (const t of tags) {
    const s = slug.get(t.area_id);
    const c = club.get(t.club_id);
    if (s && c) by.set(s, [...(by.get(s) ?? []), c]);
  }
  return { by, pins };
}

const milesFromHome = (c: Club) =>
  Math.hypot((c.lat - HOME.lat) * 69, (c.lng - HOME.lng) * 69 * Math.cos((HOME.lat * Math.PI) / 180));

/** The clubs for each group. York shows one metal; the other two cities show the metals it doesn't. */
async function pick() {
  const { by, pins } = await clubsByCity();
  const inHome = (by.get(HOME.slug) ?? []).slice(0, HOME.most);
  const home = [...inHome];
  if (home.length < HOME.least)
    home.push(
      ...pins
        .filter((p) => !home.some((h) => h.id === p.id) && milesFromHome(p) <= HOME.reach)
        .sort((x, y) => milesFromHome(x) - milesFromHome(y))
        .slice(0, HOME.least - home.length),
    );
  const metalOf = (n: number) => (n >= 5 ? 5 : n);
  const sizes = [5, 4, 3].filter((n) => n !== metalOf(inHome.length)).slice(0, 2);
  if (inHome.length >= 5) sizes.splice(0, 2, 4, 3);
  const used = new Set(home.map((c) => c.id));
  const cities: { slug: string; clubs: Club[] }[] = [];
  for (const n of sizes) {
    const found = CITIES.map((c) => `city-${c}`).find(
      (s) =>
        !cities.some((x) => x.slug === s) && (by.get(s) ?? []).filter((c) => !used.has(c.id)).length >= n,
    );
    if (!found) throw new Error(`No city has ${n} listed clubs.`);
    const clubs = by
      .get(found)!
      .filter((c) => !used.has(c.id))
      .slice(0, n);
    clubs.forEach((c) => used.add(c.id));
    cities.push({ slug: found, clubs });
  }
  const spread = SPREAD.map((c) => by.get(`city-${c}`)?.find((x) => !used.has(x.id)))
    .filter((c): c is Club => !!c)
    .slice(0, TOTAL - used.size);
  if (used.size + spread.length < TOTAL)
    throw new Error(`Only ${used.size + spread.length} clubs to choose from.`);
  const quests = [...(inHome.length >= 3 ? [HOME.slug] : []), ...cities.map((c) => c.slug)].map(
    (s) => `hunt-${s}`,
  );
  return {
    groups: { home, a: cities[0]!.clubs, b: cities[1]!.clubs, spread },
    quests,
    inHome: inHome.length,
  };
}

type Picked = Awaited<ReturnType<typeof pick>>;

function scansFor(user: string, { groups }: Picked) {
  const today = Date.parse(`${new Date().toISOString().slice(0, 10)}T00:00:00Z`);
  return TRIPS.flatMap(([ago, [group, which]]) =>
    which
      .map((i) => groups[group][i])
      .filter((c) => !!c)
      .map((c, i) => {
        const at = new Date(today - ago * DAY + (10 + i) * 3_600_000).toISOString();
        return {
          user_id: user,
          club_id: c.id,
          method: "location" as const,
          scanned_at: at,
          scan_day: at.slice(0, 10),
          distance_m: 20,
          accuracy_m: 10,
          flag_reason: MARK,
        };
      }),
  );
}

async function openQuests(slugs: string[]) {
  must(
    "Open city quests",
    await db
      .from("quests")
      .update({ published: true, category: OPEN })
      .in("slug", slugs)
      .eq("published", false)
      .eq("category", LOCKED),
  );
  const open =
    must(
      "Check city quests",
      await db.from("quests").select("slug").in("slug", slugs).eq("published", true),
    ) ?? [];
  const missing = slugs.filter((s) => !open.some((q) => q.slug === s));
  if (missing.length) throw new Error(`These city quests didn't open: ${missing.join(", ")}`);
}

/** Opens the county and country quest for every place where the player has 3 or more clubs. */
async function openPlaces(user: string) {
  const scans =
    must("Read clubs", await db.from("scans").select("club_id").eq("user_id", user).eq("flagged", false)) ?? [];
  const clubs = [...new Set(scans.map((x) => x.club_id))];
  const tags =
    must(
      "Read places",
      await db.from("club_areas").select("club_id, areas!inner(slug, kind)").in("club_id", clubs),
    ) ?? [];
  const places = new Map<string, { kind: string; n: number }>();
  for (const { areas: a } of tags)
    if (OPEN_KIND[a.kind]) places.set(a.slug, { kind: a.kind, n: (places.get(a.slug)?.n ?? 0) + 1 });
  for (const [slug, p] of places) {
    if (p.n < 3) continue;
    must(
      `Open ${slug}`,
      await db
        .from("quests")
        .update({ published: true, category: OPEN_KIND[p.kind] })
        .eq("slug", `hunt-${slug}`)
        .eq("published", false)
        .eq("category", LOCKED),
    );
    say(`${slug}: ${p.n} clubs`);
  }
  must("Work out progress", await db.rpc("refresh_quest_progress", { target_user: user }));
}

async function lockQuests() {
  must(
    "Hide place quests",
    await db
      .from("quests")
      .update({ published: false, category: LOCKED })
      .in("category", [OPEN, ...Object.values(OPEN_KIND)])
      .like("slug", "hunt-%"),
  );
  must("Sync city quests", await db.rpc("sync_place_quests"));
}

async function remove(user: string) {
  await lockQuests();
  const scans =
    must(
      "Find sample scans",
      await db.from("scans").select("id").eq("user_id", user).eq("flag_reason", MARK),
    ) ?? [];
  if (!scans.length) return 0;
  const ids = scans.map((s) => s.id);
  // Everything the player has earned since the first sample scan went in is worked out afresh.
  const first = must(
    "Find when it was loaded",
    await db
      .from("xp_events")
      .select("created_at")
      .in("scan_id", ids)
      .order("created_at")
      .limit(1)
      .maybeSingle(),
  );
  must("Remove scans", await db.from("scans").delete().in("id", ids));
  if (first) {
    const since = first.created_at;
    must(
      "Remove prize notes",
      await db
        .from("player_notifications")
        .delete()
        .eq("user_id", user)
        .gte("created_at", since)
        .in("kind", ["prize_held", "prize_expiring", "prize_released"]),
    );
    must(
      "Remove held prizes",
      await db.from("held_rewards").delete().eq("user_id", user).gte("held_at", since),
    );
    must(
      "Hand back codes",
      await db
        .from("reward_codes")
        .update({ assigned_to: null, assigned_at: null, expires_at: null })
        .eq("assigned_to", user)
        .gte("assigned_at", since),
    );
    must(
      "Remove prize items",
      await db.from("player_items").delete().eq("user_id", user).eq("how", "prize").gte("acquired_at", since),
    );
    must("Remove badges", await db.from("user_badges").delete().eq("user_id", user).gte("earned_at", since));
    must(
      "Remove quest XP",
      await db.from("xp_events").delete().eq("user_id", user).eq("reason", "quest").gte("created_at", since),
    );
    must(
      "Remove coins",
      await db
        .from("coin_events")
        .delete()
        .eq("user_id", user)
        .in("reason", ["quest", "level_up"])
        .gte("created_at", since),
    );
    must(
      "Remove quest steps",
      await db.from("quest_progress").delete().eq("user_id", user).gte("updated_at", since),
    );
    // Coins already spent in the Shop can't go below nothing.
    const left = (
      must("Count coins", await db.from("coin_events").select("amount").eq("user_id", user)) ?? []
    ).reduce((n, e) => n + e.amount, 0);
    if (left < 0)
      must(
        "Square up coins",
        await db.from("coin_events").insert({ user_id: user, amount: -left, reason: "adjustment" }),
      );
  }
  must("Work out progress", await db.rpc("refresh_quest_progress", { target_user: user }));
  return ids.length;
}

async function load(user: string, picked: Picked) {
  await remove(user);
  await openQuests(picked.quests);
  // One at a time and in order, as if each had just been scanned.
  for (const s of scansFor(user, picked)) must("Add scan", await db.from("scans").insert(s));
  await openPlaces(user);
}

async function report(user: string) {
  const [p, scans, quests] = await Promise.all([
    db.from("player_progress").select("xp, level, coins").eq("user_id", user).maybeSingle(),
    db.from("scans").select("club_id").eq("user_id", user),
    db.from("quest_progress").select("tier, completed_at, quests(slug)").eq("user_id", user),
  ]);
  const at = must("Read progress", p);
  const visits = must("Read scans", scans) ?? [];
  const steps = (must("Read quests", quests) ?? [])
    .filter((q) => q.tier)
    .map((q) => `${q.quests?.slug} ${q.tier}`);
  const finished = (quests.data ?? []).filter((q) => q.completed_at).length;
  say(
    `Level ${at?.level ?? 1}, ${at?.xp ?? 0} XP, ${at?.coins ?? 0} coins, ${new Set(visits.map((v) => v.club_id)).size} clubs, ${visits.length} scans, ${finished} quests finished. ${steps.join(", ")}`,
  );
}

const say = (line: string) => console.log(`::notice::${line}`);

async function main() {
  const player = must(
    "Find player",
    await db.from("profiles").select("id").eq("handle", handle).maybeSingle(),
  );
  if (!player) throw new Error(`No player is called ${handle}.`);
  if (action === "remove") {
    say(`Took off ${await remove(player.id)} sample scans.`);
  } else if (action === "places") {
    await openPlaces(player.id);
  } else {
    const picked = await pick();
    const names = (cs: Club[]) => cs.map((c) => `${c.name} (${c.town ?? "no town"})`).join("; ");
    const { home, a, b, spread } = picked.groups;
    say(`York ${home.length}, ${picked.inHome} of them tagged York: ${names(home)}`);
    say(`${picked.quests.join(", ")}. ${names(a)} | ${names(b)} | ${names(spread)}`);
    const partOf =
      must(
        "Check for real scans",
        await db
          .from("scans")
          .select("id")
          .eq("user_id", player.id)
          .or(`flag_reason.is.null,flag_reason.neq.${MARK}`),
      ) ?? [];
    const pro = must(
      "Check plan",
      await db.from("pro_memberships").select("status").eq("user_id", player.id).maybeSingle(),
    );
    say(`Real scans already there: ${partOf.length}. Hunter Pro: ${pro?.status ?? "no"}.`);
    if (action === "dry-run") return;
    await load(player.id, picked);
  }
  await report(player.id);
}

main().catch((e) => {
  console.error(`::error::${e instanceof Error ? e.message : e}`);
  process.exit(1);
});
