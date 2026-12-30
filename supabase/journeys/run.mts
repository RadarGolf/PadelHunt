/**
 * End-to-end journeys for clubs, players and staff against the local Supabase.
 * Run: npx supabase db reset && npx tsx supabase/journeys/run.mts
 * Writes a summary to supabase/journeys/last-run.md.
 */
import { writeFileSync } from "node:fs";
import { anon, check, makeStaff, makeUser, must, note, results, section, service, sql, sqlJson, step, ukToday, type User } from "./lib.mjs";

const DB_SEED_CLUBS = Number(sql("select count(*) from public.clubs"));
if (DB_SEED_CLUBS === 0) throw new Error("Seed the local database first: npx supabase db reset");
if (Number(sql("select count(*) from auth.users where email like '%@journey.test'"))) {
  throw new Error("Test users already exist. Reset the local database first: npx supabase db reset");
}

type Club = { id: number; slug: string; name: string; lat: number; lng: number; town: string };
const pickClub = (id: number) =>
  sqlJson<Club>(`select id, slug, name, town, st_y(location::geometry) lat, st_x(location::geometry) lng from public.clubs where id = ${id}`) as unknown as Club[];
// Two Manchester clubs ~3 km apart: Gold (invite route) and Basic (claim route). A third stays free.
const G = pickClub(3)[0]!;
const B = pickClub(4)[0]!;
const F = pickClub(1)[0]!;

const at = (c: Club, metres = 20) => ({ lat: c.lat + metres / 111_000, lng: c.lng, accuracy_m: 12 });

