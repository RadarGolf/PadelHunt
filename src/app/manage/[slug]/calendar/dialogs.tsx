"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";

/** A panel over the page. Escape and the quiet button both close it. */
export function Dialog({ open, onClose, label, narrow, children }: { open: boolean; onClose: () => void; label: string; narrow?: boolean; children: React.ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (open && !d?.open) d?.showModal();
    if (!open && d?.open) d.close();
  }, [open]);
  return (
    <dialog ref={ref} className="club-dialog" style={narrow ? { width: "min(560px, calc(100vw - 32px))" } : undefined} aria-label={label} onClose={onClose}>
      {open ? children : null}
    </dialog>
  );
}

const Yes = ({ children }: { children: string }) => (
  <li className="flex items-center gap-3">
    <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="#E85002" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M4 12.5l5.5 5.5L20 7" />
    </svg>
    {children}
  </li>
);

/** Basic holds two events at a time. */
export function LimitDialog({ slug, limit, open, onClose }: { slug: string; limit: number; open: boolean; onClose: () => void }) {
  return (
    <Dialog open={open} onClose={onClose} label="You’ve reached your plan’s limit">
      <h2>{limit === 2 ? "You have two events live" : `You have ${limit} events live`}</h2>
      <p className="mt-2 max-w-[42ch] text-balance text-mist">That&apos;s the most on Basic. Wait for one to finish, or move to Gold for as many as you like.</p>
      <div className="mt-6 grid gap-3.5 sm:grid-cols-2">
        <section className="rounded-3xl border border-paper/10 p-6">
          <h3 className="text-lg font-semibold">Basic, your plan</h3>
          <p className="text-[15px] text-mist">£25 a month</p>
          <ul className="mt-3 flex flex-col gap-2">
            <Yes>Two events at a time</Yes>
            <Yes>Last-minute courts</Yes>
            <Yes>Booking taps and scans</Yes>
          </ul>
        </section>
        <section className="rounded-3xl border-2 border-hunt p-6">
          <h3 className="text-lg font-semibold">Gold</h3>
          <p className="text-[15px] text-mist">£50 a month</p>
          <ul className="mt-3 flex flex-col gap-2">
            <Yes>Unlimited events</Yes>
            <Yes>Weekly repeats</Yes>
            <Yes>Double XP nights</Yes>
            <Yes>Who comes back</Yes>
          </ul>
        </section>
      </div>
      <div className="mt-6 flex flex-wrap gap-3">
        <Link href={`/manage/${slug}#plan`} className="club-pill club-pill-hot">
          See Gold
        </Link>
        <button type="button" className="club-pill" onClick={onClose}>
          Stay on Basic
        </button>
      </div>
    </Dialog>
  );
}

/** Asks before a token is spent. */
export function TokenDialog({ open, title, day, night, runs, left, busy, wrong, onUse, onClose }: { open: boolean; title: string; /** "Friday" */ day: string; /** "22 January" */ night: string; runs: string; left: number; busy?: boolean; wrong?: string | null; onUse: () => void; onClose: () => void }) {
  const rows: [string, string][] = [
    ["Tokens you have", String(left)],
    ["Left after this", String(left - 1)],
    ["When it runs", runs],
  ];
  return (
    <Dialog open={open} onClose={onClose} label={`Make ${day} Double XP?`} narrow>
      <h2>{`Make ${day} Double XP?`}</h2>
      <p className="mt-2 text-balance text-mist">{`Everyone who scans in at ${title} on ${night.replace(" ", "\u00a0")} gets twice the XP. Other ${day}s stay the same.`}</p>
      <dl className="mt-5 rounded-3xl border border-paper/10 px-5">
        {rows.map(([k, v], i) => (
          <div key={k} className={`flex min-h-13 items-center justify-between gap-4 ${i ? "border-t border-paper/10" : ""}`}>
            <dt className="text-paper/80">{k}</dt>
            <dd className="font-semibold tabular-nums">{v}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-4 text-sm text-mist">You get the token back if you call the event off.</p>
      {wrong ? <p role="alert" className="mt-3 text-sm text-red-400">{wrong}</p> : null}
      <div className="mt-5 flex flex-wrap gap-3">
        <button type="button" className="club-pill club-pill-hot" disabled={busy} onClick={onUse}>
          Use one token
        </button>
        <button type="button" className="club-pill" onClick={onClose}>
          Not now
        </button>
      </div>
    </Dialog>
  );
}
