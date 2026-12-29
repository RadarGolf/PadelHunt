/**
 * Ten test players in York for one player to try the app with: six in the player's Crew, four in a Rival
 * Crew, and all ten their friends. REMOVE BEFORE LAUNCH.
 *
 *   npx tsx scripts/sample-crew.ts <handle> crew-dry-run   (says what it would do, changes nothing)
 *   npx tsx scripts/sample-crew.ts <handle> crew-load      (safe to run again: only adds what's missing)
 *   npx tsx scripts/sample-crew.ts <handle> crew-matches   (starts matches for the player to answer)
 *   npx tsx scripts/sample-crew.ts <handle> crew-reply     (the test players answer whatever is waiting for them)
 *   npx tsx scripts/sample-crew.ts <handle> crew-remove
 *
 * Test players are known by app_metadata.sample = "crew" and an address nobody can own (.invalid). Nobody can
 * sign in as one: whenever this script acts as them it sets a new random password that is never shown or kept.
 * If the player has no Crew yet, one called "My Crew" is made with them as captain; remove leaves it alone.
 * Env: NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SECRET_KEY.
 */
import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import sharp from "sharp";
import { CANVAS, pickLayers, type ArtRow as Art, type HatType } from "../src/lib/wardrobe";
import type { Database, Json } from "../src/lib/database.types";

const MARK = "crew";
const RIVAL_NAME = "Rival Crew";
const DAY = 86_400_000;
const emailOf = (h: string) => `${h}@players.invalid`;

type Person = {
  handle: string;
  name: string;
  rival?: boolean;
  gender: "female" | "male";
  head: string;
  skin: string;
  hair: string;
  colour: string;
  eyes: string;
  top: string;
  bottoms: string;
  beard?: string;
  /** Days ago of each York scan; the club is the next one along each time. */
  scans: number[];
};
const PEOPLE: Person[] = [
  {
    handle: "test_amy",
    name: "Amy",
    gender: "female",
    head: "average",
    skin: "white",
    hair: "wavy-bob",
    colour: "blonde",
    eyes: "blue",
    top: "vest-orange",
    bottoms: "tennis-skirt-black",
    scans: [33, 26, 19, 12, 6, 2],
  },
  {
    handle: "test_ben",
    name: "Ben",
    gender: "male",
    head: "round",
    skin: "tanned",
    hair: "short-crop",
    colour: "brown",
    eyes: "green",
    top: "classic-tee",
    bottoms: "court-shorts",
    scans: [28, 14, 3],
  },
  {
    handle: "test_chloe",
    name: "Chloe",
    gender: "female",
    head: "round",
    skin: "black",
    hair: "curly-bob",
    colour: "black",
    eyes: "dark-brown",
    top: "vest-white",
    bottoms: "tennis-skirt-orange",
    scans: [21, 8],
  },
  {
    handle: "test_dan",
    name: "Dan",
    gender: "male",
    head: "chiseled",
    skin: "white",
    hair: "mullet",
    colour: "ginger",
    eyes: "blue",
    top: "vest-black",
    bottoms: "court-shorts",
    beard: "moustache",
    scans: [30, 23, 16, 9, 1],
  },
  {
    handle: "test_ella",
    name: "Ella",
    gender: "female",
    head: "thin",
    skin: "tanned",
    hair: "braided-ponytail",
    colour: "brown",
    eyes: "green",
    top: "classic-tee",
    bottoms: "tennis-skirt-white",
    scans: [17, 4],
  },
  {
    handle: "test_finn",
    name: "Finn",
    gender: "male",
    head: "thin",
    skin: "black",
    hair: "buzz-cut",
    colour: "black",
    eyes: "dark-brown",
    top: "vest-orange",
    bottoms: "court-shorts",
    beard: "short",
    scans: [11],
  },
  {
    handle: "test_grace",
    name: "Grace",
    rival: true,
    gender: "female",
    head: "chiseled",
    skin: "white",
    hair: "pixie",
    colour: "ginger",
    eyes: "green",
    top: "vest-black",
    bottoms: "tennis-skirt-orange",
    scans: [31, 24, 13, 5, 1],
  },
  {
    handle: "test_harry",
    name: "Harry",
    rival: true,
    gender: "male",
    head: "average",
    skin: "brown",
    hair: "middle-part",
    colour: "black",
    eyes: "dark-brown",
    top: "vest-white",
    bottoms: "court-shorts",
    beard: "goatee",
    scans: [27, 10, 3],
  },
  {
    handle: "test_isla",
    name: "Isla",
    rival: true,
    gender: "female",
    head: "average",
    skin: "brown",
    hair: "long-fringe",
    colour: "black",
    eyes: "dark-brown",
    top: "vest-orange",
    bottoms: "tennis-skirt-white",
    scans: [18, 7],
  },
  {
    handle: "test_jack",
    name: "Jack",
    rival: true,
    gender: "male",
    head: "round",
    skin: "white",
    hair: "short-spiky",
    colour: "blonde",
    eyes: "blue",
    top: "classic-tee",
    bottoms: "court-shorts",
    scans: [15],
  },
];

