import Link from "next/link";
import { Suspense } from "react";
import { Bars, Tile, WeekColumns } from "@/components/numbers";
import { requireStaff } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

type Kept = { of: number; n: number };
type Health = {
  players: number;
  weeks: { week: string; joined: number; active: number; scans: number }[];
  joined: { n: number; first: number; second: number };
  week_4: Kept;
  week_12: Kept;
  counts: Partial<Record<string, number>>;
  features: Record<
    "quests_finished" | "crew_quests_finished" | "crews" | "games" | "games_filled" | "say_booked" | "pro_paying" | "pro_trial",
    number
  >;
  suggested: { said_yes: number; said_no: number; opened: number; visited: number; new_club: number };
  partners: number;
  partners_scanned: number;
  clubs: { slug: string; name: string; scans: number; players: number; views: number; bookings: number }[];
};

const box = "flex min-w-0 flex-col gap-4 rounded-lg border border-cream/10 p-4";
/** "12 of 40 (30%)": the count always goes with the share, because a share of a few people means little. */
const share = (n: number, of: number) => `${n.toLocaleString("en-GB")} of ${of.toLocaleString("en-GB")}${of ? ` (${Math.round((n / of) * 100)}%)` : ""}`;

type NoCoin = { games: number; clubs: { slug: string; name: string; town: string | null; games: number; hosts: number; wants: number }[] };

function Box({ title, note, children }: { title: string; note?: string; children: React.ReactNode }) {
  return (
    <section className={box}>
      <div>
        <h2 className="font-semibold">{title}</h2>
        {note && <p className="text-sm text-cream/60">{note}</p>}
      </div>
      {children}
    </section>
  );
}

