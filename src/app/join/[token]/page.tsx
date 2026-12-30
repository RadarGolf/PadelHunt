import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { gbp, quote, DEFAULT_PRICES } from "@/lib/club-join";
import { getInvite, getPlanPrices } from "@/lib/club-join-data";
import { createClient } from "@/lib/supabase/server";
import { DeadLink, JoinHeader, btn, card, mono } from "../ui";
import { PreviewToggle } from "./preview-toggle";

export const metadata = { title: "Your club on PadelHunt", robots: { index: false, follow: false } };

const PERKS = [
  { tag: "COLLECTABLE", title: "Players scan in and collect you", body: "A QR stand at your desk. Every scan earns players XP, and the most-scanned clubs rank highest in city and town searches." },
  { tag: "BOOKINGS", title: "A Book here button", body: "Straight to your Playtomic, MATCHi or own booking page. We take no commission." },
  { tag: "YOUR PAGE", title: "Photos, hours and links", body: "Basic gets 6 photos. Gold adds more photos, a video, featured placement, player reviews and the Club Crown leaderboard." },
  { tag: "NUMBERS", title: "See who comes back", body: "Scans, new collectors and booking taps on your club dashboard." },
];

async function Landing({ params }: { params: PageProps<"/join/[token]">["params"] }) {
  const { token } = await params;
  const invite = await getInvite(token);
  if (!invite) return <DeadLink state="missing" />;
  if (invite.state === "expired" || invite.state === "revoked") return <DeadLink state={invite.state} />;
  if (invite.member) redirect(invite.club.tier === "inactive" ? `/join/${token}/plan` : `/manage/${invite.club.slug}`);
  if (invite.state === "claimed") return <DeadLink state="claimed" />;

  const prices = await getPlanPrices(await createClient()).catch(() => DEFAULT_PRICES);
  const basic = quote("basic", "year", prices, invite.founding_open);
  const gold = quote("gold", "year", prices, invite.founding_open);
  const basicMonth = quote("basic", "month", prices, invite.founding_open);
  const goldMonth = quote("gold", "month", prices, invite.founding_open);
  const { club, wants } = invite;
  const next = `/join/${token}/account`;

  return (
    <main className="mx-auto flex w-full max-w-[1160px] flex-col gap-12 px-6 pt-10 pb-14">
      <section className="flex flex-wrap items-center gap-10">
        <div className="flex min-w-0 flex-[999_1_480px] flex-col gap-5">
          <span className={`${mono} self-start rounded-full border border-ash px-3 py-1.5`}>
            Personal link for {club.name}
            {club.town ? ` · ${club.town}` : ""}
          </span>
          <h1 className="text-4xl leading-[1.04] sm:text-[52px]">
            {wants > 0 ? (
              <>
                {wants} {wants === 1 ? "player wants" : "players want"} to collect {club.name}.
              </>
            ) : (
              <>{club.name} is on the PadelHunt map. It&apos;s just not live yet.</>
            )}
          </h1>
          <p className="max-w-[560px] text-lg leading-relaxed text-mist">
            Right now your pin is grey, so players can&apos;t collect you. Claim your page, pick a plan and you&apos;re
            live today.{wants > 0 ? ` The moment you go live, all ${wants} get a notification.` : ""}
          </p>
          <div className="flex flex-wrap items-center gap-3">
            <Link href={next} className={btn}>Claim {club.name}</Link>
            <span className="text-sm text-mist">About 5 minutes</span>
          </div>
          <dl className="flex flex-wrap gap-6 pt-2">
            <div className="flex flex-col-reverse gap-0.5">
              <dt className="text-[13px] text-mist">players waiting</dt>
              <dd className="font-mono text-[28px]">{wants}</dd>
            </div>
            <div className="flex flex-col-reverse gap-0.5">
              <dt className="text-[13px] text-mist">
                {invite.flagship ? "for Gold in year one" : `a month for Basic${basic.founding ? " in year one, paid up front" : ", billed yearly"}`}
              </dt>
              <dd className="font-mono text-[28px]">{invite.flagship ? "£0" : gbp(basic.perMonthToday)}</dd>
            </div>
          </dl>
        </div>
        <div className="flex min-w-0 flex-[1_1_340px] justify-center">
          <PreviewToggle name={club.name} wants={wants} />
        </div>
      </section>

      <section aria-labelledby="perks" className="flex flex-col gap-5">
        <h2 id="perks" className="text-2xl">What going live gets {club.name}</h2>
        <div className="grid grid-cols-[repeat(auto-fit,minmax(220px,1fr))] gap-4">
          {PERKS.map((p) => (
            <div key={p.tag} className="flex flex-col gap-2 rounded-2xl border border-ash p-5">
              <span className="font-mono text-xs text-hunt">{p.tag}</span>
              <span className="text-[17px] font-semibold">{p.title}</span>
              <span className="text-sm leading-relaxed text-mist">{p.body}</span>
            </div>
          ))}
        </div>
      </section>

      {invite.flagship ? (
        <section className={`${card} flex flex-wrap items-center justify-between gap-6 border-hunt`}>
          <div className="flex min-w-0 flex-[1_1_420px] flex-col gap-1.5">
            <span className="font-mono text-xs text-hunt">FOUNDING FLAGSHIP CLUB</span>
            <span className="text-[22px] font-bold">Gold is free for your first year.</span>
            <span className="text-sm text-mist">
              An invite-only offer for a handful of launch clubs. Then {gbp(gold.full)} a year, cancel any time.
            </span>
          </div>
          <Link href={next} className={btn}>Claim my free year</Link>
        </section>
      ) : invite.founding_open && (
        <section className={`${card} flex flex-wrap items-center justify-between gap-6 border-hunt`}>
          <div className="flex min-w-0 flex-[1_1_420px] flex-col gap-1.5">
            <span className="font-mono text-xs text-hunt">FOUNDING CLUB OFFER</span>
            <span className="text-[22px] font-bold">Half price for your first year, or your first 3 months free.</span>
            <span className="text-sm text-balance text-mist">
              Pay up front and year one is {gbp(basic.today)} for Basic or {gbp(gold.today)} for Gold. Or pay monthly:
              nothing for 3 months, then {gbp(basicMonth.renews)} or {gbp(goldMonth.renews)} a month. Both are 12-month
              contracts.
            </span>
          </div>
          <Link href={next} className={btn}>Claim and lock it in</Link>
        </section>
      )}

      <p className="text-sm text-mist">
        Not ready to pay? You can still{" "}
        <Link href={next} className="text-paper underline">claim the page for free</Link>. It stays grey and
        can&apos;t be collected until you pick a plan.
      </p>
    </main>
  );
}

export default function JoinPage(props: PageProps<"/join/[token]">) {
  return (
    <>
      <JoinHeader right={<Link href="/sign-in?next=/manage" className="text-sm text-mist hover:text-paper">Already set up? Sign in</Link>} />
      <Suspense fallback={<p className="px-6 py-16 text-mist">Loading your club…</p>}>
        <Landing params={props.params} />
      </Suspense>
    </>
  );
}
