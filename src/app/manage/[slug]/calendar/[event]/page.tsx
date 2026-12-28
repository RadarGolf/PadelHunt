import Link from "next/link";
import { notFound } from "next/navigation";
import { cap, dayMonth, dayName, eventSub, inWords, ukDay } from "@/lib/club-events";
import { clock } from "@/lib/game-link";
import { requireClubAccess } from "@/lib/manage";
import { Frame, hot } from "../../frame";
import { ClubTabs, PageHead } from "../../tabs";
import type { ClubEvent } from "../types";
import { CallOff, DropDraft, MessageBox, PeopleList, TokenCard } from "./parts";

export const metadata = { title: "Your event", robots: { index: false } };

async function Event({ params, searchParams }: PageProps<"/manage/[slug]/calendar/[event]">) {
  const [{ slug, event }, q] = await Promise.all([params, searchParams]);
  const { supabase, club } = await requireClubAccess(slug);
  const [{ data, error }, { data: boost }] = await Promise.all([supabase.rpc("club_event", { event }), supabase.rpc("club_boost_status", { club_slug: club.slug })]);
  if (error || !data) notFound();
  const e = data as unknown as ClubEvent;
  const list = e.booking === "list";
  const open = e.status === "live" && !e.over;
  const tokens = (boost as { tier?: string; left?: number } | null)?.tier === "gold" ? ((boost as { left?: number }).left ?? 0) : 0;
  const upcoming = open && new Date(e.starts_at) > new Date();
  const state = e.status === "off" ? "You called this one off." : e.over ? "This one’s finished." : e.status === "draft" ? "Only your team can see this until you put it live." : null;

  return (
    <>
      <ClubTabs slug={club.slug} name={club.name} at="calendar" />
      <PageHead title={e.title} sub={eventSub(e)}>
        {open ? <CallOff slug={club.slug} id={e.id} title={e.title} told={e.going + e.waiting + e.people.filter((p) => p.state === "offered").length} /> : null}
        {e.status === "draft" ? <DropDraft slug={club.slug} id={e.id} /> : null}
        {open || e.status === "draft" ? (
          <Link href={`/manage/${club.slug}/calendar/${e.id}/edit`} className={hot}>
            {e.status === "draft" ? "Finish it" : "Edit"}
          </Link>
        ) : null}
      </PageHead>
      {state ? <p className="mb-6 rounded-2xl bg-panel-2 px-5 py-4 print:hidden">{state}</p> : null}
      {q.token === "no" ? (
        <p role="alert" className="mb-6 rounded-2xl bg-panel-2 px-5 py-4 text-red-400 print:hidden">
          Your event is live, but we couldn&apos;t use the token. Try again below.
        </p>
      ) : null}
      {e.status === "draft" ? null : (
        <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
          {list ? (
            <PeopleList slug={club.slug} id={e.id} people={e.people.map((p) => ({ ...p, joined: dayMonth(p.joined_at) }))} canRemove={open} over={e.over} />
          ) : (
            <section className="club-panel p-7">
              <h2 className="text-[22px]">So far</h2>
              <dl className="mt-3">
                {(
                  [
                    ["Booking taps", e.taps],
                    ["Say they’re going", e.going],
                    ["Will be visiting for the first time", e.first_visits],
                    ...(e.scanned || e.over ? [["Scanned in", e.scanned]] : []),
                  ] as [string, number][]
                ).map(([k, v]) => (
                  <div key={k} className="flex min-h-15 items-center justify-between gap-4 border-t border-paper/10 first:border-0">
                    <dt>{k}</dt>
                    <dd className="text-xl font-semibold tabular-nums">{v.toLocaleString("en-GB")}</dd>
                  </div>
                ))}
              </dl>
              <p className="mt-3 text-sm text-mist">People book this on your own page, so your booking system has the full list.</p>
            </section>
          )}
          <div className="flex flex-col gap-5 print:hidden">
            {list ? (
              <section className="club-panel p-7" aria-label="Places">
                <p className="text-[54px] leading-none font-semibold tracking-tight tabular-nums">{e.taken}</p>
                <p className="mt-3 text-[17px] font-semibold">{`of ${e.places} places taken`}</p>
                <div className="mt-4 h-2.5 overflow-hidden rounded-full bg-paper/12" aria-hidden>
                  <div className="h-full rounded-full bg-hunt" style={{ width: `${Math.min(100, (e.taken / (e.places || 1)) * 100)}%` }} />
                </div>
                <p className="mt-3 text-[15px] text-mist">
                  {e.scanned || e.over ? `${cap(inWords(e.scanned))} scanned in.` : e.first_visits ? `${cap(inWords(e.first_visits))} will be visiting for the first time.` : "Everyone so far has been before."}
                  {e.waiting ? ` ${cap(inWords(e.waiting))} ${e.waiting === 1 ? "is" : "are"} waiting.` : ""}
                </p>
              </section>
            ) : null}
            {open && e.going ? <MessageBox slug={club.slug} id={e.id} going={e.going} /> : null}
            {e.double_xp ? (
              <section className="club-panel p-6">
                <h2 className="text-[17px]">Double XP is on</h2>
                <p className="mt-1 text-sm text-mist">Everyone who scans in gets twice the XP.</p>
              </section>
            ) : upcoming && tokens > 0 ? (
              <TokenCard slug={club.slug} id={e.id} title={e.title} day={dayName(ukDay(e.starts_at))} night={dayMonth(e.starts_at)} runs={`${clock(e.starts_at)} to ${clock(e.ends_at)}`} left={tokens} />
            ) : null}
            {list ? <p className="px-2 text-sm leading-relaxed text-mist">You see first names so you can check people in. The list is deleted 30 days after the event.</p> : null}
          </div>
        </div>
      )}
    </>
  );
}

export default function EventPage(props: PageProps<"/manage/[slug]/calendar/[event]">) {
  return (
    <Frame>
      <Event {...props} />
    </Frame>
  );
}