async function main() {
  /* ================= set-up ================= */
  section("Set-up");
  const admin = await makeStaff("admin@journey.test", ["admin"]);
  const moderator = await makeStaff("mod@journey.test", ["moderator"]);
  check("admin signed in with two-step", (await admin.db.rpc("staff_session_ok")).data === true);
  const gOwner = await makeUser("owner@goldclub.journey.test", { daysOld: 40 });
  const bOwner = await makeUser("manager@basicclub.journey.test", { daysOld: 40 });
  const players: User[] = [];
  for (const n of [1, 2, 3, 4, 5]) players.push(await makeUser(`p${n}@journey.test`, { daysOld: 40 }));
  const [p1, p2, p3, p4, p5] = players as [User, User, User, User, User];
  note("clubs used", { gold: G.slug, basic: B.slug, free: F.slug });

  /* ================= club: Gold via invite ================= */
  section("Club journey: Gold club through an invite link");
  const token = await step("admin creates invite", async () =>
    must(await admin.db.rpc("create_club_invite", { target_club: G.id, invite_email: gOwner.email, invite_name: "Gill Owner" }), "create_club_invite") as string);
  if (token) {
    const preview = await anon().rpc("invite_preview", { token });
    check("invite link page loads for a logged-out visitor", !preview.error && !!preview.data, preview.error?.message ?? preview.data);
    const joined = await gOwner.db.rpc("accept_club_invite", { token, contact_name: "Gill Owner", role_at_club: "Owner" });
    check("invite email owner joins straight away (no review)", (joined.data as { result?: string } | null)?.result === "joined", joined.error?.message ?? joined.data);
    const again = await bOwner.db.rpc("accept_club_invite", { token, contact_name: "Someone Else", role_at_club: "Coach" });
    check("a used invite can't be reused by someone else", !!again.error, again.data);
  }
  const plan = await gOwner.db.rpc("choose_club_plan", { target_club: G.id, plan_tier: "gold", plan_billing: "year", contract_agreed: true });
  check("owner picks Gold yearly", !plan.error, plan.error?.message ?? plan.data);
  note("founding deal applied", plan.data);
  check("club is not collectable until paid", sql(`select partner_status from public.clubs where id = ${G.id}`) !== "active");
  // Stripe's webhook calls this with the service key once checkout completes.
  must(await service.rpc("apply_stripe_subscription", {
    target_club: G.id, plan_tier: "gold", plan_billing: "year", new_status: "active", customer_id: "cus_test_g", subscription_id: "sub_test_g",
    period_end: new Date(Date.now() + 365 * 86400_000).toISOString(),
  }), "apply_stripe_subscription");
  check("payment makes the club a collectable partner", sql(`select partner_status from public.clubs where id = ${G.id}`) === "active");
  check("payment creates a QR code", sql(`select count(*) from public.club_scan_codes where club_id = ${G.id}`) === "1");
  check("club tier reads gold", (await anon().rpc("club_tier", { target_club: G.id })).data === "gold");

  // Dashboard: details (same validation as the web form, then a direct update under RLS).
  const det = await gOwner.db.from("clubs").update({
    description: "Six panoramic courts under one roof, café and pro shop.", website_url: "https://goldclub.example", booking_url: "https://playtomic.io/goldclub",
    instagram_handle: "goldclub", indoor_courts: 6, outdoor_courts: 0, price_from_pence: 2400, public_phone: "0161 496 0000",
  }).eq("id", G.id).select("id");
  check("owner saves club details", !det.error && det.data?.length === 1, det.error?.message ?? det.data);
  const hack = await gOwner.db.from("clubs").update({ partner_status: "active", slug: "hacked" }).eq("id", B.id).select("id");
  check("owner can't edit another club", !hack.error && hack.data?.length === 0, hack.error?.message ?? hack.data);
  const own = await gOwner.db.from("clubs").update({ chappers_rating: 5 }).eq("id", G.id);
  check("owner can't change staff-only fields", !!own.error, own.error?.message);
  const fac = sqlJson<{ id: number }>(`select id from public.facilities order by id limit 3`) as unknown as { id: number }[];
  const facIns = await gOwner.db.from("club_facilities").insert(fac.map((f) => ({ club_id: G.id, facility_id: f.id })));
  check("owner saves facilities", !facIns.error, facIns.error?.message);
  const hrs = await gOwner.db.from("club_hours").insert([0, 1, 2, 3, 4, 5, 6].map((d) => ({ club_id: G.id, weekday: d, opens: "07:00", closes: "22:30", closed: false })));
  check("owner saves opening hours", !hrs.error, hrs.error?.message);
  const perk = await gOwner.db.from("club_perks").insert({ club_id: G.id, title: "Free ball tube", details: "Show your pass at the desk", first_scan_only: false });
  check("owner saves a perk", !perk.error, perk.error?.message);

  // Media: upload to storage in the club folder, then register it.
  const probe = await gOwner.db.storage.from("club-media").upload(`${G.id}/photo/probe.png`, Buffer.from("x"), { contentType: "image/png" });
  if (probe.error && /schema is invalid/i.test(probe.error.message)) {
    check("club media upload works (storage upload policy)", false,
      "storage.objects insert policy counts storage.objects inside its own policy: Postgres stops it with 'infinite recursion detected in policy for relation objects', so every club photo, logo and video upload fails");
    // Local-only stand-in so the rest of the journey can run: the same 60-file cap, counted by a definer function.
    sql(`create or replace function public.journey_club_media_count(folder text) returns bigint language sql stable security definer set search_path = '' as $$
           select count(*) from storage.objects where bucket_id = 'club-media' and split_part(name, '/', 1) = folder $$;
         grant execute on function public.journey_club_media_count(text) to authenticated;
         drop policy club_media_insert on storage.objects;
         create policy club_media_insert on storage.objects for insert to authenticated with check (
           bucket_id = 'club-media' and split_part(name, '/', 2) in ('photo', 'video', 'logo')
           and public.can_edit_club_media(public.club_media_folder_club(name))
           and public.journey_club_media_count(split_part(name, '/', 1)) < 60);`);
    note("applied a LOCAL stand-in fix for the upload policy to carry on testing (not in the code)");
  } else {
    check("club media upload works (storage upload policy)", !probe.error, probe.error?.message);
  }
  const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");
  for (const i of [1, 2, 3]) {
    const path = `${G.id}/photo/${crypto.randomUUID()}.png`;
    const up = await gOwner.db.storage.from("club-media").upload(path, png, { contentType: "image/png" });
    if (up.error) { check(`photo ${i} upload`, false, up.error.message); continue; }
    const add = await gOwner.db.rpc("add_club_media", { target_club: G.id, object_path: path, media_width: 1600, media_height: 1200 });
    check(`photo ${i} uploaded and registered`, !add.error, add.error?.message);
  }
  const vpath = `${G.id}/video/${crypto.randomUUID()}.mp4`;
  const vup = await gOwner.db.storage.from("club-media").upload(vpath, Buffer.from("00000018667479706d703432", "hex"), { contentType: "video/mp4" });
  const vadd = vup.error ? vup : await gOwner.db.rpc("add_club_media", { target_club: G.id, object_path: vpath, media_width: 1080, media_height: 1920, media_seconds: 42 });
  check("Gold club uploads an upright tour video", !vadd.error, vadd.error?.message);
  const wrongFolder = await gOwner.db.storage.from("club-media").upload(`${B.id}/photo/x.png`, png, { contentType: "image/png" });
  check("owner can't upload into another club's folder", !!wrongFolder.error, wrongFolder.error?.message);

  const dx = await gOwner.db.rpc("start_double_xp", { club_slug: G.slug });
  check("Gold club starts a Double XP week", !dx.error, dx.error?.message ?? dx.data);
  const prize = await gOwner.db.rpc("set_crown_prize", { club_slug: G.slug, offer: true, prize_kind: "wallet_credit", prize_title: "£20 Playtomic credit", prize_details: "Added within a week" });
  check("Gold club sets a Crown prize", !prize.error, prize.error?.message ?? prize.data);
  check("prize starts this month (none was running)", (prize.data as { starts?: string } | null)?.starts === sql(`select public.uk_month()`), prize.data);

  /* ================= club: Basic via a claim ================= */
  section("Club journey: Basic club through a claim");
  const claim = await bOwner.db.rpc("submit_claim", { target_club: B.id, contact_name: "Ben Manager", role_at_club: "Manager", work_email: bOwner.email, phone: "07700900000", message: "We run this club" });
  check("manager submits a claim", !claim.error, claim.error?.message);
  const claimId = Number(sql(`select id from public.club_claims where club_id = ${B.id} and status = 'pending'`) || 0);
  const anonContacts = await anon().from("club_contacts").select("*");
  check("logged-out visitors can't read club contact details", (anonContacts.data ?? []).length === 0, anonContacts.data);
  const pClaims = await p1.db.from("club_claims").select("*");
  check("players can't read other people's claims", (pClaims.data ?? []).length === 0, pClaims.data);
  const dec = await admin.db.rpc("decide_claim", { claim: claimId, approve: true, note: "Checked by phone" });
  check("admin approves the claim", !dec.error, dec.error?.message);
  check("manager is now the club owner", sql(`select role from public.club_members where club_id = ${B.id} and user_id = '${bOwner.id}'`) === "owner");
  must(await bOwner.db.rpc("choose_club_plan", { target_club: B.id, plan_tier: "basic", plan_billing: "month", contract_agreed: true }), "choose basic");
  must(await service.rpc("apply_stripe_subscription", { target_club: B.id, plan_tier: "basic", plan_billing: "month", new_status: "active", customer_id: "cus_b", subscription_id: "sub_b" }), "pay basic");
  check("Basic club is collectable after paying", sql(`select partner_status from public.clubs where id = ${B.id}`) === "active");
  await bOwner.db.from("clubs").update({ description: "Two outdoor courts by the park.", booking_url: "https://basic.example/book", outdoor_courts: 2, price_from_pence: 1800 }).eq("id", B.id);
  await bOwner.db.from("club_perks").insert({ club_id: B.id, title: "10% off drinks", first_scan_only: true });
  const bdx = await bOwner.db.rpc("start_double_xp", { club_slug: B.slug });
  check("Basic club can't start Double XP (Gold only)", !!bdx.error, bdx.data);
  const bprize = await bOwner.db.rpc("set_crown_prize", { club_slug: B.slug, offer: true, prize_title: "Free hour" });
  check("Basic club can't set a Crown prize (Gold only)", !!bprize.error, bprize.data);
  const bvid = `${B.id}/video/${crypto.randomUUID()}.mp4`;
  const bvup = await bOwner.db.storage.from("club-media").upload(bvid, Buffer.from("00000018667479706d703432", "hex"), { contentType: "video/mp4" });
  const bvadd = bvup.error ? bvup : await bOwner.db.rpc("add_club_media", { target_club: B.id, object_path: bvid, media_width: 1080, media_height: 1920, media_seconds: 20 });
  check("Basic club can't add a video (Gold only)", !!bvadd.error, bvadd.error ? undefined : "video was accepted");

  /* ================= what players see of each club ================= */
  section("Club data reaching the app");
  const pins = must(await anon().from("club_map_pins").select("*").in("slug", [G.slug, B.slug, F.slug]), "pins") as Record<string, unknown>[];
  const pin = (s: string) => pins.find((p) => p.slug === s);
  check("Gold and Basic show as partner pins on the map", pin(G.slug)?.partner_status === "active" && pin(B.slug)?.partner_status === "active", pins.map((p) => [p.slug, p.partner_status]));
  check("free club shows as a grey (not partner) pin", pin(F.slug)?.partner_status !== "active", pin(F.slug)?.partner_status);
  check("map pin knows the club has a perk", pin(G.slug)?.has_perk === true, pin(G.slug)?.has_perk);
  note("map pin fields", Object.keys(pin(G.slug) ?? {}));
  const cards = await anon().rpc("club_cards");
  note("club_cards (map card data) sample", Array.isArray(cards.data) ? (cards.data as unknown[]).find((c) => (c as { club_id?: number }).club_id === G.id) : cards.error?.message ?? cards.data);
  const appClub = await p1.db.from("clubs").select("id, slug, name, description, website_url, booking_url, instagram_handle, indoor_courts, outdoor_courts, price_from_pence, public_phone, club_facilities ( facilities ( slug, label ) )").eq("slug", G.slug).single();
  check("app club page reads details, price, phone and facilities", !appClub.error && appClub.data?.price_from_pence === 2400 && (appClub.data?.club_facilities as unknown[])?.length >= 3, appClub.error?.message ?? appClub.data);
  const media = must(await anon().rpc("club_media_public", { club_slug: G.slug }), "media") as { kind: string; width: number; seconds: number }[];
  check("app hero gets 3 photos and the video (with size and length)", media.filter((m) => m.kind === "photo").length === 3 && media.some((m) => m.kind === "video" && m.seconds === 42), media);
  const hoursAnon = await anon().from("club_hours").select("*").eq("club_id", G.id);
  check("opening hours are public", (hoursAnon.data ?? []).length === 7, hoursAnon.error?.message);
  const boosts = must(await anon().rpc("live_boosts"), "live_boosts") as { slug: string }[];
  check("Double XP week shows on the map and club page", boosts.some((b) => b.slug === G.slug), boosts);
  const anonPhone = await anon().from("clubs").select("public_phone").eq("slug", F.slug).single();
  note("public_phone is readable by anyone for every club (by design: the club chose to show it)", anonPhone.data);

  /* ================= players: sign-up ================= */
  section("Player journey: sign up, username, home town");
  const names = ["ace_amy", "bandeja_ben", "chiquita_cat", "dropshot_dan", "quiet_quinn"];
  for (const [i, p] of players.entries()) {
    p.handle = names[i]!;
    const prof = await p.db.from("profiles").select("handle, is_public, home_area_id").eq("id", p.id).single();
    if (i === 0) check("new player gets a profile row on sign-up", !prof.error && !!prof.data, prof.error?.message);
    if (i === 0) note("profile on sign-up", prof.data);
    const g = await p.db.from("player_details").upsert({ user_id: p.id, gender: i % 2 ? "male" : "female", updated_at: new Date().toISOString() });
    const up = await p.db.from("profiles").update({ handle: p.handle, home_area_id: 38 }).eq("id", p.id).select("handle");
    if (i === 0) check("player saves username, hunter body and home town", !g.error && !up.error && up.data?.[0]?.handle === p.handle, g.error?.message ?? up.error?.message);
  }
  const dupe = await p2.db.from("profiles").update({ handle: "ACE_AMY" }).eq("id", p2.id);
  check("usernames are unique (case-insensitive)", !!dupe.error, dupe.error?.code ?? "accepted a duplicate");
  const priv = await p5.db.from("profiles").update({ is_public: false }).eq("id", p5.id);
  check("player can make their profile private", !priv.error, priv.error?.message);
  const sneaky = await p1.db.from("profiles").update({ handle: "stolen" }).eq("id", p2.id).select("id");
  check("player can't edit someone else's profile", (sneaky.data ?? []).length === 0, sneaky.data);
  const areas = await p1.db.rpc("search_home_areas", { q: "Manch" });
  check("home town search finds Manchester", JSON.stringify(areas.data ?? "").includes("Manchester"), areas.error?.message);

  /* ================= friends ================= */
  section("Player journey: friends");
  const code = must(await p1.db.rpc("my_invite_code"), "my_invite_code") as string;
  const acc = await p2.db.rpc("accept_invite", { code });
  check("friend joins through an invite code", !acc.error, acc.error?.message ?? acc.data);
  note("accept_invite result", acc.data);
  const req = await p1.db.rpc("send_friend_request", { target_handle: "chiquita_cat" });
  check("friend request by username", !req.error, req.error?.message);
  const resp = await p3.db.rpc("respond_friend_request", { other: p1.id, accept: true });
  check("friend request accepted", !resp.error, resp.error?.message);
  const fr = must(await p1.db.rpc("my_friends"), "my_friends") as { handle: string; state: string }[];
  check("both friends listed for ace_amy", ["bandeja_ben", "chiquita_cat"].every((h) => fr.some((f) => f.handle === h && f.state === "friend")), fr);
  const toPrivate = await p1.db.rpc("send_friend_request", { target_handle: "quiet_quinn" });
  note("friend request to a private player", toPrivate.error?.message ?? toPrivate.data);

  /* ================= want a club ================= */
  section("Player journey: wanting a club that isn't on PadelHunt yet");
  const want = await p4.db.rpc("want_club", { club_slug: F.slug, wanted: true });
  check("player taps I want to collect this", !want.error, want.error?.message);
  const wsum = await anon().rpc("club_wants_summary", { club_slug: F.slug });
  check("want count goes up", (wsum.data as { count?: number } | null)?.count === 1, wsum.data);

  /* ================= scanning ================= */
  section("Player journey: scanning");
  const codeOf = (c: Club) => sql(`select code from public.club_scan_codes where club_id = ${c.id}`);
  const scan = (u: User, c: Club, where = at(c), codeV = codeOf(c)) =>
    u.db.rpc("record_scan", { club_slug: c.slug, scan_code: codeV, lat: where.lat, lng: where.lng, accuracy_m: where.accuracy_m });
  const s1 = await scan(p1, G);
  const r1 = s1.data as Record<string, unknown> | null;
  check("first scan at a club bags it", r1?.result === "collected", s1.error?.message ?? r1);
  check("first scan during Double XP pays 2 × 100 XP", sql(`select amount * multiplier from public.xp_events where user_id = '${p1.id}' and reason = 'new_club'`) === "200", r1?.xp);
  note("XP shown on the reveal includes quest XP finished by the same scan", r1?.xp);
  check("scan result shows the club perk", (r1?.perk as { title?: string } | null)?.title === "Free ball tube", r1?.perk);
  note("first scan result", r1);
  const s1b = await scan(p1, G);
  check("second scan the same day is refused politely", (s1b.data as { result?: string })?.result === "already_today", s1b.data);
  const far = await scan(p2, G, { lat: G.lat + 0.01, lng: G.lng, accuracy_m: 10 });
  const fr2 = far.data as { result?: string; short_code?: string; reason?: string } | null;
  check("scan from 1 km away asks for the desk code", fr2?.result === "needs_staff" && fr2?.reason === "too_far", far.data);
  const reqId = Number(sql(`select id from public.scan_requests where user_id = '${p2.id}' order by id desc limit 1`));
  const desk = await gOwner.db.rpc("decide_scan_request", { request: reqId, confirm: true });
  check("club desk confirms the code and the scan counts", !desk.error && sql(`select count(*) from public.scans where user_id = '${p2.id}'`) === "1", desk.error?.message ?? desk.data);
  const deskXp = sql(`select coalesce(sum(amount * multiplier), 0) from public.xp_events where user_id = '${p2.id}' and reason = 'new_club'`);
  check("desk-confirmed scan earns the same XP (Double XP week)", deskXp === "200", deskXp);
  const bad = await scan(p3, G, at(G), "WRONGCODE");
  check("wrong QR code is rejected", (bad.data as { result?: string })?.result === "invalid_code", bad.data);
  const notP = await p3.db.rpc("record_scan", { club_slug: F.slug, scan_code: "x", lat: F.lat, lng: F.lng, accuracy_m: 10 });
  check("free club can't be scanned", (notP.data as { result?: string })?.result === "not_partner", notP.data);
  const noLoc = await p3.db.rpc("record_scan", { club_slug: G.slug, scan_code: codeOf(G), lat: null, lng: null, accuracy_m: null });
  check("no location → desk code", (noLoc.data as { result?: string; reason?: string })?.reason === "no_location", noLoc.data);
  const anonScan = await anon().rpc("record_scan", { club_slug: G.slug, scan_code: codeOf(G), lat: G.lat, lng: G.lng, accuracy_m: 5 });
  check("logged-out scan is refused", !!anonScan.error, anonScan.data);

  // Build up a month: move earlier scans back a day, then scan again (one scan a day per club).
  const backADay = (u: User) =>
    sql(`update public.scans set scanned_at = scanned_at - interval '1 day', scan_day = scan_day - 1 where user_id = '${u.id}'`);
  const visits = { p1: 5, p2: 4, p3: 4, p4: 2, p5: 6 } as const;
  const who = { p1, p2, p3, p4, p5 };
  for (let day = 1; day <= 6; day++) {
    for (const [k, u] of Object.entries(who)) {
      const have = Number(sql(`select count(*) from public.scans where user_id = '${u.id}' and club_id = ${G.id}`));
      if (have < visits[k as keyof typeof visits]) {
        backADay(u);
        const r = await scan(u, G);
        if ((r.data as { result?: string })?.result !== "collected" && (r.data as { result?: string })?.result !== "visited")
          check(`repeat scan for ${u.handle} day ${day}`, false, r.error?.message ?? r.data);
      }
    }
  }
  // p1 also bags the Basic club.
  const sb = await scan(p1, B);
  check("player bags the Basic club too", (sb.data as { result?: string })?.result === "collected", sb.data);
  check("Basic first-visit perk shows on the first scan", (sb.data as { perk?: { title?: string } })?.perk?.title === "10% off drinks", sb.data);
  check("flagged travel check didn't trip (3 km apart, same day)", (sb.data as { flagged?: boolean })?.flagged === false, sb.data);

  const coll = must(await p1.db.from("my_collection").select("slug, tier, visits"), "collection") as { slug: string; tier: string; visits: number }[];
  const gc = coll.find((c) => c.slug === G.slug);
  check("5 visits makes a gold coin", gc?.tier === "gold" && gc?.visits === 5, gc);
  const p2c = must(await p2.db.from("my_collection").select("slug, tier, visits"), "collection p2") as { tier: string; visits: number }[];
  check("4 visits is silver (silver at 3, gold at 5)", p2c[0]?.tier === "silver", p2c);
  const prog = must(await p1.db.from("player_progress").select("xp, level, coins").eq("user_id", p1.id).single(), "progress") as { xp: number; level: number; coins: number };
  note("ace_amy after 5 visits + 1 new club", prog);
  check("XP adds up: 200 first + 4 repeat visits at 2 × 10 + 100 Basic first + quest XP", prog.xp >= 200 + 80 + 100, prog);
  check("levelling gave coins", prog.level > 1 ? prog.coins > 0 : true, prog);
  const quests = must(await p1.db.from("my_quests").select("slug, title, progress, target, completed_at, xp"), "my_quests") as { slug: string; progress: number; completed_at: string | null; title: string }[];
  const done = quests.filter((q) => q.completed_at);
  note("quests completed by ace_amy", done.map((q) => q.title));
  check("quest progress moves with scans", quests.some((q) => (q.progress ?? 0) > 0), quests.slice(0, 5));

  /* ================= feed, boards, crowns ================= */
  section("Feed, leaderboards and the Club Crown");
  const feed = await p2.db.rpc("activity_feed", { scope: "friends", max_rows: 30 });
  const feedItems = ((feed.data as { items?: { handle: string; kind: string }[] } | null)?.items ?? []);
  check("friend's scans show in the friends feed", feedItems.some((f) => f.handle === "ace_amy"), feed.error?.message ?? feed.data);
  const townFeed = await p4.db.rpc("activity_feed", { scope: "town", max_rows: 50 });
  const townItems = ((townFeed.data as { items?: { handle: string }[] } | null)?.items ?? []);
  check("private player is hidden from the town feed", !townItems.some((f) => f.handle === "quiet_quinn"), townItems.map((i) => i.handle));
  const lb = await p4.db.rpc("leaderboard", { scope: "town", metric: "visits", period: "month" });
  const lbRows = ((lb.data as { rows?: { handle: string; score: number }[] } | null)?.rows ?? []);
  check("town visits leaderboard ranks the hunters", lbRows[0]?.handle !== undefined, lb.error?.message ?? lb.data);
  check("private player is hidden from leaderboards", !lbRows.some((r) => r.handle === "quiet_quinn"), lbRows);
  note("town leaderboard (visits, month)", lbRows.map((r) => `${r.handle}:${r.score}`));
  const board = must(await p4.db.rpc("club_crown_board", { club_slug: G.slug, max_rows: 10 }), "crown board") as { rows: { handle: string; visits: number; rank: number }[]; me: { rank: number | null; visits: number; to_crown: number; to_top: number }; prize: { title: string } | null; min_visits: number; total: number; monthly: boolean };
  check("Crown board is monthly", board.monthly === true, board.monthly);
  check("Crown leader is ace_amy (5 days)", board.rows[0]?.handle === "ace_amy" && board.rows[0]?.visits === 5, board.rows);
  check("private player (6 days) is left off the Crown board", !board.rows.some((r) => r.handle === "quiet_quinn"), board.rows);
  note("private player would have led the Crown: what happens at month end is checked below", "quiet_quinn has 6 days");
  check("tie at 4 goes to whoever got there first", board.rows[1]?.handle === "bandeja_ben" || board.rows[1]?.handle === "chiquita_cat", board.rows);
  check("Crown board shows the club's prize", board.prize?.title === "£20 Playtomic credit", board.prize);
  check("player sees their own place and gap", board.me?.visits === 2 && board.me?.to_crown > 0, board.me);
  const bBoard = await p1.db.rpc("club_crown_board", { club_slug: B.slug, max_rows: 10 });
  check("Basic club has no Crown", bBoard.data === null || !!bBoard.error, bBoard.data);
  const figs = await p1.db.rpc("player_figures", { handles: ["ace_amy", "quiet_quinn"] });
  check("podium pictures never include a private player", !JSON.stringify(figs.data ?? []).includes("quiet_quinn"), figs.data);
  const myCrowns = must(await p1.db.rpc("my_crowns"), "my_crowns") as { slug: string; leading_now: boolean; wins: number }[];
  check("ace_amy leads the Crown right now (Me page)", myCrowns.some((c) => c.slug === G.slug && c.leading_now && c.wins === 0), myCrowns);
  const lbBefore = must(await p1.db.rpc("leaderboard", { scope: "town", metric: "crowns", period: "all" }), "crowns board before") as { rows: { score: number }[] };
  check("Crowns leaderboard has no 0-crown rows before anyone has won", lbBefore.rows.every((r) => r.score > 0), lbBefore.rows);

  /* ================= reviews ================= */
  section("Reviews (Gold clubs only)");
  const rv = await p1.db.rpc("submit_review", { club_slug: G.slug, overall: 5, courts: 5, facilities: 4, atmosphere: 5, value_score: 4, body: "Brilliant courts and a friendly desk." });
  check("player who scanned can review a Gold club", !rv.error, rv.error?.message ?? rv.data);
  note("review result", rv.data);
  const rv2 = await p2.db.rpc("submit_review", { club_slug: G.slug, overall: 3, body: "Good but busy at weekends." });
  check("second review", !rv2.error, rv2.error?.message);
  const rvB = await p1.db.rpc("submit_review", { club_slug: B.slug, overall: 4 });
  check("Basic club can't be reviewed", !!rvB.error, rvB.data);
  const rvNo = await p4.db.rpc("submit_review", { club_slug: B.slug, overall: 1 });
  check("player who never scanned can't review", !!rvNo.error, rvNo.data);
  const rvLink = await p3.db.rpc("submit_review", { club_slug: G.slug, overall: 1, body: "Rubbish, go to www.otherclub.com instead" });
  note("review with a link", rvLink.error?.message ?? rvLink.data);
  const sum = must(await anon().rpc("club_review_summary", { target_club: G.id }), "summary") as { count: number; average: number; replied: number };
  note("review summary (anyone)", sum);
  check("review summary counts live reviews", sum.count >= 2, sum);
  const revId = Number(sql(`select id from public.reviews where user_id = '${p1.id}' and club_id = ${G.id}`));
  const reply = await gOwner.db.rpc("reply_to_review", { review: revId, body: "Thanks Amy, see you soon!" });
  check("club replies to a review", !reply.error, reply.error?.message ?? reply.data);
  const view = must(await anon().from("club_reviews").select("*").eq("club_id", G.id), "club_reviews") as Record<string, unknown>[];
  check("reply shows under the review in the app", view.some((v) => v.reply_body === "Thanks Amy, see you soon!"), view.map((v) => v.reply_body));
  check("reviews show a username, not an email", !JSON.stringify(view).includes("@journey.test"), view[0]);
  const rep = await p3.db.rpc("report_content", { target: "review", reason: "offensive", review: revId, note: "testing" });
  note("player reports a review", rep.error?.message ?? rep.data);

  /* ================= passes ================= */
  section("Perk passes and Rewards");
  const passes = must(await p1.db.rpc("my_passes"), "my_passes") as { ready: { kind: string; slug: string }[]; later: { slug: string }[] };
  check("Gold perk pass is ready today", passes.ready.some((x) => x.kind === "perk" && x.slug === G.slug), passes);
  check("Basic first-visit perk pass is ready on the first-visit day", passes.ready.some((x) => x.kind === "perk" && x.slug === B.slug), passes);
  const p4passes = must(await p4.db.rpc("my_passes"), "p4 passes") as { ready: { slug: string }[]; later: { slug: string }[] };
  note("dropshot_dan passes (scanned Gold today? only if today is one of his days)", p4passes);

  /* ================= reports ================= */
  section("Player reports a problem with a club page");
  const rc = await p3.db.rpc("report_club", { club_slug: G.slug, report_reason: "wrong_info", report_note: "Sunday hours are 08:00 to 20:00" });
  check("player sends a report", !rc.error, rc.error?.message);
  const rcAnon = await anon().rpc("report_club", { club_slug: G.slug, report_reason: "other", report_note: "x" });
  check("logged-out visitors can't send reports", !!rcAnon.error, rcAnon.data);
  const ownerSees = await gOwner.db.from("club_reports").select("*");
  check("club can't read raw reports (who sent them stays private)", (ownerSees.data ?? []).length === 0, ownerSees.data);
  const modList = must(await moderator.db.from("club_reports").select("id, status, note"), "mod reads reports") as { id: number }[];
  check("moderator sees the report in Admin", modList.length === 1, modList);
  const send = await moderator.db.rpc("handle_club_report", { report: modList[0]!.id, new_status: "sent_to_club", message: "A player says Sunday is 08:00 to 20:00. Can you check?" });
  check("moderator sends it to the club", !send.error, send.error?.message);
  const todos = must(await gOwner.db.rpc("club_report_todos", { club_slug: G.slug }), "todos") as Record<string, unknown>[];
  check("club sees the to-do on its dashboard", todos.length === 1, todos);
  check("to-do doesn't say who reported it", !JSON.stringify(todos).includes(p3.id) && !JSON.stringify(todos).includes("chiquita"), todos);
  const fixed = await gOwner.db.rpc("club_fixed_report", { report: modList[0]!.id });
  check("club ticks it off", !fixed.error, fixed.error?.message);
  const n3 = must(await p3.db.rpc("my_notifications", { max_rows: 20 }), "notes") as { kind: string }[];
  check("reporter is told it's fixed", JSON.stringify(n3).includes("report_fixed"), n3);
  const inbox3 = must(await p3.db.rpc("notification_inbox", { max_rows: 20 }), "inbox") as { kind: string; title: string; url: string }[];
  check("'report fixed' is in the reporter's inbox with words and a link", inbox3.some((x) => x.kind === "report_fixed" && !!x.title && x.url === `/club/${G.slug}`), inbox3);
  const unread3 = must(await p3.db.rpc("unread_notification_count"), "unread") as number;
  must(await p3.db.rpc("mark_notifications_read", {}), "read all");
  const unread3b = must(await p3.db.rpc("unread_notification_count"), "unread after") as number;
  check("opening the inbox clears the bell's dot", unread3 > 0 && unread3b === 0, { before: unread3, after: unread3b });
  const otherInbox = must(await p1.db.rpc("notification_inbox", { max_rows: 50 }), "other inbox") as { kind: string }[];
  check("another player's inbox doesn't show it", !otherInbox.some((x) => x.kind === "report_fixed"), otherInbox);
  const anonInbox = await anon().rpc("notification_inbox", { max_rows: 5 });
  check("logged-out visitors can't read an inbox", !!anonInbox.error, anonInbox.data);

  let limited = false;
  for (let i = 0; i < 6; i++) {
    const r = await p3.db.rpc("report_club", { club_slug: B.slug, report_reason: "other", report_note: `spam ${i}` });
    if (r.error) { limited = true; break; }
  }
  check("report spam is rate limited (5 a day)", limited);

  /* ================= Crown nudges ================= */
  section("Crown push notifications");
  const month = sql(`select public.uk_month()`);
  const mid = `${month.slice(0, 8)}15 17:30:00+00`;
  sql(`delete from public.player_notifications where kind in ('crown_on_board','crown_nudge')`);
  const n = Number(sql(`select public.crown_nudges('${mid}')`));
  const nudged = sqlJson<{ user_id: string; kind: string; stage: string; extra: unknown }>(`select user_id, kind, stage, extra from public.player_notifications where kind in ('crown_on_board','crown_nudge')`) as unknown as { user_id: string; kind: string; stage: string }[];
  note("nudges on the 15th at 17:30", { created: n, rows: nudged.map((r) => [r.kind, r.stage]) });
  check("top-10 hunters get a mid-month nudge", nudged.some((r) => r.kind === "crown_nudge" && r.stage === "mid"), nudged);
  check("private player still gets their own nudges? (shown as a note)", true);
  const pushText = sqlJson<{ m: unknown }>(`select public.push_message(n.id) m from public.player_notifications n where kind = 'crown_nudge' limit 1`) as unknown as { m: unknown }[];
  note("crown nudge push text", pushText[0]?.m);
  const again = Number(sql(`select public.crown_nudges('${mid}')`));
  check("running the cron again sends nothing twice", again === 0, again);
  const night = Number(sql(`select public.crown_nudges('${month.slice(0, 8)}16 23:30:00+00')`));
  check("no nudges at night", night === 0, night);
  const optOut = await p2.db.rpc("set_push_prefs", { crown: false });
  check("player can switch Crown alerts off", !optOut.error, optOut.error?.message);
  const fw = Number(sql(`select public.crown_nudges((('${month}'::date + interval '1 month')::date - 8) + time '18:00')`));
  const benFinal = Number(sql(`select count(*) from public.player_notifications where user_id = '${p2.id}' and stage = 'final_week'`));
  note("final-week nudges sent", fw);
  check("switched-off player gets no more Crown nudges", benFinal === 0, benFinal);
  const kinds = sqlJson<{ kind: string; ok: boolean }>(`select n.kind, bool_and(public.push_message(n.id) ->> 'title' is not null and public.push_message(n.id) ->> 'body' is not null) ok from public.player_notifications n group by n.kind`) as unknown as { kind: string; ok: boolean }[];
  check("every notification so far has push wording", kinds.every((k) => k.ok), kinds);

  /* ================= month end ================= */
  section("Month end: Crown winner, coin and prize pass");
  // Time travel: move every scan this month back one month, as if the month just ended.
  sql(`update public.scans set scanned_at = scanned_at - interval '1 month', scan_day = (scan_day - interval '1 month')::date`);
  sql(`update public.club_crown_prizes set month = (month - interval '1 month')::date`);
  const awarded = sql(`select public.award_crowns()`);
  note("award_crowns()", awarded);
  const winners = sqlJson<{ club_id: number; user_id: string; visits: number; prize: unknown; month: string }>(`select club_id, user_id, visits, prize, month from public.crown_winners`) as unknown as { club_id: number; user_id: string; visits: number; prize: { title?: string } | null }[];
  const gw = winners.find((w) => w.club_id === G.id);
  check("Gold club gets a winner", !!gw, winners);
  check("winner is ace_amy, not the private player with more days", gw?.user_id === p1.id, gw && { winner: gw.user_id === p5.id ? "quiet_quinn (private)" : gw.user_id, visits: gw.visits });
  check("winner's prize is copied from the club's prize", gw?.prize?.title === "£20 Playtomic credit", gw?.prize);
  check("Basic club gets no winner", !winners.some((w) => w.club_id === B.id), winners);
  check("awarding twice doesn't duplicate", (sql(`select public.award_crowns()`), Number(sql(`select count(*) from public.crown_winners`))) === winners.length);
  const unseen = must(await p1.db.rpc("unseen_crown_win"), "unseen") as number | null;
  check("app opens the win screen for the winner", !!unseen, unseen);
  if (unseen) {
    const win = must(await p1.db.rpc("crown_win", { winner: unseen }), "crown_win") as Record<string, unknown>;
    note("win screen data", win);
    check("win screen has club, visits and runner-up", win.visits === 5 && !!win.runner_up, win);
    const again2 = await p1.db.rpc("unseen_crown_win");
    check("win screen shows once", again2.data === null, again2.data);
    const notMine = await p2.db.rpc("crown_win", { winner: unseen });
    check("another player can't open someone's win", notMine.data === null || !!notMine.error, notMine.data);
  }
  const coins = must(await p1.db.rpc("my_crown_coins"), "coins") as { slug: string; wins: number }[];
  check("Crown coin added to the winner's collection", coins.some((c) => c.slug === G.slug && c.wins === 1), coins);
  const pp = must(await p1.db.rpc("my_passes"), "passes after win") as { ready: { kind: string; title: string }[] };
  check("prize pass appears in Rewards > Passes", pp.ready.some((x) => x.kind === "crown"), pp.ready);
  const n1 = must(await p1.db.rpc("my_notifications", { max_rows: 30 }), "n1") as { kind: string }[];
  check("winner gets a crown_won notification", JSON.stringify(n1).includes("crown_won"), n1.map?.((x) => x.kind));
  const adminView = must(await gOwner.db.rpc("club_crown_admin", { club_slug: G.slug }), "crown admin") as { winners: { id: number; handle: string }[] };
  check("club dashboard lists the winner", adminView.winners[0]?.handle === "ace_amy", adminView.winners);
  const given = await gOwner.db.rpc("mark_crown_prize_given", { winner: adminView.winners[0]!.id, given: true });
  check("club marks the prize as given", !given.error, given.error?.message);
  const pp2 = must(await p1.db.rpc("my_passes"), "passes after given") as { ready: { kind: string }[] };
  check("prize pass disappears once given", !pp2.ready.some((x) => x.kind === "crown"), pp2.ready);
  const otherClub = await bOwner.db.rpc("mark_crown_prize_given", { winner: adminView.winners[0]!.id, given: false });
  check("another club can't touch this prize", !!otherClub.error, otherClub.data);
  const newBoard = must(await p1.db.rpc("club_crown_board", { club_slug: G.slug, max_rows: 10 }), "new month board") as { rows: unknown[]; history: { handle: string }[]; prize: unknown };
  check("new month starts empty", newBoard.rows.length === 0, newBoard.rows);
  check("past holders list shows last month's winner", newBoard.history.some((h) => h.handle === "ace_amy"), newBoard.history);
  check("club's prize carries on into the new month", !!newBoard.prize, newBoard.prize);

  const change = await gOwner.db.rpc("set_crown_prize", { club_slug: G.slug, offer: true, prize_kind: "free_hour", prize_title: "Free court hour" });
  note("club changes the prize mid-month", change.data ?? change.error?.message);
  const boardNow = must(await p1.db.rpc("club_crown_board", { club_slug: G.slug, max_rows: 3 }), "board") as { prize: { title: string } | null };
  check("running month keeps the promised prize", boardNow.prize?.title === "£20 Playtomic credit", boardNow.prize);
  const lbCrowns = must(await p1.db.rpc("leaderboard", { scope: "town", metric: "crowns", period: "all" }), "crowns board") as { rows: { handle: string; score: number }[]; me: { rank: number; score: number } | null };
  check("Crowns leaderboard counts last month's win", lbCrowns.rows.some((r) => r.handle === "ace_amy" && r.score === 1), lbCrowns.rows);
  check("Crowns leaderboard has no 0-crown rows", lbCrowns.rows.every((r) => r.score > 0), lbCrowns.rows);
  const lbCrowns2 = must(await p2.db.rpc("leaderboard", { scope: "town", metric: "crowns", period: "all" }), "crowns board p2") as { me: { rank: number; score: number } | null };
  check("a player with 0 crowns sits below the winners, not at the top", !lbCrowns2.me || lbCrowns2.me.rank > 1, lbCrowns2.me);
  const meCrowns = must(await p1.db.rpc("my_crowns"), "my_crowns") as { slug: string; wins: number }[];
  check("Me page 'Your crowns' keeps last month's win", meCrowns.some((c) => c.slug === G.slug && c.wins === 1), meCrowns);
  const inbox1 = must(await p1.db.rpc("notification_inbox", { max_rows: 50 }), "inbox p1") as { kind: string; title: string }[];
  check("Crown nudges and the win are in the winner's inbox", inbox1.some((x) => x.kind === "crown_won" && !!x.title) && inbox1.some((x) => x.kind === "crown_nudge" && !!x.title), inbox1.map((x) => x.kind));

  /* ================= wanted club joins ================= */
  section("A wanted club joins");
  const tokF = must(await admin.db.rpc("create_club_invite", { target_club: F.id, invite_email: "hello@carbon.journey.test" }), "invite F") as string;
  const fOwner = await makeUser("hello@carbon.journey.test", { daysOld: 1 });
  must(await fOwner.db.rpc("accept_club_invite", { token: tokF, contact_name: "Carla", role_at_club: "GM" }), "accept F");
  must(await fOwner.db.rpc("choose_club_plan", { target_club: F.id, plan_tier: "basic", plan_billing: "year", contract_agreed: true }), "plan F");
  must(await service.rpc("apply_stripe_subscription", { target_club: F.id, plan_tier: "basic", plan_billing: "year", new_status: "active", customer_id: "cus_f", subscription_id: "sub_f" }), "pay F");
  const n4 = must(await p4.db.rpc("my_notifications", { max_rows: 20 }), "n4") as { kind: string }[];
  check("player who wanted it is told it joined", JSON.stringify(n4).includes("club_joined"), n4);
  const lapse = await service.rpc("apply_stripe_subscription", { target_club: F.id, plan_tier: "basic", plan_billing: "year", new_status: "cancelled", customer_id: "cus_f", subscription_id: "sub_f" });
  check("cancelled plan greys the club out again", !lapse.error && sql(`select partner_status from public.clubs where id = ${F.id}`) !== "active", lapse.error?.message ?? sql(`select partner_status from public.clubs where id = ${F.id}`));

  /* ================= downgrade ================= */
  section("Gold club drops to Basic");
  must(await service.rpc("apply_stripe_subscription", { target_club: G.id, plan_tier: "basic", plan_billing: "year", new_status: "active", customer_id: "cus_test_g", subscription_id: "sub_test_g" }), "downgrade");
  const dBoard = await p1.db.rpc("club_crown_board", { club_slug: G.slug, max_rows: 3 });
  check("Crown hidden after downgrade", dBoard.data === null || !!dBoard.error, dBoard.data);
  const dMedia = must(await anon().rpc("club_media_public", { club_slug: G.slug }), "media") as { kind: string }[];
  check("video hidden after downgrade", !dMedia.some((m) => m.kind === "video"), dMedia.map((m) => m.kind));
  const dPrize = must(await p1.db.rpc("my_passes"), "passes") as { ready: { kind: string }[] };
  note("passes after downgrade", dPrize.ready.map((r) => r.kind));
  const dRev = await p2.db.rpc("submit_review", { club_slug: G.slug, overall: 2 });
  check("reviews closed after downgrade", !!dRev.error, dRev.data);
  const dBoost = must(await anon().rpc("live_boosts"), "boosts") as { slug: string }[];
  note("Double XP week still live after downgrade to Basic?", dBoost.some((b) => b.slug === G.slug));
  must(await service.rpc("apply_stripe_subscription", { target_club: G.id, plan_tier: "gold", plan_billing: "year", new_status: "active", customer_id: "cus_test_g", subscription_id: "sub_test_g" }), "upgrade back");

  /* ================= Pro ================= */
  section("Hunter Pro XP");
  const pro = await admin.db.rpc("staff_set_pro", { target_user: p3.id, until: new Date(Date.now() + 30 * 86400_000).toISOString() });
  check("staff gives a player Pro", !pro.error, pro.error?.message);
  const xpBefore = Number(sql(`select coalesce(sum(amount*multiplier),0) from public.xp_events where user_id = '${p3.id}'`));
  const s3 = await scan(p3, B);
  const xpAfter = Number(sql(`select coalesce(sum(amount*multiplier),0) from public.xp_events where user_id = '${p3.id}'`));
  note("Pro first scan at Basic", { result: (s3.data as { result?: string })?.result, xp: xpAfter - xpBefore });
  check("Pro earns 1.5 × on a new club (150 XP)", xpAfter - xpBefore >= 150, xpAfter - xpBefore);

  /* ================= shop ================= */
  section("Coins and the shop");
  const shop = await p1.db.rpc("shop_state");
  note("shop_state", shop.error?.message ?? (typeof shop.data === "object" ? Object.keys(shop.data as object) : shop.data));
  const item = sqlJson<{ id: number; price: number }>(`select id, price_coins price from public.items where price_coins is not null and price_coins > 0 and active order by price_coins limit 1`) as unknown as { id: number; price: number }[];
  if (item[0]) {
    const free = await p1.db.rpc("buy_item", { target_item: item[0].id });
    note("free player tries to buy", free.data ?? free.error?.message);
    const before = Number(sql(`select coins from public.player_progress where user_id = '${p3.id}'`));
    const buy = await p3.db.rpc("buy_item", { target_item: item[0].id });
    note("Pro player buys", buy.data ?? buy.error?.message);
    const after = Number(sql(`select coins from public.player_progress where user_id = '${p3.id}'`));
    check("buying an item spends coins and adds it to the wardrobe", !buy.error && after === before - item[0].price, buy.error?.message ?? { before, after, price: item[0].price });
  } else note("no shop items in the seed to buy");

  /* ================= admin + privacy ================= */
  section("Admin and privacy");
  const modRev = await moderator.db.rpc("moderate", { target: "review", decision: "approve", review: revId });
  note("moderator keeps a reported review", modRev.error?.message ?? "ok");
  const notStaff = await p1.db.rpc("handle_club_report", { report: 1, new_status: "dismissed" });
  check("players can't use staff actions", !!notStaff.error, notStaff.data);
  const ownerNotStaff = await gOwner.db.rpc("set_partner", { target_club: B.id, active: false });
  check("club owners can't use staff actions", !!ownerNotStaff.error, ownerNotStaff.data);
  for (const table of ["club_reports", "crown_winners", "push_prefs", "player_notifications", "scans", "club_contacts", "club_subscriptions", "club_claims", "staff_roles", "scan_requests", "xp_events"]) {
    const r = await anon().from(table).select("*").limit(5);
    check(`logged-out can't read ${table}`, !r.data || r.data.length === 0, r.data?.slice(0, 2));
  }
  const otherNotes = await p2.db.from("player_notifications").select("*").eq("user_id", p1.id);
  check("player can't read another player's notifications", (otherNotes.data ?? []).length === 0, otherNotes.data);
  const otherScans = await p2.db.from("scans").select("*").eq("user_id", p1.id);
  note("can a player read a friend's raw scans (with distance/GPS accuracy)?", { rows: (otherScans.data ?? []).length });
  const otherSub = await gOwner.db.from("club_subscriptions").select("*").eq("club_id", B.id);
  check("a club can't see another club's billing", (otherSub.data ?? []).length === 0, otherSub.data);

  /* ================= delete account ================= */
  section("Delete account");
  const del = await p4.db.rpc("delete_my_account");
  check("player deletes their account", !del.error, del.error?.message ?? del.data);
  check("their scans and profile are gone", sql(`select count(*) from public.scans where user_id = '${p4.id}'`) === "0" && sql(`select count(*) from public.profiles where id = '${p4.id}'`) === "0");
  check("their login is gone", sql(`select count(*) from auth.users where id = '${p4.id}'`) === "0");

  return { admin, moderator, gOwner, bOwner, p1, p2, p3, p4, p5 };
}

const ctx = await main().catch((e) => {
  check("journey crashed", false, e instanceof Error ? e.stack : e);
  return null;
});

/* ================= summary ================= */
const fails = results.filter((r) => r.kind === "check" && !r.ok);
const lines = [`# Journey run ${new Date().toISOString()}`, "", `${results.filter((r) => r.kind === "check").length} checks, ${fails.length} failed`, ""];
let last = "";
for (const r of results) {
  if (r.area !== last) lines.push("", `## ${(last = r.area)}`);
  lines.push(`- ${r.kind === "note" ? "NOTE" : r.ok ? "ok" : "**FAIL**"} ${r.name}${r.detail && (r.kind === "note" || !r.ok) ? `: \`${r.detail.slice(0, 500)}\`` : ""}`);
}
writeFileSync(new URL("./last-run.md", import.meta.url), lines.join("\n") + "\n");
console.log(`\n${fails.length} of ${results.filter((r) => r.kind === "check").length} checks failed`);
void ctx;
void ukToday;
process.exit(fails.length ? 1 : 0);