const [handle, action] = process.argv.slice(2);
if (
  !handle ||
  !/^[A-Za-z0-9_]{3,24}$/.test(handle) ||
  !/^crew-(dry-run|load|matches|reply|remove)$/.test(action ?? "")
) {
  console.error("Usage: sample-crew.ts <handle> crew-dry-run|crew-load|crew-matches|crew-reply|crew-remove");
  process.exit(1);
}
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const secret = process.env.SUPABASE_SECRET_KEY;
if (!url || !secret) throw new Error("Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SECRET_KEY");
type Db = SupabaseClient<Database>;
const connect = (): Db =>
  createClient<Database>(new URL(url).origin, secret, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
const db = connect();
const say = (line: string) => console.log(`::notice::${line}`);

/** Unwraps a Supabase answer, stopping the run on any error. */
function must<T>(what: string, res: { data: T; error: { message: string } | null }): T {
  if (res.error) throw new Error(`${what}: ${res.error.message}`);
  return res.data;
}

/** The test players that exist, by handle. Only accounts this script made count. */
async function testers() {
  const found = new Map<string, string>();
  for (let page = 1; ; page++) {
    const { data, error } = await db.auth.admin.listUsers({ page, perPage: 200 });
    if (error) throw new Error(`Read accounts: ${error.message}`);
    for (const u of data.users) {
      const h = u.email?.replace(/@players\.invalid$/, "");
      if (u.app_metadata?.sample === MARK && h && h !== u.email) found.set(h, u.id);
    }
    if (data.users.length < 200) return found;
  }
}

/** Acts as a test player, through the same calls the app makes. */
async function signIn(h: string, id: string): Promise<Db> {
  const password = randomBytes(32).toString("base64url");
  const set = await db.auth.admin.updateUserById(id, { password });
  if (set.error) throw new Error(`Get ${h} ready: ${set.error.message}`);
  const as = connect();
  const { error } = await as.auth.signInWithPassword({ email: emailOf(h), password });
  if (error) throw new Error(`Act as ${h}: ${error.message}`);
  return as;
}

async function yorkClubs() {
  const york = must("Find York", await db.from("areas").select("id").eq("slug", "city-york").single())!;
  const tags =
    must("Read York clubs", await db.from("club_areas").select("club_id").eq("area_id", york.id)) ?? [];
  const clubs =
    must(
      "Read clubs",
      await db
        .from("club_map_pins")
        .select("id, name")
        .in(
          "id",
          tags.map((t) => t.club_id),
        )
        .order("id"),
    ) ?? [];
  if (!clubs.length) throw new Error("No listed clubs in York.");
  return { york: york.id, clubs: clubs as { id: number; name: string }[] };
}

async function crewOf(user: string) {
  const m = must(
    "Find Crew",
    await db
      .from("crew_members")
      .select("crew_id, crews(name, captain)")
      .eq("user_id", user)
      .is("left_at", null)
      .maybeSingle(),
  );
  if (!m) return null;
  const { count } = await db
    .from("crew_members")
    .select("id", { count: "exact", head: true })
    .eq("crew_id", m.crew_id)
    .is("left_at", null);
  return { id: m.crew_id, name: m.crews?.name ?? "", captain: m.crews?.captain ?? null, size: count ?? 0 };
}

type Kit = {
  items: Map<
    string,
    { id: number; head: string | null; gender: string | null; hat_type: string | null; long_sleeves: boolean }
  >;
  art: Art[];
};
async function wardrobe(): Promise<Kit> {
  const items =
    must(
      "Read items",
      await db.from("items").select("id, slug, head, gender, hat_type, long_sleeves").eq("active", true),
    ) ?? [];
  const art: Art[] = [];
  for (let from = 0; ; from += 1000) {
    const page =
      must(
        "Read pictures",
        await db
          .from("item_art")
          .select("*")
          .order("id")
          .range(from, from + 999),
      ) ?? [];
    art.push(...(page as Art[]));
    if (page.length < 1000) break;
  }
  return { items: new Map(items.map((i) => [i.slug, i])), art };
}

const HEAD = { cx: 0.5, cy: 0.348, size: 0.472 };

async function dress(p: Person, id: string, as: Db, kit: Kit) {
  const item = (slug: string) => {
    const i = kit.items.get(slug);
    if (!i) throw new Error(`No item called ${slug}`);
    return i;
  };
  const body = item(`head-${p.head}-${p.gender}`);
  const worn: Record<string, number> = {
    hair: item(`hair-${p.hair}`).id,
    top: item(`top-${p.top}`).id,
    bottoms: item(`bottoms-${p.bottoms}`).id,
    socks: item("socks-crew").id,
    shoes: item("shoes-court").id,
    racket: item("racket-starter").id,
    ...(p.beard ? { beard: item(`beard-${p.beard}`).id } : {}),
  };
  must(
    `Dress ${p.name}`,
    await as.rpc("save_look", {
      look: {
        body: body.id,
        skin: p.skin,
        hair_colour: p.colour,
        eye_colour: p.eyes,
        expression: "neutral",
        worn,
      } as Json,
    }),
  );
  const layers = pickLayers(kit.art, new Set([body.id, ...Object.values(worn)]), {
    gender: p.gender,
    head: body.head ?? "",
    skin: p.skin,
    expression: "neutral",
    hair_colour: p.colour,
    eye_colour: p.eyes,
    hat: null as HatType | null,
    long_sleeves: false,
  });
  // The app's own drawing, at half size.
  const k = 0.5;
  const W = CANVAS.w * k;
  const H = CANVAS.h * k;
  const parts = await Promise.all(
    layers.map(async (a) => ({
      input: await sharp(readFileSync(`public/character/v2/l/${a.path.replace(/^site:/, "")}.webp`))
        .resize(Math.max(1, Math.round(a.w * k)), Math.max(1, Math.round(a.h * k)), { fit: "fill" })
        .toBuffer(),
      left: Math.round(a.x * k),
      top: Math.round(a.y * k),
    })),
  );
  const whole = await sharp({ create: { width: W, height: H, channels: 4, background: "#00000000" } })
    .composite(parts)
    .png()
    .toBuffer();
  const side = Math.round(HEAD.size * W);
  const face = await sharp(whole)
    .extract({
      left: Math.round((HEAD.cx - HEAD.size / 2) * W),
      top: Math.round((HEAD.cy - HEAD.size / 2) * W),
      width: side,
      height: side,
    })
    .flatten({ background: "#1C1817" })
    .png()
    .toBuffer();
  const webp = (b: Buffer, height: number) => sharp(b).resize({ height }).webp({ quality: 85 }).toBuffer();
  const stamp = Date.now();
  const full = `${id}/look-${stamp}.webp`;
  const head = `${id}/head-${stamp}.webp`;
  for (const [path, bytes] of [
    [full, await webp(whole, 1000)],
    [head, await webp(face, 512)],
    [head.replace(/\.webp$/, "-icon.webp"), await webp(face, 160)],
  ] as const)
    must(
      `Save ${p.name}'s picture`,
      await as.storage
        .from("avatars")
        .upload(path, bytes, { contentType: "image/webp", cacheControl: "31536000" }),
    );
  must(`Use ${p.name}'s picture`, await as.rpc("set_look_pictures", { full_path: full, head }));
}

async function load(me: string) {
  const { york, clubs } = await yorkClubs();
  const have = await testers();
  const kit = await wardrobe();
  let mine = await crewOf(me);
  const max = must(
    "Read Crew size",
    await db.from("settings").select("value").eq("key", "crew.max_members").maybeSingle(),
  );
  const missing = PEOPLE.filter((p) => !p.rival && !have.has(p.handle)).length;
  if (mine && mine.size + missing > Number(max?.value ?? 12))
    throw new Error(`${mine.name} has no room for ${missing} more.`);
  for (const p of PEOPLE) {
    if (have.has(p.handle)) continue;
    const { data, error } = await db.auth.admin.createUser({
      email: emailOf(p.handle),
      password: randomBytes(32).toString("base64url"),
      email_confirm: true,
      app_metadata: { sample: MARK },
      user_metadata: { name: p.name },
    });
    if (error) throw new Error(`Add ${p.name}: ${error.message}`);
    have.set(p.handle, data.user.id);
  }
  const id = (p: Person) => have.get(p.handle)!;
  if (!mine) {
    const made = must(
      "Start a Crew",
      await db.from("crews").insert({ name: "My Crew", captain: me }).select("id").single(),
    )!;
    must("Join it", await db.from("crew_members").insert({ crew_id: made.id, user_id: me }));
    mine = (await crewOf(me))!;
  }
  let rival = (await crewOf(id(PEOPLE.find((p) => p.rival)!)))?.id;
  if (!rival)
    rival = must(
      "Start the Rival Crew",
      await db
        .from("crews")
        .insert({ name: RIVAL_NAME, captain: id(PEOPLE.find((p) => p.rival)!) })
        .select("id")
        .single(),
    )!.id;

  const today = Date.parse(`${new Date().toISOString().slice(0, 10)}T00:00:00Z`);
  for (const [n, p] of PEOPLE.entries()) {
    const uid = id(p);
    must(
      `Set up ${p.name}`,
      await db
        .from("profiles")
        .update({
          handle: p.handle,
          display_name: p.name,
          is_public: true,
          home_area_id: york,
          home_area_set_at: new Date().toISOString(),
          home_club_id: clubs[n % clubs.length]!.id,
          home_club_set_at: new Date().toISOString(),
        })
        .eq("id", uid),
    );
    must(`Set up ${p.name}`, await db.from("player_details").upsert({ user_id: uid, gender: p.gender }));
    if (!(await crewOf(uid)))
      must(
        `Put ${p.name} in a Crew`,
        await db.from("crew_members").insert({ crew_id: p.rival ? rival : mine.id, user_id: uid }),
      );
    const tie = must(
      "Read friends",
      await db
        .from("friendships")
        .select("requester, status")
        .or(`and(requester.eq.${uid},addressee.eq.${me}),and(requester.eq.${me},addressee.eq.${uid})`)
        .maybeSingle(),
    );
    const accepted = { status: "accepted", accepted_at: new Date().toISOString() };
    if (!tie)
      must(
        `Make ${p.name} a friend`,
        await db.from("friendships").insert({ requester: uid, addressee: me, ...accepted }),
      );
    else if (tie.status !== "accepted")
      must(
        `Make ${p.name} a friend`,
        await db
          .from("friendships")
          .update(accepted)
          .eq("requester", tie.requester)
          .eq("addressee", tie.requester === me ? uid : me),
      );
    // Everyone is free on Tuesday and Thursday evenings and Saturday mornings, plus a day of their own.
    must(
      `Free days for ${p.name}`,
      await db.from("free_weekly").upsert(
        [
          ...new Map([
            [2, "evening"],
            [4, "evening"],
            [6, "morning"],
            [[1, 3, 5, 7][n % 4]!, "evening"],
          ] as [number, string][]),
        ].map(([weekday, part]) => ({ user_id: uid, weekday, part })),
      ),
    );
    const { count } = await db.from("scans").select("id", { count: "exact", head: true }).eq("user_id", uid);
    if (!count)
      for (const [i, ago] of p.scans.entries()) {
        const at = new Date(today - ago * DAY + (10 + (n % 8)) * 3_600_000).toISOString();
        must(
          `Scan for ${p.name}`,
          await db.from("scans").insert({
            user_id: uid,
            club_id: clubs[(n + i) % clubs.length]!.id,
            method: "location",
            scanned_at: at,
            scan_day: at.slice(0, 10),
            distance_m: 20,
            accuracy_m: 10,
            flag_reason: "sample",
          }),
        );
      }
    const look = must(
      "Read look",
      await db.from("player_looks").select("avatar_path").eq("user_id", uid).maybeSingle(),
    );
    if (!look?.avatar_path) await dress(p, uid, await signIn(p.handle, uid), kit);
  }
}

/** Two matches with something for the player to do: one inside their Crew to answer, one challenge from the Rival. */
async function matches(me: string) {
  const have = await testers();
  const mine = await crewOf(me);
  const amy = have.get("test_amy");
  const grace = have.get("test_grace");
  if (!mine || !amy || !grace) throw new Error("Run crew-load first.");
  const { clubs } = await yorkClubs();
  const club = must("Find club", await db.from("clubs").select("slug").eq("id", clubs[0]!.id).single())!.slug;
  const evening = new Date();
  evening.setUTCDate(evening.getUTCDate() + 3);
  evening.setUTCHours(19, 0, 0, 0);
  const asAmy = await signIn("test_amy", amy);
  const inside = must(
    "Start a Crew Match",
    await asAmy.rpc("start_match", { partner: handle!, against: ["test_ben", "test_chloe"] }),
  ) as { result: string; id?: string };
  say(`Crew Match: ${inside.result}`);
  if (inside.id)
    must(
      "Suggest a time",
      await asAmy.rpc("suggest_match_time", {
        match: inside.id,
        club_slug: club,
        starts: evening.toISOString(),
      }),
    );
  const asGrace = await signIn("test_grace", grace);
  const out = must(
    "Send a challenge",
    await asGrace.rpc("start_match", { partner: "test_harry", rival: mine.id }),
  ) as { result: string };
  say(`Challenge from ${RIVAL_NAME}: ${out.result}`);
}

/** Every test player answers what's waiting for them: challenges, times, scores and game invites. */
async function reply() {
  const have = await testers();
  const ids = [...have.values()];
  const nameOf = new Map([...have].map(([h, id]) => [id, h]));
  const sessions = new Map<string, Db>();
  const as = async (id: string) => {
    if (!sessions.has(id)) sessions.set(id, await signIn(nameOf.get(id)!, id));
    return sessions.get(id)!;
  };
  let n = 0;
  const invites =
    must(
      "Read game invites",
      await db
        .from("game_players")
        .select("game_id, user_id, games!inner(starts_at, cancelled_at)")
        .in("user_id", ids)
        .eq("status", "invited"),
    ) ?? [];
  for (const g of invites) {
    if (g.games.cancelled_at || Date.parse(g.games.starts_at) < Date.now()) continue;
    const res = must(
      "Answer a game",
      await (await as(g.user_id)).rpc("answer_game", { game: g.game_id, answer: "in" }),
    );
    say(`${nameOf.get(g.user_id)} answered a game: ${res}`);
    n++;
  }

  const open = await db
    .from("matches")
    .select("*, match_players(user_id, answer)")
    .in("status", ["choosing", "asking", "on", "done"])
    .is("confirmed_at", null);
  if (open.error) {
    say(`${n} answers. Matches aren't live yet.`);
    return;
  }
  for (const m of open.data) {
    const members =
      must(
        "Read Crews",
        await db
          .from("crew_members")
          .select("crew_id, user_id, crews(captain)")
          .in("crew_id", [m.crew_a, m.crew_b])
          .in("user_id", ids)
          .is("left_at", null),
      ) ?? [];
    if (m.status === "choosing") {
      const theirs = members
        .filter((x) => x.crew_id === m.crew_b)
        .sort((x) => (x.user_id === x.crews?.captain ? -1 : 0));
      const captain = theirs[0];
      if (!captain || captain.user_id !== captain.crews?.captain || theirs.length < 2) continue;
      const res = must(
        "Pick a pair",
        await (
          await as(captain.user_id)
        ).rpc("pick_match_pair", {
          match: m.id,
          pair: theirs.slice(0, 2).map((x) => nameOf.get(x.user_id)!),
        }),
      );
      say(`${nameOf.get(captain.user_id)} took on a challenge: ${res}`);
      n++;
    } else if (m.status === "done") {
      for (const x of members) {
        const res = must(
          "Confirm a score",
          await (await as(x.user_id)).rpc("answer_match_score", { match: m.id }),
        );
        if (res === "not_yours") continue;
        say(`${nameOf.get(x.user_id)} confirmed a score: ${res}`);
        n++;
        break;
      }
    } else if (m.starts_at && Date.parse(m.starts_at) > Date.now()) {
      for (const p of m.match_players) {
        if (!p.user_id || p.answer || !nameOf.has(p.user_id)) continue;
        const res = must(
          "Say yes",
          await (await as(p.user_id)).rpc("answer_match", { match: m.id, yes: true }),
        );
        say(`${nameOf.get(p.user_id)} said yes: ${res}`);
        n++;
      }
    }
  }
  say(`${n} answers.`);
}

async function remove() {
  const have = await testers();
  const ids = [...have.values()];
  if (!ids.length) return 0;
  const played = await db.from("match_players").select("match_id").in("user_id", ids);
  if (!played.error && played.data.length)
    must(
      "Remove matches",
      await db
        .from("matches")
        .delete()
        .in("id", [...new Set(played.data.map((m) => m.match_id))]),
    );
  const led =
    must(
      "Find their Crews",
      await db.from("crews").select("id, crew_members(user_id, left_at)").in("captain", ids),
    ) ?? [];
  // Only a Crew with nobody but test players in it.
  const gone = led.filter((c) => c.crew_members.every((m) => ids.includes(m.user_id))).map((c) => c.id);
  if (gone.length) must("Remove the Rival Crew", await db.from("crews").delete().in("id", gone));
  for (const id of ids) {
    const files = must("Find pictures", await db.storage.from("avatars").list(id)) ?? [];
    if (files.length)
      must("Remove pictures", await db.storage.from("avatars").remove(files.map((f) => `${id}/${f.name}`)));
    const { error } = await db.auth.admin.deleteUser(id);
    if (error) throw new Error(`Remove ${id}: ${error.message}`);
  }
  return ids.length;
}

async function report(me: string) {
  const have = await testers();
  const ids = [...have.values()];
  const mine = await crewOf(me);
  const grace = have.get("test_grace");
  const rival = grace ? await crewOf(grace) : null;
  const ties = ids.length
    ? (must(
        "Count friends",
        await db
          .from("friendships")
          .select("requester, addressee")
          .eq("status", "accepted")
          .or(`requester.eq.${me},addressee.eq.${me}`),
      ) ?? [])
    : [];
  const friends = ties.filter((t) => ids.includes(t.requester === me ? t.addressee : t.requester)).length;
  const scans = ids.length
    ? (await db.from("scans").select("id", { count: "exact", head: true }).in("user_id", ids)).count
    : 0;
  const pictures = ids.length
    ? (
        await db
          .from("player_looks")
          .select("user_id", { count: "exact", head: true })
          .in("user_id", ids)
          .not("head_path", "is", null)
      ).count
    : 0;
  say(
    `Test players: ${ids.length}, ${friends} of them friends, ${pictures} with pictures, ${scans} York scans.`,
  );
  say(
    `Your Crew: ${mine ? `${mine.name}, ${mine.size} members, ${mine.captain === me ? "you're captain" : "someone else is captain"}` : "none yet"}. Rival Crew: ${rival ? `${rival.name}, ${rival.size} members` : "none yet"}.`,
  );
}

async function main() {
  const player = must(
    "Find player",
    await db.from("profiles").select("id").eq("handle", handle!).maybeSingle(),
  );
  if (!player) throw new Error(`No player is called ${handle}.`);
  if (action === "crew-dry-run") {
    const { clubs } = await yorkClubs();
    say(`York clubs: ${clubs.map((c) => c.name).join("; ")}`);
  }
  if (action === "crew-load") await load(player.id);
  if (action === "crew-matches") await matches(player.id);
  if (action === "crew-reply") await reply();
  if (action === "crew-remove") say(`Removed ${await remove()} test players.`);
  await report(player.id);
}

main().catch((e) => {
  console.error(`::error::${e instanceof Error ? e.message : e}`);
  process.exit(1);
});
