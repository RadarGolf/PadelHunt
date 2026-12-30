import { contractYearEnd, firstPayment } from "@/lib/club-join";
import { Contract } from "./contract";
import Link from "next/link";
import QRCode from "qrcode";
import { Suspense } from "react";
import { ActionForm } from "@/components/action-form";
import { WEEKDAYS } from "@/lib/club-forms";
import { getFacilities } from "@/lib/data/clubs";
import { getStaffRoles } from "@/lib/auth";
import { getDeskRequests, requireClubAccess } from "@/lib/manage";
import { scanUrl } from "@/lib/scan-url";
import { monthLabel, starString } from "@/lib/reviews";
import { limitsFrom, type MediaKind } from "@/lib/club-media";
import { MediaManager } from "./media";
import { ClubTabs, clubFont } from "./tabs";
import {
  decideDeskRequest,
  openBilling,
  replyToReview,
  cancelDoubleXp,
  fixedReport,
  markCrownPrize,
  rotateCode,
  saveCrownPrize,
  saveDetails,
  startDoubleXp,
  saveFacilities,
  saveHours,
  savePerk,
  saveQuestFacts,
} from "./actions";

export const metadata = { title: "Manage your club", robots: { index: false } };

const input = "club-field";

type BoostStatus = {
  tier: string;
  tokens: number;
  used: number;
  left: number;
  days: number;
  boosts: { id: number; starts_at: string; ends_at: string; multiplier: number; source: string }[];
};
type CrownPrize = { kind: string; title: string; details: string | null } | null;
type CrownAdmin = {
  has_crown: boolean;
  now: CrownPrize;
  next: CrownPrize;
  month: string;
  ends_at: string;
  hunters: number;
  top: { rank: number; handle: string; visits: number }[];
  winners: { id: number; month: string; handle: string; visits: number; prize: CrownPrize; prize_until: string | null; given_at: string | null }[];
};
const PRIZE_KINDS: [string, string][] = [
  ["wallet_credit", "Booking wallet credit (e.g. Playtomic)"],
  ["free_hour", "A free court hour"],
  ["drink_merch", "Drinks or club merch"],
  ["custom", "Something else"],
];
const REPORT_REASONS: Record<string, string> = {
  wrong_info: "Wrong info on your page",
  qr_missing: "QR stand missing or not scanning",
  closed: "Club shown as closed or moved",
  media: "A photo or video",
  other: "Something else",
};
const monthOf = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString("en-GB", { month: "long", year: "numeric" });
const ukDay = (v: string) =>
  new Date(v).toLocaleDateString("en-GB", { timeZone: "Europe/London", weekday: "short", day: "numeric", month: "short" });
const longDay = (v: string | Date) =>
  new Date(v).toLocaleDateString("en-GB", { timeZone: "Europe/London", day: "numeric", month: "long", year: "numeric" });
const card = "club-panel flex flex-col gap-4 p-5 sm:p-6";
const GROUPS: Record<string, string> = {
  courts: "Courts",
  format: "Court format",
  facility: "Facilities",
  coaching: "Coaching",
  venue: "Venue type",
};
const yesNo = (v: boolean | null) => (v === true ? "yes" : v === false ? "no" : "");
const REASONS: Record<string, string> = {
  no_location: "location off",
  inaccurate: "weak GPS",
  too_far: "too far away",
};

