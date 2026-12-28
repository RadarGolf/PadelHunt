import Link from "next/link";
import { cap, dayName, eventLine, inWords, money, ukDay, WANTED } from "@/lib/club-events";
import { clock } from "@/lib/game-link";
import { requireClubAccess } from "@/lib/manage";
import { Bolt, Frame, hot, Plus, quiet } from "../frame";
import { ClubTabs, PageHead } from "../tabs";
import { courtGone } from "./actions";
import { AddEvent } from "./add-event";
import type { ClubCalendar } from "./types";

export const metadata = { title: "Club calendar", robots: { index: false } };

const WEEKS = ["Now", "Next", "In two", "In three"];

function Stat({ n, label, wide }: { n: string; label: string; wide?: boolean }) {
  return (
    <div className={`text-right ${wide ? "min-w-24" : "min-w-20"}`}>
      <p className="text-lg leading-tight font-semibold tabular-nums">{n}</p>
      <p className="text-sm text-mist">{label}</p>
    </div>
  );
}

function Line({ iso, title, line, badge, children }: { iso: string; title: React.ReactNode; line: string; badge?: string | null; children: React.ReactNode }) {
  const day = ukDay(iso);
  return (
    <li className="flex flex-wrap items-center gap-x-5 gap-y-3 border-t border-paper/10 py-4 first:border-0">
      <p className="w-13 text-center">
        <span className="block text-sm leading-tight text-paper/80">{dayName(day, "short")}</span>
        <span className="block text-xl leading-tight font-semibold tabular-nums">{Number(day.slice(8))}</span>
      </p>
      <div className="min-w-52 flex-1">
        <p className="text-[17px] leading-snug font-semibold">
          {title}
          {badge ? <span className="ml-2.5 rounded-full bg-paper/10 px-2.5 py-0.5 align-[2px] text-xs font-semibold">{badge}</span> : null}
        </p>
        <p className="text-[15px] text-mist">{line}</p>
      </div>
      <div className="flex items-center gap-4 max-sm:w-full max-sm:justify-between max-sm:pl-18">{children}</div>
    </li>
  );
}

