import Link from "next/link";
import { bestReturner, cap, inWords, type EventTotals } from "@/lib/club-events";
import { requireClubAccess } from "@/lib/manage";
import { Frame } from "../frame";
import { Numbers, type ClubNumbers } from "../numbers";
import { ClubTabs, PageHead } from "../tabs";

export const metadata = { title: "Your numbers", robots: { index: false } };

type EventNumbers = { tier: "inactive" | "basic" | "gold"; events: number; scanned: number; taps: number; first_visits?: number; came_back?: number; no_show?: number | null; by_event: EventTotals[] };
const n = (v: number) => v.toLocaleString("en-GB");

function Tile({ label, value, note }: { label: string; value: string; note: string }) {
  return (
    <div className="club-panel p-6">
      <dt className="text-paper/80">{label}</dt>
      <dd className="mt-1 text-[38px] leading-tight font-semibold tracking-tight tabular-nums">{value}</dd>
      <dd className="text-[15px] text-mist">{note}</dd>
    </div>
  );
}

async function Page({ params }: Pick<PageProps<"/manage/[slug]/numbers">, "params">) {
  const { slug } = await params;
  const { supabase, club } = await requireClubAccess(slug);
  const [{ data: ev, error }, { data: numbers }] = await Promise.all([supabase.rpc("club_event_numbers", { club_slug: club.slug }), supabase.rpc("club_numbers", { club_slug: club.slug })]);
  if (error) throw new Error(`Could not load the numbers: ${error.message}`);
  const x = ev as unknown as EventNumbers;
  const gold = x.tier === "gold";
  const best = bestReturner(x.by_event);
  const share = x.first_visits && x.scanned ? Math.round((x.first_visits / x.scanned) * 100) : 0;
  const th = "px-3 py-3 text-right text-sm font-medium text-paper/80";
  const td = "px-3 py-4 text-right tabular-nums";

  if (x.tier === "inactive")
    return (
      <>
        <ClubTabs slug={club.slug} name={club.name} at="numbers" />
        <PageHead title="Your numbers" sub="Totals only, so players stay private." />
        <p className="text-mist">
          Numbers come with Basic and Gold.{" "}
          <Link href={`/manage/${club.slug}#plan`} className="text-paper underline underline-offset-4">
            See your plan
          </Link>
        </p>
      </>
    );

  return (
    <>
      <ClubTabs slug={club.slug} name={club.name} at="numbers" />
      <PageHead title="Your events" sub="The last 90 days. Totals only, so players stay private." />
      {x.events ? (
        <div className="flex flex-col gap-5">
          <dl className={`grid gap-4 sm:grid-cols-2 ${gold ? "lg:grid-cols-4" : ""}`}>
            <Tile label="Scanned in" value={n(x.scanned)} note={`across ${n(x.events)} ${x.events === 1 ? "event" : "events"}`} />
            {gold ? (
              <>
                <Tile label="First visits" value={n(x.first_visits ?? 0)} note={x.scanned ? `${share}% of everyone who came` : "nobody has scanned in yet"} />
                <Tile label="Came back" value={n(x.came_back ?? 0)} note={x.first_visits ? `of those ${n(x.first_visits)}, within 30 days` : "within 30 days of a first visit"} />
                <Tile label="Didn’t turn up" value={x.no_show == null ? "–" : `${x.no_show}%`} note={x.no_show == null ? "you haven’t run a list yet" : "of people on your lists"} />
              </>
            ) : (
              <Tile label="Booking taps" value={n(x.taps)} note="to your own booking page" />
            )}
          </dl>
          <section className="club-panel overflow-x-auto p-5 sm:p-7" aria-labelledby="by-event">
            <h2 id="by-event" className="text-[21px]">
              By event
            </h2>
            <table className="mt-3 w-full min-w-[640px] border-collapse">
              <thead>
                <tr className="border-b border-paper/10">
                  <th scope="col" className={th.replace("text-right", "text-left")}>Event</th>
                  <th scope="col" className={th}>Times run</th>
                  <th scope="col" className={th}>Booking taps</th>
                  <th scope="col" className={th}>Scanned in</th>
                  {gold ? (
                    <>
                      <th scope="col" className={th}>First visits</th>
                      <th scope="col" className={th}>Came back</th>
                    </>
                  ) : null}
                </tr>
              </thead>
              <tbody>
                {x.by_event.map((e) => (
                  <tr key={e.title} className="border-b border-paper/10 last:border-0">
                    <th scope="row" className="px-3 py-4 text-left font-semibold">{e.title}</th>
                    <td className={td}>{n(e.nights)}</td>
                    <td className={td}>{e.taps == null ? "No link" : n(e.taps)}</td>
                    <td className={td}>{n(e.scanned)}</td>
                    {gold ? (
                      <>
                        <td className={td}>{n(e.first_visits ?? 0)}</td>
                        <td className={td}>{n(e.came_back ?? 0)}</td>
                      </>
                    ) : null}
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
          {best ? (
            <section className="flex flex-wrap items-center justify-between gap-5 rounded-[26px] bg-gradient-to-br from-[#C10801] to-[#D94A00] px-7 py-6">
              <div>
                <h2 className="text-xl">{`Your ${best.title} brings the most people back`}</h2>
                <p>{`${cap(inWords(best.came_back))} of its ${best.first_visits} first visitors returned within 30 days.`}</p>
              </div>
              <Link href={`/manage/${club.slug}/calendar/new?title=${encodeURIComponent(best.title)}`} className="club-pill" style={{ background: "#F9F9F9", color: "#000" }}>
                Run it more often
              </Link>
            </section>
          ) : null}
          {gold ? null : <p className="text-mist">Gold also shows first visits, who came back and how many people didn&apos;t turn up.</p>}
        </div>
      ) : (
        <section className="club-panel p-7">
          <h2 className="text-xl">No events in the last 90 days</h2>
          <p className="mt-1 text-mist">Once you&apos;ve run one, you&apos;ll see how many people came and who was new.</p>
          <Link href={`/manage/${club.slug}/calendar`} className="club-pill mt-5">
            Go to your calendar
          </Link>
        </section>
      )}
      {numbers ? (
        <div className="mt-8">
          <Numbers numbers={numbers as unknown as ClubNumbers} card="club-panel flex flex-col gap-4 p-5 sm:p-7" title="Your club" />
        </div>
      ) : null}
    </>
  );
}

export default function NumbersPage(props: PageProps<"/manage/[slug]/numbers">) {
  return (
    <Frame>
      <Page params={props.params} />
    </Frame>
  );
}