async function Dashboard({ params }: { params: PageProps<"/manage/[slug]">["params"] }) {
  const { slug } = await params;
  const { supabase, club, userId } = await requireClubAccess(slug);
  const [allFacilities, mine, hours, perks, code, desk, roles] = await Promise.all([
    getFacilities(),
    supabase.from("club_facilities").select("facility_id").eq("club_id", club.id),
    supabase.from("club_hours").select("weekday, opens, closes, closed").eq("club_id", club.id),
    supabase
      .from("club_perks")
      .select("title, details, first_scan_only")
      .eq("club_id", club.id)
      .eq("active", true)
      .limit(1),
    supabase.from("club_scan_codes").select("code, rotated_at").eq("club_id", club.id).maybeSingle(),
    getDeskRequests(supabase, club.id),
    getStaffRoles(userId),
  ]);
  const isEditor = roles.some((r) => r === "admin" || r === "editor");
  const { data: facts } = isEditor
    ? await supabase
        .from("clubs")
        .select("nation, coast_side, coast_miles, inside_m25, island")
        .eq("id", club.id)
        .single()
    : { data: null };
  const { data: reviews } = await supabase
    .from("reviews")
    .select(
      "id, overall, body, played_month, verified_visit, created_at, review_replies ( body, status, removed_reason )",
    )
    .eq("club_id", club.id)
    .eq("status", "live")
    .order("created_at", { ascending: false })
    .limit(30);
  const { data: wantsRaw } = await supabase.rpc("club_wants_summary", { club_slug: club.slug });
  const { data: plan } = await supabase
    .from("club_subscriptions")
    .select("tier, billing, founding, flagship, status, stripe_customer_id, current_period_end, started_at, ends_at")
    .eq("club_id", club.id)
    .maybeSingle();
  const freeUntil = plan?.started_at && plan.billing === "month" ? firstPayment(new Date(plan.started_at), new Date()) : null;
  const [{ data: media }, { data: mediaSettings }, { data: tier }, { data: boostRaw }, { data: coins }] = await Promise.all([
    supabase
      .from("club_media")
      .select("id, kind, path, width, height")
      .eq("club_id", club.id)
      .order("sort")
      .order("id"),
    supabase.from("settings").select("key, value").like("key", "media.%"),
    supabase.rpc("club_tier", { target_club: club.id }),
    supabase.rpc("club_boost_status", { club_slug: club.slug }),
    supabase.from("club_coins").select("logo_path, folder, notes, design").eq("club_id", club.id).maybeSingle(),
  ]);
  const boost = boostRaw as BoostStatus | null;
  const [{ data: crownRaw }, { data: todosRaw }] = await Promise.all([
    tier === "gold" ? supabase.rpc("club_crown_admin", { club_slug: club.slug }) : Promise.resolve({ data: null }),
    supabase.rpc("club_report_todos", { club_slug: club.slug }),
  ]);
  const crown = crownRaw as CrownAdmin | null;
  const todos = (todosRaw ?? []) as { id: number; reason: string; message: string | null; sent_at: string }[];
  const mediaLimits = limitsFrom(mediaSettings ?? [], tier ?? "inactive");
  const wanted = (wantsRaw as { count?: number } | null)?.count ?? 0;
  const chosen = new Set((mine.data ?? []).map((r) => r.facility_id));
  const hoursByDay = new Map((hours.data ?? []).map((h) => [h.weekday, h]));
  const perk = perks.data?.[0];
  const partner = club.partner_status === "active" && code.data;
  const url = partner ? scanUrl(club.slug, code.data!.code) : null;
  const qrSvg = url
    ? await QRCode.toString(url, { type: "svg", margin: 1, errorCorrectionLevel: "M" })
    : null;
  const grouped = Object.entries(GROUPS).map(([key, label]) => ({
    label,
    items: allFacilities.filter((f) => f.category === key),
  }));

  return (
    <>
      <ClubTabs slug={club.slug} name={club.name} at="page" />
      <header className="flex flex-col gap-2">
        <span className="kicker">
          {tier === "gold" ? "Gold club" : tier === "basic" ? "Basic club" : "Not live yet"}
          {club.partner_status === "active" ? " · collectable" : ""}
        </span>
        <h1 className="text-4xl sm:text-5xl">{club.name}</h1>
        <p className="text-sm text-mist">
          <Link href={`/clubs/${club.slug}`} className="text-paper underline decoration-hunt underline-offset-4">
            See your public page
          </Link>
        </p>
      </header>

      <section className={card} aria-labelledby="plan">
        <h2 id="plan" className="text-xl font-bold">
          Plan and billing
        </h2>
        {plan && (plan.status === "active" || plan.status === "past_due") ? (
          <>
            <p>
              <strong>{plan.tier === "gold" ? "Gold" : "Basic"}</strong>, {plan.billing === "year" ? "yearly" : "monthly"}
              {plan.flagship ? " · Founding Flagship" : plan.founding ? " · founding club" : ""}
              {plan.current_period_end && !plan.founding && ` · renews ${longDay(plan.current_period_end)}`}
            </p>
            {plan.founding && plan.started_at && (
              <Contract
                slug={club.slug}
                year={longDay(contractYearEnd(new Date(plan.started_at), new Date()))}
                ends={plan.ends_at && longDay(plan.ends_at)}
                firstPayment={freeUntil && longDay(freeUntil)}
              />
            )}
            {plan.status === "past_due" && (
              <p role="alert" className="text-amber-300">
                Your last payment didn&apos;t go through. Update your card so players can keep collecting you.
              </p>
            )}
            {plan.tier === "basic" && (
              <p className="text-sm text-cream/70">
                Gold is £50 a month: unlimited and weekly events, Double XP nights, the Club Crown and who comes back.{" "}
                <a href="mailto:hello@padelhunt.co.uk?subject=Move%20us%20to%20Gold" className="text-paper underline decoration-hunt underline-offset-4">
                  Ask us to move you up
                </a>
              </p>
            )}
            {plan.stripe_customer_id && (
              <form action={openBilling}>
                <input type="hidden" name="slug" value={club.slug} />
                <button className="btn-quiet px-4 py-2.5 text-sm font-semibold">
                  {plan.founding ? "Invoices and card" : "Invoices, card and cancelling"}
                </button>
              </form>
            )}
          </>
        ) : plan?.status === "pending" ? (
          <p className="text-sm text-cream/70">
            You picked {plan.tier === "gold" ? "Gold" : "Basic"} but it isn&apos;t paid yet, so your club is still grey
            on the map. We&apos;ll be in touch, or ask us for your link to finish paying.
          </p>
        ) : (
          <p className="text-sm text-cream/70">
            Free (inactive): your pin is grey and players can&apos;t collect you. Basic or Gold makes you collectable,
            adds a Book here button and tells every player who wants you.
          </p>
        )}
      </section>

      <section className={card} aria-labelledby="media">
        <h2 id="media" className="text-xl font-bold">
          Photos, video and logo
        </h2>
        <MediaManager
          slug={club.slug}
          clubId={club.id}
          clubName={club.name}
          tier={tier ?? "inactive"}
          limits={mediaLimits}
          coins={coins}
          items={(media ?? []).map((m) => ({ ...m, kind: m.kind as MediaKind }))}
        />
      </section>

      {club.partner_status !== "active" && (
        <section className={`${card} club-panel-glow`} aria-labelledby="wanted">
          <h2 id="wanted" className="text-xl font-bold">
            <span className="text-brand-300">{wanted}</span> {wanted === 1 ? "player wants" : "players want"}{" "}
            to collect your club
          </h2>
          <p className="text-sm text-cream/70">
            PadelHunt players tap &ldquo;I want to collect this club&rdquo; on your page in the app. The day
            you become a partner club, every one of them is told you&apos;ve joined, so they can come and bag
            you, earn XP and come back for silver and gold.
          </p>
        </section>
      )}

      {partner && (
        <section className={card} aria-labelledby="desk">
          <h2 id="desk" className="text-xl font-bold">
            At the desk
          </h2>
          <p className="text-sm text-cream/60">
            When a player&apos;s phone can&apos;t prove they&apos;re here, they get a 4-digit code. Check it
            matches their screen, then confirm. Codes last 2 hours.
          </p>
          {desk.data?.length ? (
            <ul className="flex flex-col gap-2">
              {desk.data.map((r) => (
                <li key={r.id} className="flex flex-wrap items-center gap-3 rounded-2xl bg-panel-2 p-3">
                  <span className="font-mono text-2xl font-black tracking-widest">{r.short_code}</span>
                  <span className="text-sm text-cream/60">
                    {REASONS[r.reason] ?? r.reason} ·{" "}
                    {new Date(r.created_at).toLocaleTimeString("en-GB", {
                      hour: "2-digit",
                      minute: "2-digit",
                      timeZone: "Europe/London",
                    })}
                  </span>
                  <form action={decideDeskRequest} className="ml-auto flex gap-2">
                    <input type="hidden" name="slug" value={club.slug} />
                    <input type="hidden" name="id" value={r.id} />
                    <button
                      name="decision"
                      value="confirm"
                      className="rounded-md bg-brand-400 btn-chunky px-3 py-1.5 text-sm font-semibold text-ink-950"
                    >
                      Confirm
                    </button>
                    <button
                      name="decision"
                      value="decline"
                      className="btn-quiet px-3 py-1.5 text-sm font-semibold"
                    >
                      Decline
                    </button>
                  </form>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-cream/50">No players waiting.</p>
          )}
        </section>
      )}

      {partner ? (
        <section className={card} aria-labelledby="qr">
          <h2 id="qr" className="text-xl font-bold">
            Your QR stand
          </h2>
          <div className="flex flex-wrap items-start gap-5">
            <div className="w-40 rounded-2xl bg-white p-2" dangerouslySetInnerHTML={{ __html: qrSvg! }} />
            <div className="flex flex-1 flex-col gap-3 text-sm">
              <p>
                Print this and put it at reception. Players scan it to add {club.name} to their collection.
              </p>
              <a
                href={`/manage/${club.slug}/stand`}
                className="self-start rounded-md bg-brand-400 btn-chunky px-4 py-2 font-semibold text-ink-950"
              >
                Download stand (PDF)
              </a>
              <p className="text-cream/50">
                Keep this code private. Anyone with a photo of it could collect your club from home, so we
                also check their location.
              </p>
            </div>
          </div>
          <details className="text-sm">
            <summary className="cursor-pointer text-cream/70">Stand lost or photo shared online?</summary>
            <ActionForm action={rotateCode} submit="Make a new code" className="mt-3 flex flex-col gap-3">
              <input type="hidden" name="slug" value={club.slug} />
              <label className="flex items-center gap-2">
                <input type="checkbox" name="confirm" /> I understand the old stand stops working straight
                away.
              </label>
            </ActionForm>
          </details>
        </section>
      ) : (
        <section className={card}>
          <h2 className="text-xl font-bold">Become a partner club</h2>
          <p className="text-sm text-cream/70">
            Partner clubs get a QR stand players scan to collect the club, and appear in PadelHunt quests.
            It&apos;s free. Email us and we&apos;ll switch it on.
          </p>
        </section>
      )}

      <section className={card} aria-labelledby="details">
        <h2 id="details" className="text-xl font-bold">
          Club details
        </h2>
        <ActionForm action={saveDetails} submit="Save details">
          <input type="hidden" name="slug" value={club.slug} />
          <label className="flex flex-col gap-1 text-sm">
            About the club
            <textarea
              name="description"
              rows={5}
              maxLength={2000}
              defaultValue={club.description ?? ""}
              className={input}
            />
          </label>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="flex flex-col gap-1 text-sm">
              Indoor courts
              <input
                name="indoor_courts"
                type="number"
                min={0}
                max={40}
                defaultValue={club.indoor_courts ?? ""}
                className={input}
              />
            </label>
            <label className="flex flex-col gap-1 text-sm">
              Outdoor courts
              <input
                name="outdoor_courts"
                type="number"
                min={0}
                max={40}
                defaultValue={club.outdoor_courts ?? ""}
                className={input}
              />
            </label>
            <label className="flex flex-col gap-1 text-sm">
              Website
              <input
                name="website_url"
                defaultValue={club.website_url ?? ""}
                className={input}
                inputMode="url"
              />
            </label>
            <label className="flex flex-col gap-1 text-sm">
              Instagram
              <input
                name="instagram_handle"
                defaultValue={club.instagram_handle ?? ""}
                placeholder="@yourclub"
                className={input}
              />
            </label>
            <label className="flex flex-col gap-1 text-sm">
              Court price from (£ an hour)
              <input
                name="price_from"
                inputMode="decimal"
                placeholder="24"
                defaultValue={club.price_from_pence != null ? String(club.price_from_pence / 100) : ""}
                className={input}
              />
              <span className="text-xs text-cream/50">Shown as &ldquo;From £24 / hour&rdquo; on your page.</span>
            </label>
            <label className="flex flex-col gap-1 text-sm">
              Phone number for players
              <input
                name="public_phone"
                type="tel"
                autoComplete="off"
                defaultValue={club.public_phone ?? ""}
                className={input}
              />
              <span className="text-xs text-cream/50">Only add a number you&apos;re happy for anyone to call.</span>
            </label>
            <label className="flex flex-col gap-1 text-sm sm:col-span-2">
              Booking page
              <input
                name="booking_url"
                defaultValue={club.booking_url ?? ""}
                className={input}
                inputMode="url"
              />
              <span className="text-xs text-cream/50">
                {club.has_booking
                  ? "Shown as a Book a court button."
                  : "Saved for when you turn on the Book a court button."}
              </span>
            </label>
          </div>
        </ActionForm>
      </section>

      <section className={card} aria-labelledby="facilities">
        <h2 id="facilities" className="text-xl font-bold">
          Courts and facilities
        </h2>
        <p className="text-sm text-cream/60">These power the filters players use on the map.</p>
        <ActionForm action={saveFacilities} submit="Save facilities">
          <input type="hidden" name="slug" value={club.slug} />
          {grouped.map((g) =>
            g.items.length ? (
              <fieldset key={g.label} className="flex flex-col gap-2">
                <legend className="mb-1 text-sm font-semibold">{g.label}</legend>
                <div className="flex flex-wrap gap-2">
                  {g.items.map((f) => (
                    <label
                      key={f.id}
                      className="flex items-center gap-2 rounded-full border border-cream/15 px-3 py-1 text-sm has-[:checked]:border-brand-400 has-[:checked]:bg-brand-400/10"
                    >
                      <input type="checkbox" name="facility" value={f.id} defaultChecked={chosen.has(f.id)} />
                      {f.label}
                    </label>
                  ))}
                </div>
              </fieldset>
            ) : null,
          )}
        </ActionForm>
      </section>

      {facts && (
        <section className={`${card} border-amber-300/30`} aria-labelledby="quest-facts">
          <h2 id="quest-facts" className="text-xl font-bold">
            Club facts for quests
          </h2>
          <p className="text-sm text-cream/60">
            Only PadelHunt staff see this. Quests like Coast to Coast, Beside the Seaside, Inside the M25 and
            Island Hopper use these. Leave a box blank if you&apos;re not sure.
          </p>
          <ActionForm action={saveQuestFacts} submit="Save club facts">
            <input type="hidden" name="slug" value={club.slug} />
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="flex flex-col gap-1 text-sm">
                Nation
                <select name="nation" defaultValue={facts.nation ?? ""} className={input}>
                  <option value="">Not set</option>
                  <option value="england">England</option>
                  <option value="scotland">Scotland</option>
                  <option value="wales">Wales</option>
                  <option value="northern-ireland">Northern Ireland</option>
                </select>
              </label>
              <label className="flex flex-col gap-1 text-sm">
                Coast side
                <select name="coast_side" defaultValue={facts.coast_side ?? ""} className={input}>
                  <option value="">Not set</option>
                  <option value="west">West coast</option>
                  <option value="east">East coast</option>
                </select>
              </label>
              <label className="flex flex-col gap-1 text-sm">
                Miles to the nearest coast
                <input
                  name="coast_miles"
                  inputMode="decimal"
                  defaultValue={facts.coast_miles ?? ""}
                  placeholder="e.g. 2.5"
                  className={input}
                />
              </label>
              <label className="flex flex-col gap-1 text-sm">
                Inside the M25
                <select name="inside_m25" defaultValue={yesNo(facts.inside_m25)} className={input}>
                  <option value="">Not set</option>
                  <option value="yes">Yes</option>
                  <option value="no">No</option>
                </select>
              </label>
              <label className="flex flex-col gap-1 text-sm">
                On an island
                <select name="island" defaultValue={yesNo(facts.island)} className={input}>
                  <option value="">Not set</option>
                  <option value="yes">Yes</option>
                  <option value="no">No</option>
                </select>
              </label>
            </div>
          </ActionForm>
        </section>
      )}

      <section className={card} aria-labelledby="hours">
        <h2 id="hours" className="text-xl font-bold">
          Opening hours
        </h2>
        <ActionForm action={saveHours} submit="Save hours">
          <input type="hidden" name="slug" value={club.slug} />
          <div className="flex flex-col gap-2">
            {WEEKDAYS.map((day, d) => {
              const h = hoursByDay.get(d);
              return (
                <div key={day} className="grid grid-cols-[1fr_1fr_auto] items-center gap-2 text-sm max-sm:[&>span]:col-span-3 sm:grid-cols-[6rem_1fr_1fr_auto]">
                  <span>{day}</span>
                  <input
                    type="time"
                    name={`opens-${d}`}
                    aria-label={`${day} opens`}
                    defaultValue={h?.opens?.slice(0, 5) ?? ""}
                    className={input}
                  />
                  <input
                    type="time"
                    name={`closes-${d}`}
                    aria-label={`${day} closes`}
                    defaultValue={h?.closes?.slice(0, 5) ?? ""}
                    className={input}
                  />
                  <label className="flex items-center gap-1">
                    <input type="checkbox" name={`closed-${d}`} defaultChecked={h?.closed ?? false} /> Closed
                  </label>
                </div>
              );
            })}
          </div>
        </ActionForm>
      </section>

      <section className={card} aria-labelledby="perk">
        <h2 id="perk" className="text-xl font-bold">
          Player perk (optional)
        </h2>
        <p className="text-sm text-cream/60">
          Something small players get when they scan in, like free ball hire. Leave it empty for no perk.
        </p>
        <ActionForm action={savePerk} submit="Save perk">
          <input type="hidden" name="slug" value={club.slug} />
          <label className="flex flex-col gap-1 text-sm">
            Perk
            <input
              name="title"
              maxLength={80}
              defaultValue={perk?.title ?? ""}
              placeholder="Free ball hire on your first visit"
              className={input}
            />
          </label>
          <label className="flex flex-col gap-1 text-sm">
            Details (optional)
            <textarea
              name="details"
              rows={2}
              maxLength={500}
              defaultValue={perk?.details ?? ""}
              className={input}
            />
          </label>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" name="first_scan_only" defaultChecked={perk?.first_scan_only ?? true} />{" "}
            First visit only
          </label>
        </ActionForm>
      </section>

      {tier === "gold" && boost && (
        <section className={card} aria-labelledby="double-xp">
          <h2 id="double-xp" className="text-xl font-bold">
            Double XP weeks
          </h2>
          <p className="text-sm text-mist">
            Players earn double XP for scans at your club for {boost.days} days. Use one for a quiet week, an event or a
            grand opening. You have <strong className="text-paper">{boost.left}</strong> of {boost.tokens} left this year.
          </p>
          {boost.boosts.length > 0 && (
            <ul className="flex flex-col gap-2 text-sm">
              {boost.boosts.map((b) => {
                const started = new Date(b.starts_at) <= new Date();
                const over = new Date(b.ends_at) <= new Date();
                return (
                  <li key={b.id} className="flex flex-wrap items-center gap-3">
                    <span>
                      {ukDay(b.starts_at)} to {ukDay(b.ends_at)}
                      {over ? " · finished" : started ? " · running now" : " · booked"}
                      {b.source === "staff" ? " · from PadelHunt" : ""}
                    </span>
                    {!started && (
                      <form action={cancelDoubleXp}>
                        <input type="hidden" name="slug" value={club.slug} />
                        <input type="hidden" name="id" value={b.id} />
                        <button className="btn-quiet px-3 py-1 text-xs">Cancel</button>
                      </form>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
          {boost.left > 0 && (
            <ActionForm action={startDoubleXp} submit="Book a Double XP week" pendingLabel="Booking…">
              <input type="hidden" name="slug" value={club.slug} />
              <label className="flex flex-col gap-1 text-sm">
                Starts
                <input name="start_day" type="date" className={input} defaultValue={new Date().toISOString().slice(0, 10)} />
              </label>
            </ActionForm>
          )}
        </section>
      )}

      {todos.length > 0 && (
        <section className={card} aria-labelledby="reports">
          <h2 id="reports" className="text-xl font-bold">
            Players spotted something
          </h2>
          <p className="text-sm text-mist">
            PadelHunt checked these player reports and passed them to you. Fix them, then tick them off and
            we&apos;ll let the player know. We never share who sent them.
          </p>
          <ul className="flex flex-col gap-3">
            {todos.map((r) => (
              <li key={r.id} className="flex flex-col gap-2 border-t border-cream/10 pt-3 text-sm">
                <p className="font-semibold">{REPORT_REASONS[r.reason] ?? "A report"}</p>
                {r.message && <p className="whitespace-pre-line text-cream/80">{r.message}</p>}
                <p className="text-xs text-cream/50">Sent {ukDay(r.sent_at)}</p>
                <form action={fixedReport}>
                  <input type="hidden" name="slug" value={club.slug} />
                  <input type="hidden" name="id" value={r.id} />
                  <button className="btn-quiet px-3 py-1 text-xs">We&apos;ve fixed it</button>
                </form>
              </li>
            ))}
          </ul>
        </section>
      )}

      {tier === "gold" && crown?.has_crown && (
        <section className={card} aria-labelledby="crown">
          <h2 id="crown" className="text-xl font-bold">
            Club Crown
          </h2>
          <p className="text-sm text-mist">
            Every month the player who scans in on the most days wins your Crown coin. {crown.hunters}{" "}
            {crown.hunters === 1 ? "player is" : "players are"} racing for {monthOf(crown.month)}
            {crown.top.length > 0 ? `, led by @${crown.top[0]!.handle} on ${crown.top[0]!.visits}` : ""}.
          </p>
          <div className="flex flex-col gap-1 rounded-2xl border border-[#F2C14E]/40 p-4 text-sm">
            <p className="font-semibold text-paper">Monthly prize (optional)</p>
            <p className="text-cream/80">
              {crown.now ? `This month: ${crown.now.title}.` : "No prize this month, just the Crown coin."}
              {JSON.stringify(crown.next) !== JSON.stringify(crown.now)
                ? crown.next
                  ? ` From next month: ${crown.next.title}.`
                  : " From next month: no prize."
                : ""}
            </p>
            <p className="text-xs text-cream/50">
              You give the prize to the winner at your desk. They show a pass in the app. Changes start next
              month once players are racing for a prize.
            </p>
          </div>
          <ActionForm action={saveCrownPrize} submit="Save prize">
            <input type="hidden" name="slug" value={club.slug} />
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" name="offer" defaultChecked={!!(crown.next ?? crown.now)} />
              Offer a prize to the monthly winner
            </label>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="flex flex-col gap-1 text-sm">
                Kind of prize
                <select name="kind" defaultValue={(crown.next ?? crown.now)?.kind ?? "wallet_credit"} className={input}>
                  {PRIZE_KINDS.map(([k, label]) => (
                    <option key={k} value={k}>
                      {label}
                    </option>
                  ))}
                </select>
              </label>
              <label className="flex flex-col gap-1 text-sm">
                What they win
                <input
                  name="title"
                  maxLength={80}
                  placeholder="£20 Playtomic wallet credit"
                  defaultValue={(crown.next ?? crown.now)?.title ?? ""}
                  className={input}
                />
              </label>
              <label className="flex flex-col gap-1 text-sm sm:col-span-2">
                Details (optional)
                <input
                  name="details"
                  maxLength={300}
                  placeholder="Added to their account within a week"
                  defaultValue={(crown.next ?? crown.now)?.details ?? ""}
                  className={input}
                />
              </label>
            </div>
          </ActionForm>
          {crown.winners.length > 0 && (
            <div className="flex flex-col gap-2">
              <p className="font-semibold">Winners</p>
              <ul className="flex flex-col gap-2 text-sm">
                {crown.winners.map((w) => (
                  <li key={w.id} className="flex flex-wrap items-center gap-3 border-t border-cream/10 pt-2">
                    <span>
                      {monthOf(w.month)}: <strong className="text-paper">@{w.handle}</strong> · {w.visits} days
                      {w.prize ? ` · ${w.prize.title}` : ""}
                      {w.prize && w.given_at ? " · given" : ""}
                      {w.prize && !w.given_at && w.prize_until ? ` · claim by ${ukDay(w.prize_until)}` : ""}
                    </span>
                    {w.prize && (
                      <form action={markCrownPrize}>
                        <input type="hidden" name="slug" value={club.slug} />
                        <input type="hidden" name="id" value={w.id} />
                        <input type="hidden" name="given" value={w.given_at ? "false" : "true"} />
                        <button className="btn-quiet px-3 py-1 text-xs">{w.given_at ? "Undo" : "Mark as given"}</button>
                      </form>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>
      )}

      <section className={card} aria-labelledby="reviews">
        <h2 id="reviews" className="text-xl font-bold">
          Reviews
        </h2>
        <p className="text-sm text-cream/60">
          Thank players and answer fairly: one public reply per review. If a review breaks the rules, report
          it from your public page and a moderator will check it.
        </p>
        {reviews?.length ? (
          <ul className="flex flex-col gap-4">
            {reviews.map((r) => {
              const reply = r.review_replies;
              return (
                <li key={r.id} className="flex flex-col gap-2 border-t border-cream/10 pt-3">
                  <p className="text-sm">
                    <span
                      className="tracking-wider text-brand-300"
                      aria-label={`${r.overall} out of 5 stars`}
                    >
                      {starString(r.overall)}
                    </span>
                    {r.verified_visit && <span className="ml-2 text-xs text-brand-300">Verified visit</span>}
                    <span className="ml-2 text-xs text-cream/50">
                      {monthLabel(r.played_month) ??
                        new Date(r.created_at).toLocaleDateString("en-GB", { timeZone: "Europe/London" })}
                    </span>
                  </p>
                  {r.body && <p className="whitespace-pre-line text-sm text-cream/80">{r.body}</p>}
                  {reply?.status === "removed" ? (
                    <p className="text-xs text-red-300">
                      Your reply was taken down by a moderator
                      {reply.removed_reason ? `: ${reply.removed_reason}` : "."}
                    </p>
                  ) : (
                    <ActionForm
                      action={replyToReview}
                      submit={reply ? "Update reply" : "Reply"}
                      className="flex flex-col gap-2"
                    >
                      <input type="hidden" name="slug" value={club.slug} />
                      <input type="hidden" name="review" value={r.id} />
                      {reply?.status === "held" && (
                        <p className="text-xs text-amber-300">Your reply is waiting for a moderator.</p>
                      )}
                      <textarea
                        name="body"
                        rows={2}
                        maxLength={1000}
                        defaultValue={reply?.body ?? ""}
                        aria-label="Your reply"
                        placeholder="Thanks for coming! …"
                        className={input}
                      />
                    </ActionForm>
                  )}
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="text-sm text-cream/60">
            No reviews yet. Players can rate your club after they scan in.
          </p>
        )}
      </section>
    </>
  );
}

export default function ManageClubPage(props: PageProps<"/manage/[slug]">) {
  return (
    <main className={`${clubFont} rise mx-auto flex w-full max-w-3xl flex-1 flex-col gap-5 px-4 pb-10`}>
      <Suspense fallback={<p className="py-10 text-mist">Loading…</p>}>
        <Dashboard params={props.params} />
      </Suspense>
    </main>
  );
}
