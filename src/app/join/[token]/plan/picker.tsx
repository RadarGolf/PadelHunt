"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import type { Billing, PlanTier } from "@/lib/club-join";
import { btn, card, ghost } from "../../ui";
import { choosePlan, type PlanState } from "./actions";

export type PriceLine = { big: string; unit: string; small: string };
export type Prices = Record<PlanTier, Record<Billing, PriceLine>>;

const FEATURES: Record<PlanTier | "free", string[]> = {
  basic: [
    "Collectable: players scan your QR stand",
    "Book here button to your booking page",
    "6 photos, hours, links and facilities",
    "Headline stats: scans and new collectors",
    "Climb city and town searches: the more you're scanned in the last 90 days, the higher you rank",
  ],
  gold: [
    "Everything in Basic",
    "Unlocks in-app player ratings and reviews",
    "15 photos and a video",
    "Featured placement on the map and nearby lists",
    "Club Crown leaderboard: players compete to be your top visitor",
    "3 one-week Double XP boosts a year",
    "Full analytics, including repeat visitors",
  ],
  free: ["Your page is claimed so no one else can", "See how many players want you", "Grey pin: not collectable, no photos or booking button"],
};

function Tick({ dim }: { dim?: boolean }) {
  return (
    <svg aria-hidden width="16" height="16" viewBox="0 0 16 16" className="mt-0.5 flex-none">
      <path d="M3 8l3 3 7-7" stroke={dim ? "#646464" : "#E85002"} strokeWidth="2" fill="none" />
    </svg>
  );
}

function List({ items, dim }: { items: string[]; dim?: boolean }) {
  return (
    <ul className="flex flex-col gap-2.5 text-[15px] leading-snug">
      {items.map((f) => (
        <li key={f} className="flex gap-2.5">
          <Tick dim={dim} />
          <span>{f}</span>
        </li>
      ))}
    </ul>
  );
}

type CardProps = {
  tier: PlanTier;
  name: string;
  blurb: string;
  primary?: boolean;
  token: string;
  billing: Billing;
  price: PriceLine;
  foundingOpen: boolean;
  pending: boolean;
  run: (formData: FormData) => void;
};

function PlanCard({ tier, name, blurb, primary, token, billing, price: p, foundingOpen, pending, run }: CardProps) {
  return (
    <form action={run} className={`${card} relative flex flex-col gap-5 ${primary ? "border-2 border-hunt" : ""}`}>
      {primary && (
        <span className="absolute -top-3.5 left-6 rounded-full bg-hunt px-2.5 py-1 font-mono text-xs text-night">BEST FOR BUSY CLUBS</span>
      )}
      <input type="hidden" name="token" value={token} />
      <input type="hidden" name="tier" value={tier} />
      <input type="hidden" name="billing" value={billing} />
      <div className="flex flex-col gap-1.5">
        <h2 className="text-[22px]">{name}</h2>
        <span className="text-sm text-mist">{blurb}</span>
      </div>
      <div className="flex flex-col gap-1">
        <div className="flex items-baseline gap-2">
          <span className="font-mono text-[40px] leading-none">{p.big}</span>
          <span className="text-sm text-mist">{p.unit}</span>
        </div>
        <span className="text-[13px] text-mist">{p.small}</span>
      </div>
      <List items={FEATURES[tier]} />
      {foundingOpen && (
        <label key={billing} className="mt-auto flex items-start gap-3 text-sm leading-snug">
          <input type="checkbox" name="contract" value="1" required className="mt-0.5 size-5 flex-none accent-hunt" />
          <span>
            I agree to a 12-month contract that renews every year, and to the{" "}
            <Link href="/terms/clubs" target="_blank" className="underline">
              club plan terms
            </Link>
            .
          </span>
        </label>
      )}
      <button disabled={pending} className={`${primary ? btn : ghost} ${foundingOpen ? "" : "mt-auto"}`}>
        {pending ? "Opening payment…" : `Choose ${name}`}
      </button>
    </form>
  );
}

function Waiting({ slug }: { slug: string }) {
  return (
    <div role="status" className={`${card} flex flex-col gap-3 border-hunt`}>
      <h2 className="text-2xl">Plan saved. We&apos;ll be in touch to set it up.</h2>
      <p className="text-mist">
        Card details aren&apos;t switched on yet, so we&apos;ll contact you to set up your plan, then switch your
        club on. In the meantime you can fill in your club page.
      </p>
      <Link href={`/manage/${slug}`} className={`${btn} self-start`}>Go to my club page</Link>
    </div>
  );
}

