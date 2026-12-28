"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { clock, longDay } from "@/lib/game-link";
import { dayMonth, dayName, EVENT_KINDS, inWords, LEVELS, ukIso, type EventForm } from "@/lib/club-events";
import { saveEvent } from "./actions";
import { LimitDialog, TokenDialog } from "./dialogs";

type Props = {
  slug: string;
  club: { name: string; town: string | null; photo: string | null };
  gold: boolean;
  /** How many events Basic can have live. */
  limit: number;
  tokens: number;
  start: EventForm;
  /** Changing one that's already there. */
  event?: { id: string; draft: boolean; doubleXp: boolean };
};

const legend = "mb-3 text-[17px] font-semibold";
const name = "flex flex-col gap-1.5 text-sm font-semibold";

function Chips<T extends string>({ group, label, items, value, onChange }: { group: string; label: string; items: readonly (readonly [T, string])[]; value: T; onChange: (v: T) => void }) {
  return (
    <div role="radiogroup" aria-label={label} className="flex flex-wrap gap-2">
      {items.map(([v, l]) => (
        <label key={v} className="club-chip">
          <input type="radio" name={group} value={v} checked={value === v} onChange={() => onChange(v)} />
          {l}
        </label>
      ))}
    </div>
  );
}

/** The new event form, with what players will see beside it. */
export function EventEditor({ slug, club, gold, limit, tokens, start, event }: Props) {
  const [f, setF] = useState(start);
  const [token, setToken] = useState(false);
  const [ask, setAsk] = useState<"token" | "limit" | null>(null);
  const [wrong, setWrong] = useState<string | null>(null);
  const [busy, go] = useTransition();
  const set = <K extends keyof EventForm>(k: K, v: EventForm[K]) => setF((x) => ({ ...x, [k]: v }));
  const at = ukIso(f.day, f.from);
  const end = ukIso(f.day, f.to);
  const day = at ? dayName(f.day) : null;
  const live = !!event && !event.draft;
  const send = (put: boolean) =>
    go(async () => {
      setWrong(null);
      const r = await saveEvent(slug, f, put, event?.id ?? null, token);
      if (r?.limit) setAsk("limit");
      else if (r?.error) setWrong(r.error);
    });

  return (
    <div className="grid items-start gap-7 lg:grid-cols-[minmax(0,1fr)_300px]">
      <form
        className="club-panel p-5 sm:p-7"
        onSubmit={(e) => {
          e.preventDefault();
          send(true);
        }}
      >
        <fieldset>
          <legend className={legend}>What is it?</legend>
          <Chips group="kind" label="What is it?" items={EVENT_KINDS} value={f.kind} onChange={(v) => set("kind", v)} />
          <label className={`${name} mt-5`}>
            Name
            <input className="club-field font-normal" value={f.title} onChange={(e) => set("title", e.target.value)} required minLength={3} maxLength={40} placeholder="Friday Americano" />
          </label>
          <label className={`${name} mt-4`}>
            Tell players about it
            <textarea className="club-field font-normal" value={f.details} onChange={(e) => set("details", e.target.value)} rows={2} maxLength={400} placeholder="Swap partners every round and play everyone." />
          </label>
        </fieldset>

        <fieldset className="mt-6 border-t border-paper/10 pt-6">
          <legend className={`${legend} float-left w-full`}>When?</legend>
          <div className="clear-both grid grid-cols-2 gap-3 sm:grid-cols-[2fr_1fr_1fr]">
            <label className={`${name} max-sm:col-span-2`}>
              Date
              <input type="date" className="club-field font-normal" value={f.day} onChange={(e) => set("day", e.target.value)} required />
            </label>
            <label className={name}>
              Starts
              <input type="time" className="club-field font-normal" value={f.from} onChange={(e) => set("from", e.target.value)} step={300} required />
            </label>
            <label className={name}>
              Ends
              <input type="time" className="club-field font-normal" value={f.to} onChange={(e) => set("to", e.target.value)} step={300} required />
            </label>
          </div>
          <label className="mt-4 flex items-center gap-3.5">
            <input type="checkbox" role="switch" className="club-switch" checked={f.weekly} disabled={!gold} onChange={(e) => set("weekly", e.target.checked)} />
            <span>
              <span className="block text-[15px] font-semibold">{day ? `Repeat every ${day}` : "Repeat every week"}</span>
              <span className="block text-sm text-mist">{gold ? (live && f.weekly ? "Changes apply to later weeks too" : "Gold plan") : "Part of the Gold plan"}</span>
            </span>
          </label>
        </fieldset>

        <fieldset className="mt-6 border-t border-paper/10 pt-6">
          <legend className={`${legend} float-left w-full`}>Who&apos;s it for?</legend>
          <div className="clear-both flex flex-col gap-2">
            <Chips group="level" label="Level" items={LEVELS} value={f.level as (typeof LEVELS)[number][0]} onChange={(v) => set("level", v)} />
            <Chips
              group="age"
              label="Age"
              items={[
                ["18", "18 and over"],
                ["any", "All ages"],
              ]}
              value={f.adults ? "18" : "any"}
              onChange={(v) => set("adults", v === "18")}
            />
          </div>
        </fieldset>

        <fieldset className="mt-6 border-t border-paper/10 pt-6">
          <legend className={`${legend} float-left w-full`}>How do players book?</legend>
          <div className="clear-both grid gap-3 sm:grid-cols-2" role="radiogroup" aria-label="How do players book?">
            {(
              [
                ["link", "On your booking page", "Best for paid events"],
                ["list", "On a PadelHunt list", "Best for free events, with a waiting list"],
              ] as const
            ).map(([v, title, sub]) => (
              <label key={v} className="relative cursor-pointer rounded-2xl border-2 border-transparent bg-panel-2 px-4 py-3.5 has-[:checked]:border-paper has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-paper">
                <input type="radio" name="booking" value={v} checked={f.booking === v} onChange={() => set("booking", v)} className="absolute inset-0 cursor-pointer opacity-0" />
                <span className="block text-[15px] font-semibold">{title}</span>
                <span className="block text-sm text-mist">{sub}</span>
              </label>
            ))}
          </div>
          {f.booking === "link" ? (
            <div className="mt-4 grid gap-3 sm:grid-cols-[3fr_1fr]">
              <label className={name}>
                Booking link
                <input type="url" className="club-field font-normal" value={f.link} onChange={(e) => set("link", e.target.value)} placeholder="https://playtomic.com/your-event" maxLength={500} required />
              </label>
              <label className={name}>
                Price each
                <input className="club-field font-normal" value={f.price} onChange={(e) => set("price", e.target.value)} inputMode="decimal" placeholder="£12" maxLength={9} />
              </label>
            </div>
          ) : (
            <label className={`${name} mt-4 max-w-44`}>
              How many places?
              <input type="number" className="club-field font-normal" value={f.places} onChange={(e) => set("places", e.target.value)} min={2} max={500} placeholder="16" required />
            </label>
          )}
        </fieldset>

        {wrong ? (
          <p role="alert" className="mt-5 text-red-400">
            {wrong}
          </p>
        ) : null}
        <div className="mt-6 flex flex-wrap gap-2.5">
          <button className="club-pill club-pill-hot" disabled={busy}>
            {busy ? "Saving…" : live ? "Save changes" : "Put it live"}
          </button>
          {live ? (
            <Link href={`/manage/${slug}/calendar/${event!.id}`} className="club-pill">
              Cancel
            </Link>
          ) : (
            <button type="button" className="club-pill" disabled={busy} onClick={() => send(false)}>
              Save for later
            </button>
          )}
        </div>
      </form>

      <aside className="flex flex-col gap-3">
        <p className="text-sm font-semibold text-paper/80">What players see</p>
        <div className="relative flex h-[188px] flex-col justify-end overflow-hidden rounded-[26px] bg-[#1b1310] p-4.5">
          {/* eslint-disable-next-line @next/next/no-img-element -- a club's own upload, already sized for the app */}
          <img src={club.photo ?? "/court.jpg"} alt="" className="absolute inset-0 h-full w-full object-cover" />
          <span className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/40 to-transparent" />
          <p className="relative text-sm font-semibold">{at ? `${longDay(at)} at ${clock(at)}` : "Pick a date"}</p>
          <p className="relative text-[22px] leading-tight font-semibold tracking-tight text-balance break-words">{f.title.trim() || "Your event"}</p>
          <p className="relative text-sm">{[club.name, club.town].filter(Boolean).join(", ")}</p>
        </div>
        {!live && gold && (token || tokens > 0) ? (
          <section className="club-panel p-6">
            <h2 className="text-[17px]">{token ? "This one’s Double XP" : "Make it Double XP"}</h2>
            <p className="mt-1 text-sm text-balance text-mist">{token ? "We’ll use the token when you put it live." : `Use ${tokens === 1 ? "your last token" : `one of your ${inWords(tokens)} tokens`} for this night only.`}</p>
            <button type="button" className="club-pill club-pill-small mt-4 w-full" onClick={() => (token ? setToken(false) : setAsk("token"))} disabled={!at || !end}>
              {token ? "Keep the token" : "Use a token"}
            </button>
          </section>
        ) : null}
      </aside>
      <LimitDialog slug={slug} limit={limit} open={ask === "limit"} onClose={() => setAsk(null)} />
      {at && end && day ? (
        <TokenDialog
          open={ask === "token"}
          title={f.title.trim() || "your event"}
          day={day}
          night={dayMonth(at)}
          runs={`${clock(at)} to ${clock(end)}`}
          left={tokens}
          onClose={() => setAsk(null)}
          onUse={() => {
            setToken(true);
            setAsk(null);
          }}
        />
      ) : null}
    </div>
  );
}
