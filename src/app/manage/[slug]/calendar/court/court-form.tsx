"use client";

import Link from "next/link";
import { useEffect, useState, useTransition } from "react";
import { courtReach, postCourt } from "../actions";

const name = "flex flex-col gap-1.5 text-sm font-semibold";
const part = (time: string) => (time < "12:00" ? "morning" : time < "17:00" ? "afternoon" : "evening");

/** A court that's come free, and how many players will hear about it before you press the button. */
export function CourtForm({ slug, today, tomorrow, start, price, link }: { slug: string; today: string; tomorrow: string; start: { day: string; time: string }; price: string; link: string }) {
  const [c, setC] = useState({ ...start, minutes: 60, price, link });
  const [reach, setReach] = useState<number | null>(null);
  const [wrong, setWrong] = useState<string | null>(null);
  const [busy, go] = useTransition();
  useEffect(() => {
    let old = false;
    const t = setTimeout(async () => {
      const n = await courtReach(slug, c.day, c.time).catch(() => null);
      if (!old) setReach(n);
    }, 350);
    return () => {
      old = true;
      clearTimeout(t);
    };
  }, [slug, c.day, c.time]);
  const when = c.day === today ? `this ${part(c.time)}` : `tomorrow ${part(c.time)}`;

  return (
    <div className="grid items-start gap-7 lg:grid-cols-[minmax(0,1fr)_300px]">
      <form
        className="club-panel p-5 sm:p-7"
        onSubmit={(e) => {
          e.preventDefault();
          go(async () => {
            const r = await postCourt(slug, c);
            if (r?.error) setWrong(r.error);
          });
        }}
      >
        <fieldset>
          <legend className="mb-3 text-[17px] font-semibold">When is it free?</legend>
          <div className="flex gap-2.5">
            {(
              [
                [today, "Today"],
                [tomorrow, "Tomorrow"],
              ] as const
            ).map(([d, l]) => (
              <label key={d} className="club-chip">
                <input type="radio" name="day" value={d} checked={c.day === d} onChange={() => setC({ ...c, day: d })} />
                {l}
              </label>
            ))}
          </div>
          <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3">
            <label className={name}>
              Starts
              <input type="time" className="club-field font-normal" value={c.time} step={300} required onChange={(e) => setC({ ...c, time: e.target.value })} />
            </label>
            <label className={name}>
              How long
              <select className="club-field font-normal" value={c.minutes} onChange={(e) => setC({ ...c, minutes: Number(e.target.value) })}>
                {[30, 60, 90, 120, 150, 180].map((m) => (
                  <option key={m} value={m}>{`${m} minutes`}</option>
                ))}
              </select>
            </label>
            <label className={name}>
              Court price
              <input className="club-field font-normal" value={c.price} onChange={(e) => setC({ ...c, price: e.target.value })} inputMode="decimal" placeholder="£28" maxLength={9} />
            </label>
          </div>
        </fieldset>
        <div className="mt-7 border-t border-paper/10 pt-6">
          <h2 className="mb-3 text-[17px]">Where do players book?</h2>
          <label className={name}>
            Booking link
            <input type="url" className="club-field font-normal" value={c.link} onChange={(e) => setC({ ...c, link: e.target.value })} required maxLength={500} placeholder="https://playtomic.com/your-club" />
          </label>
          {link ? <p className="mt-2 text-sm text-mist">We fill this in from your club page.</p> : null}
        </div>
        {wrong ? (
          <p role="alert" className="mt-5 text-red-400">
            {wrong}
          </p>
        ) : null}
        <div className="mt-7 flex gap-2.5">
          <button className="club-pill club-pill-hot" disabled={busy}>
            {busy ? "Sending…" : "Tell players"}
          </button>
          <Link href={`/manage/${slug}/calendar`} className="club-pill">
            Cancel
          </Link>
        </div>
      </form>
      <aside className="club-panel p-7" aria-live="polite">
        {reach == null ? (
          <p className="text-mist">Pick a time that hasn&apos;t started, and we&apos;ll count who&apos;ll hear about it.</p>
        ) : (
          <>
            <p className="text-[54px] leading-none font-semibold tracking-tight tabular-nums">{reach.toLocaleString("en-GB")}</p>
            <p className="mt-3 text-[17px] font-semibold">{reach === 1 ? "player will be told" : "players will be told"}</p>
            <p className="mt-2 text-[15px] leading-relaxed text-balance text-mist">
              {reach ? `They’re within their chosen distance and free ${when}. Take it down as soon as the court goes.` : "Nobody nearby has asked for alerts at that time yet. It still shows on your page and in Last-minute courts."}
            </p>
          </>
        )}
      </aside>
    </div>
  );
}