/** Only shown on a Founding Flagship link: Gold, free for the first year. */
export function FlagshipPlan(props: { token: string; slug: string; renews: string; stripeOn: boolean }) {
  const [state, run, pending] = useActionState<PlanState, FormData>(choosePlan, {});
  if (state.waiting) return <Waiting slug={props.slug} />;
  return (
    <div className="flex flex-col gap-7">
      <div className="flex flex-col gap-2">
        <span className="font-mono text-xs text-hunt">FOUNDING FLAGSHIP CLUB</span>
        <h1 className="text-[38px]">Gold, free for your first year</h1>
        <p className="text-[17px] text-mist">
          You&apos;re one of a handful of clubs we&apos;ve invited to launch PadelHunt with us. This offer is only on
          your link.
        </p>
      </div>
      {state.error && !pending && <p role="alert" className="text-red-400">{state.error}</p>}
      <form action={run} className={`${card} flex max-w-[560px] flex-col gap-5 border-2 border-hunt`}>
        <input type="hidden" name="token" value={props.token} />
        <input type="hidden" name="flagship" value="1" />
        <div className="flex items-baseline gap-2">
          <span className="font-mono text-[40px] leading-none">£0</span>
          <span className="text-sm text-mist">for year one</span>
        </div>
        <span className="text-[13px] text-mist">
          Then {props.renews} a year for Gold. {props.stripeOn ? "We save your card now and take nothing until the year is up. " : ""}
          Cancel any time before then and you won&apos;t pay a penny.
        </span>
        <List items={FEATURES.gold} />
        <button disabled={pending} className={`${btn} mt-auto`}>
          {pending ? "Opening…" : "Start my free Gold year"}
        </button>
      </form>
      <p className="text-sm text-mist">
        {props.stripeOn ? "You'll add your card on Stripe's secure page, then come straight back to set up your page. " : ""}
        Questions first? Email <a href="mailto:hello@padelhunt.co.uk" className="text-paper underline">hello@padelhunt.co.uk</a>.
      </p>
    </div>
  );
}

export function PlanPicker(props: { token: string; slug: string; prices: Prices; foundingOpen: boolean; stripeOn: boolean }) {
  const [billing, setBilling] = useState<Billing>("year");
  const [state, run, pending] = useActionState<PlanState, FormData>(choosePlan, {});
  const tab = (on: boolean) =>
    `rounded-full px-4 py-2.5 text-sm font-semibold transition-colors ${on ? "bg-paper text-night" : "text-mist hover:text-paper"}`;

  if (state.waiting) return <Waiting slug={props.slug} />;

  return (
    <div className="flex flex-col gap-7">
      <div className="flex flex-wrap items-end justify-between gap-5">
        <div className="flex min-w-0 flex-[1_1_480px] flex-col gap-2">
          <h1 className="text-[38px]">Pick a plan</h1>
          <p className="text-[17px] text-mist">
            Both plans make you collectable and tell your waiting players you&apos;re live.
            {props.foundingOpen ? "" : " Cancel any time."}
          </p>
        </div>
        <div role="group" aria-label="Billing" className="flex rounded-full bg-soot p-1">
          <button type="button" aria-pressed={billing === "year"} onClick={() => setBilling("year")} className={tab(billing === "year")}>
            {props.foundingOpen ? "Pay up front · half price" : "Yearly"}
          </button>
          <button type="button" aria-pressed={billing === "month"} onClick={() => setBilling("month")} className={tab(billing === "month")}>
            {props.foundingOpen ? "Pay monthly · 3 months free" : "Monthly"}
          </button>
        </div>
      </div>
      {props.foundingOpen && (
        <p className="flex flex-wrap items-center gap-2.5 rounded-2xl border border-hunt px-4.5 py-3.5 text-[15px]">
          <span className="rounded-full bg-hunt px-2.5 py-1 font-mono text-xs text-night">FOUNDING CLUB</span>
          {billing === "year"
            ? "Your first year is half price. That's 6 months free."
            : `Your first 3 months are free. ${props.stripeOn ? "We take your card now and the" : "The"} first payment comes out in month 4.`}
        </p>
      )}
      {state.error && !pending && <p role="alert" className="text-red-400">{state.error}</p>}
      <div className="grid grid-cols-[repeat(auto-fit,minmax(290px,1fr))] items-stretch gap-5">
        <PlanCard tier="basic" name="Basic" blurb="Get on the map and get collected." price={props.prices.basic[billing]} token={props.token} billing={billing} foundingOpen={props.foundingOpen} pending={pending} run={run} />
        <PlanCard tier="gold" name="Gold" blurb="Stand out and bring players back." primary price={props.prices.gold[billing]} token={props.token} billing={billing} foundingOpen={props.foundingOpen} pending={pending} run={run} />
        <div className="flex flex-col gap-5 rounded-[20px] border border-dashed border-smoke p-6 sm:p-7">
          <div className="flex flex-col gap-1.5">
            <h2 className="text-[22px] text-mist">Stay free</h2>
            <span className="text-sm text-mist">Claim it now, decide later.</span>
          </div>
          <span className="font-mono text-[40px] leading-none text-mist">£0</span>
          <List items={FEATURES.free} dim />
          <Link href={`/manage/${props.slug}`} className="mt-auto py-3 text-center text-[15px] text-mist underline">
            Keep my club grey for now
          </Link>
        </div>
      </div>
      <p className="text-sm text-mist">
        {props.stripeOn ? "You'll pay on Stripe's secure page, then come straight back to set up your page. " : ""}
        Questions first? Email <a href="mailto:hello@padelhunt.co.uk" className="text-paper underline">hello@padelhunt.co.uk</a>.
      </p>
    </div>
  );
}