async function Report() {
  await requireStaff();
  const db = await createClient();
  const [{ data, error }, plain] = await Promise.all([db.rpc("admin_health"), db.rpc("games_without_coin")]);
  if (error) throw new Error(`Could not load the numbers: ${error.message}`);
  if (plain.error) throw new Error(`Could not load the games: ${plain.error.message}`);
  const h = data as unknown as Health;
  const noCoin = plain.data as unknown as NoCoin;
  const c = (kind: string) => h.counts[kind] ?? 0;
  const week = h.weeks.at(-1);
  const weekly = (key: "joined" | "active" | "scans") => h.weeks.map((w) => ({ week: w.week, value: w[key] }));
  return (
    <>
      <dl className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Tile label="Players" value={h.players} note="Everyone with an account" />
        <Tile label="Scanned this week" value={week?.active ?? 0} note="Players, since Monday" />
        <Tile label="Clubs scanned" value={h.partners_scanned} note={`Of ${h.partners} partner clubs, 30 days`} />
        <Tile label="Paying for Pro" value={h.features.pro_paying} note={`${h.features.pro_trial} more on the free month`} />
      </dl>

      <div className="grid gap-4 lg:grid-cols-3">
        <div className={box}><WeekColumns title="New players" weeks={weekly("joined")} /></div>
        <div className={box}><WeekColumns title="Players who scanned" weeks={weekly("active")} /></div>
        <div className={box}><WeekColumns title="Scans" weeks={weekly("scans")} /></div>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Box title="Do new players get going?" note="Everyone who joined in the last 90 days.">
          <Bars
            of={h.joined.n}
            items={[
              { label: "Joined", value: h.joined.n },
              { label: "Scanned at a club", value: h.joined.first, note: share(h.joined.first, h.joined.n) },
              { label: "Scanned on a second day", value: h.joined.second, note: share(h.joined.second, h.joined.n) },
            ]}
          />
        </Box>
        <Box title="Do they stick around?" note="Of players whose first scan was long enough ago.">
          <Bars
            of={Math.max(h.week_4.of, h.week_12.of)}
            items={[
              { label: "Still scanning in month two", value: h.week_4.n, note: share(h.week_4.n, h.week_4.of) },
              { label: "Still scanning in month four", value: h.week_12.n, note: share(h.week_12.n, h.week_12.of) },
            ]}
          />
        </Box>
        <Box title="Signing up" note="Times each step was reached, last 30 days.">
          <Bars
            items={[
              { label: "Opened the welcome", value: c("join_welcome") },
              { label: "Made an account", value: c("join_account") },
              { label: "Picked a home town", value: c("join_town") },
              { label: "Made a hunter", value: c("join_hunter") },
              { label: "Finished", value: c("join_done") },
            ]}
          />
        </Box>
        <Box title="Scanning in" note="How often scanning went wrong, last 30 days.">
          <Bars
            items={[
              { label: "Opened the scanner", value: c("scan_open") },
              { label: "Camera off", value: c("scan_camera_off") },
              { label: "Not a club’s code", value: c("scan_wrong_code") },
              { label: "Too far away", value: c("scan_too_far") },
              { label: "Location off", value: c("scan_no_location") },
              { label: "Weak location", value: c("scan_inaccurate") },
              { label: "Something else", value: c("scan_failed") },
            ]}
          />
        </Box>
        <Box title="Games, crews and quests" note="Last 30 days, except crews, which is right now.">
          <Bars
            items={[
              { label: "Quests finished", value: h.features.quests_finished },
              { label: "Crew Quests finished", value: h.features.crew_quests_finished },
              { label: "Crews of two or more", value: h.features.crews },
              { label: "Games planned", value: h.features.games },
              { label: "Games with someone else in", value: h.features.games_filled },
              { label: "Shared links opened", value: c("link_open") },
              { label: "Players who say they booked", value: h.features.say_booked },
            ]}
          />
        </Box>
        <Box title="What players tap" note="On club pages, games and Pro, last 30 days.">
          <Bars
            items={[
              { label: "Club pages opened", value: c("club_view") },
              { label: "Booking buttons", value: c("club_book") + c("game_book") + c("link_book") },
              { label: "Directions", value: c("club_directions") },
              { label: "Club websites", value: c("club_website") },
              { label: "Club phone and Instagram", value: c("club_contact") },
              { label: "Hunter Pro page opened", value: c("pro_view") },
              { label: "Started joining Pro", value: c("pro_start") },
            ]}
          />
        </Box>
      </div>

      <Box
        title="Do our suggestions send people to clubs?"
        note={`Last 90 days, only for the ${h.suggested.said_yes.toLocaleString("en-GB")} ${h.suggested.said_yes === 1 ? "player" : "players"} who said yes to this. ${h.suggested.said_no.toLocaleString("en-GB")} said no.`}
      >
        <Bars
          of={h.suggested.opened}
          items={[
            { label: "Opened a club we suggested", value: h.suggested.opened },
            { label: "Scanned there within 30 days", value: h.suggested.visited, note: share(h.suggested.visited, h.suggested.opened) },
            { label: "Of those, new to the club", value: h.suggested.new_club, note: share(h.suggested.new_club, h.suggested.visited) },
          ]}
        />
      </Box>

      <Box
        title="Games planned at clubs that haven’t joined"
        note={`${noCoin.games.toLocaleString("en-GB")} in the last 30 days. Good clubs to call next.`}
      >
        {noCoin.clubs.length === 0 ? (
          <p className="text-sm text-cream/60">Nothing yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[26rem] text-sm">
              <thead>
                <tr className="text-cream/60">
                  <th scope="col" className="py-2 text-left font-normal">Club</th>
                  {["Games", "Players planning", "Want a coin"].map((t) => (
                    <th key={t} scope="col" className="py-2 pl-4 text-right font-normal">{t}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {noCoin.clubs.map((club) => (
                  <tr key={club.slug} className="border-t border-cream/10">
                    <th scope="row" className="py-2 text-left font-normal">
                      <Link href={`/manage/${club.slug}`} className="hover:underline">{club.name}</Link>
                      {club.town && <span className="text-cream/60">, {club.town}</span>}
                    </th>
                    {[club.games, club.hosts, club.wants].map((v, i) => (
                      <td key={i} className="py-2 pl-4 text-right tabular-nums">{v.toLocaleString("en-GB")}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Box>

      <Box title="Busiest clubs" note="Last 30 days.">
        {h.clubs.length === 0 ? (
          <p className="text-sm text-cream/60">Nothing yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[30rem] text-sm">
              <thead>
                <tr className="text-cream/60">
                  <th scope="col" className="py-2 text-left font-normal">Club</th>
                  {["Scans", "Players", "Page views", "Booking taps"].map((t) => (
                    <th key={t} scope="col" className="py-2 pl-4 text-right font-normal">{t}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {h.clubs.map((club) => (
                  <tr key={club.slug} className="border-t border-cream/10">
                    <th scope="row" className="py-2 text-left font-normal">
                      <Link href={`/manage/${club.slug}`} className="hover:underline">{club.name}</Link>
                    </th>
                    {[club.scans, club.players, club.views, club.bookings].map((v, i) => (
                      <td key={i} className="py-2 pl-4 text-right tabular-nums">{v.toLocaleString("en-GB")}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Box>
    </>
  );
}

export default function HealthPage() {
  return (
    <section className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-bold">Health</h1>
        <p className="text-sm text-cream/70">How PadelHunt is doing. Totals only, with no player names.</p>
      </div>
      <Suspense fallback={<p className="text-cream/60">Adding it all up…</p>}>
        <Report />
      </Suspense>
    </section>
  );
}