async function Calendar({ params }: { params: PageProps<"/manage/[slug]/calendar">["params"] }) {
  const { slug } = await params;
  const { supabase, club } = await requireClubAccess(slug);
  const { data, error } = await supabase.rpc("club_calendar", { club_slug: club.slug });
  if (error) throw new Error(`Could not load the calendar: ${error.message}`);
  const c = data as unknown as ClubCalendar;
  const base = `/manage/${club.slug}/calendar`;
  const lines = [
    ...c.courts.map((x) => ({ at: x.starts_at, court: x, event: null })),
    ...c.events.map((x) => ({ at: x.starts_at, court: null, event: x })),
  ].sort((a, b) => a.at.localeCompare(b.at));
  const now = c.planned[0];
  const top = Math.max(1, ...c.planned.map((w) => w?.hunters ?? 0));
  const some = c.planned.some(Boolean);

  if (c.tier === "inactive")
    return (
      <>
        <ClubTabs slug={club.slug} name={club.name} at="calendar" />
        <PageHead title="Your week ahead" sub="What players see, and who’s on the way." />
        <section className="club-panel max-w-xl p-7">
          <h2 className="text-xl">Your calendar comes with a plan</h2>
          <p className="mt-2 text-mist">Basic and Gold clubs can put on events, post courts that come free, and see how many players plan to visit.</p>
          <Link href={`/manage/${club.slug}#plan`} className={`${hot} mt-5`}>
            See your plan
          </Link>
        </section>
      </>
    );

  return (
    <>
      <ClubTabs slug={club.slug} name={club.name} at="calendar" />
      <PageHead title="Your week ahead" sub="What players see, and who’s on the way.">
        <Link href={`${base}/court`} className={quiet}>
          <Bolt />
          Post a free court
        </Link>
        <AddEvent slug={club.slug} limit={c.limit} live={c.live} className={hot}>
          <Plus />
          Add an event
        </AddEvent>
      </PageHead>

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
        <section className="club-panel p-5 sm:p-7" aria-labelledby="on">
          <h2 id="on" className="text-[22px]">
            What&apos;s on
          </h2>
          {lines.length ? (
            <ul className="mt-2">
              {lines.map(({ court: x, event: e }) =>
                x ? (
                  <Line key={`c${x.id}`} iso={x.starts_at} title={`Free court at ${clock(x.starts_at)}`} line={[`${x.minutes} minutes`, money(x.price_pence)].filter(Boolean).join(", ")}>
                    <Stat n={x.told.toLocaleString("en-GB")} label={x.told === 1 ? "player told" : "players told"} />
                    <form action={courtGone.bind(null, club.slug, x.id)}>
                      <button className={`${quiet} club-pill-small`} aria-label={`The court at ${clock(x.starts_at)} has gone`}>
                        It&apos;s gone
                      </button>
                    </form>
                  </Line>
                ) : e ? (
                  <Line
                    key={e.id}
                    iso={e.starts_at}
                    title={
                      <Link href={`${base}/${e.id}`} className="decoration-1 underline-offset-4 hover:underline focus-visible:underline">
                        {e.title}
                      </Link>
                    }
                    line={eventLine(e)}
                    badge={e.status === "draft" ? "Saved for later" : e.double_xp ? "Double XP" : null}
                  >
                    {e.status === "draft" ? (
                      <Link href={`${base}/${e.id}/edit`} className={`${quiet} club-pill-small`}>
                        Finish it
                      </Link>
                    ) : e.booking === "list" ? (
                      <>
                        <Stat n={`${e.taken} of ${e.places}`} label="places taken" wide />
                        <Stat n={String(e.first_visits)} label={e.first_visits === 1 ? "first visit" : "first visits"} />
                      </>
                    ) : (
                      <>
                        <Stat n={e.taps.toLocaleString("en-GB")} label={e.taps === 1 ? "booking tap" : "booking taps"} wide />
                        <Stat n={String(e.going)} label={e.going === 1 ? "says they’re going" : "say they’re going"} wide />
                      </>
                    )}
                  </Line>
                ) : null,
              )}
            </ul>
          ) : (
            <p className="mt-3 max-w-prose text-mist">Nothing yet. Add your next social or Americano, and it goes on your page and into players&apos; calendars.</p>
          )}
        </section>

        <div className="flex flex-col gap-5">
          <section className="club-panel p-7" aria-labelledby="planned">
            {now ? <p className="text-[54px] leading-none font-semibold tracking-tight tabular-nums">{now.hunters}</p> : null}
            <h2 id="planned" className={`text-[17px] ${now ? "mt-3" : ""}`}>
              {now ? "hunters plan to visit this week" : "Who’s planning to visit"}
            </h2>
            {now?.new ? <p className="text-[15px] text-mist">{`${cap(inWords(now.new))} ${now.new === 1 ? "has" : "have"} never been before.`}</p> : null}
            {some ? (
              <ol className="mt-6 grid h-36 grid-cols-4 items-end gap-3">
                {c.planned.map((w, i) => (
                  <li key={WEEKS[i]} className="flex h-full flex-col items-center justify-end gap-2 text-center text-sm">
                    <span className="font-semibold tabular-nums">{w ? w.hunters : <span className="font-normal text-mist">Few</span>}</span>
                    <span className="w-full rounded-t-lg bg-hunt" style={{ height: w ? `${(w.hunters / top) * 64}%` : 3 }} aria-hidden />
                    <span className="text-mist">
                      <span className="sr-only">Week: </span>
                      {WEEKS[i]}
                    </span>
                  </li>
                ))}
              </ol>
            ) : null}
            <p className="mt-5 text-sm leading-relaxed text-balance text-mist">From games and events in players&apos; calendars. We only show a total, once five or more are coming.</p>
          </section>
          {c.wanted ? (
            <section className="club-panel p-7" aria-labelledby="wanted">
              <h2 id="wanted" className="text-[21px]">
                Wanted near you
              </h2>
              <p className="mt-2 text-balance">{`${c.wanted.players.toLocaleString("en-GB")} players within 10 miles ${WANTED[c.wanted.kind][0]}`}</p>
              <AddEvent slug={club.slug} limit={c.limit} live={c.live} href={`${base}/new?kind=${c.wanted.kind}`} className={`${quiet} mt-5 w-full`}>
                {WANTED[c.wanted.kind][1]}
              </AddEvent>
            </section>
          ) : null}
        </div>
      </div>
    </>
  );
}

export default function CalendarPage(props: PageProps<"/manage/[slug]/calendar">) {
  return (
    <Frame>
      <Calendar params={props.params} />
    </Frame>
  );
}
