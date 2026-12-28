"use client";

import { useState, useTransition } from "react";
import { inWords } from "@/lib/club-events";
import { callOff, deleteDraft, messageAll, removePerson, useToken as spendToken } from "../actions";
import { Dialog, TokenDialog } from "../dialogs";

type Bit = { slug: string; id: string };

export function CallOff({ slug, id, title, told }: Bit & { title: string; told: number }) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [wrong, setWrong] = useState<string | null>(null);
  const [busy, go] = useTransition();
  const named = /^(the|our|your)\b/i.test(title) ? title : `the ${title}`;
  return (
    <>
      <button type="button" className="club-pill" onClick={() => setOpen(true)}>
        Call it off
      </button>
      <Dialog open={open} onClose={() => setOpen(false)} label={`Call off ${named}?`} narrow>
        <h2>{`Call off ${named}?`}</h2>
        <p className="mt-2 max-w-[38ch] text-balance text-mist">
          {told ? `We’ll tell ${told === 1 ? "the one person going" : `all ${told} people`} straight away and take it off your page. You can’t undo this.` : "We’ll take it off your page. You can’t undo this."}
        </p>
        <label className="mt-5 flex flex-col gap-2 text-sm font-semibold">
          What should we tell them?
          <textarea className="club-field font-normal" rows={3} maxLength={200} value={text} onChange={(e) => setText(e.target.value)} placeholder="Sorry, the forecast is too icy to play. We’ll set a new date soon." />
        </label>
        {wrong ? <p role="alert" className="mt-3 text-sm text-red-400">{wrong}</p> : null}
        <div className="mt-5 flex flex-wrap gap-3">
          <button
            type="button"
            className="club-pill club-pill-hot"
            disabled={busy}
            onClick={() =>
              go(async () => {
                const r = await callOff(slug, id, text);
                if (r.error) setWrong(r.error);
                else setOpen(false);
              })
            }
          >
            {told ? "Call it off and tell them" : "Call it off"}
          </button>
          <button type="button" className="club-pill" onClick={() => setOpen(false)}>
            Keep it on
          </button>
        </div>
      </Dialog>
    </>
  );
}

export function DropDraft({ slug, id }: Bit) {
  const [busy, go] = useTransition();
  const [wrong, setWrong] = useState(false);
  return (
    <button
      type="button"
      className="club-pill"
      disabled={busy}
      onClick={() =>
        go(async () => {
          const r = await deleteDraft(slug, id);
          setWrong(!!r?.error);
        })
      }
    >
      {wrong ? "Try again" : "Throw it away"}
    </button>
  );
}

type Person = { id: number; name: string; state: "going" | "offered" | "waiting"; joined: string };
const SHOWN = 8;

/** First names only. The whole list prints, whatever's showing. */
export function PeopleList({ slug, id, people, canRemove, over }: Bit & { people: Person[]; canRemove: boolean; over: boolean }) {
  const [all, setAll] = useState(false);
  const [asking, setAsking] = useState<number | null>(null);
  const [wrong, setWrong] = useState<string | null>(null);
  const [busy, go] = useTransition();
  const remove = (p: Person) =>
    go(async () => {
      const r = await removePerson(slug, id, p.id);
      setWrong(r.error ?? null);
      setAsking(null);
    });
  return (
    <section className="club-panel p-5 sm:p-7" aria-labelledby="coming">
      <div className="flex min-h-12 items-center justify-between gap-4">
        <h2 id="coming" className="text-[22px]">
          {over ? "Who came along" : "Who’s coming"}
        </h2>
        {people.length ? (
          <button type="button" className="club-pill club-pill-small print:hidden" onClick={() => window.print()}>
            Print the list
          </button>
        ) : null}
      </div>
      {people.length ? (
        <ul className="mt-2">
          {people.map((p, i) => (
            <li key={p.id} className={`min-h-[68px] items-center gap-4 border-b border-paper/10 py-2.5 print:min-h-0 print:border-black/20 ${all || i < SHOWN ? "flex" : "hidden print:flex"}`}>
              <span className="hidden h-4 w-4 border border-black print:inline-block" />
              <span className="w-40 truncate text-[17px] font-semibold">{p.name}</span>
              <span className="flex-1 text-[15px] text-mist print:text-black">{p.state === "waiting" ? "On the waiting list" : p.state === "offered" ? "Offered a place" : `Joined ${p.joined}`}</span>
              {canRemove ? (
                asking === p.id ? (
                  <span className="flex gap-2 print:hidden">
                    <button type="button" className="club-pill club-pill-small club-pill-hot" disabled={busy} onClick={() => remove(p)} aria-label={`Yes, remove ${p.name}`}>
                      Yes, remove
                    </button>
                    <button type="button" className="club-pill club-pill-small" onClick={() => setAsking(null)}>
                      Keep
                    </button>
                  </span>
                ) : (
                  <button type="button" className="club-pill club-pill-small print:hidden" onClick={() => setAsking(p.id)} aria-label={`Remove ${p.name}`}>
                    Remove
                  </button>
                )
              ) : null}
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-3 text-mist">{over ? "Nobody took a place." : "Nobody yet. We’ve told players who follow you, and anyone nearby who asked for events like this."}</p>
      )}
      {wrong ? <p role="alert" className="mt-3 text-red-400">{wrong}</p> : null}
      {!all && people.length > SHOWN ? (
        <button type="button" className="mt-4 min-h-11 text-[15px] font-semibold hover:underline print:hidden" onClick={() => setAll(true)}>
          {`Show all ${people.length} names`}
        </button>
      ) : null}
    </section>
  );
}

export function MessageBox({ slug, id, going }: Bit & { going: number }) {
  const [text, setText] = useState("");
  const [said, setSaid] = useState<{ error?: string; done?: string }>({});
  const [busy, go] = useTransition();
  return (
    <form
      className="club-panel p-7"
      onSubmit={(e) => {
        e.preventDefault();
        go(async () => {
          const r = await messageAll(slug, id, text);
          setSaid(r);
          if (r.done) setText("");
        });
      }}
    >
      <label className="flex flex-col gap-3">
        <span className="text-[21px] font-bold">Message everyone</span>
        <textarea className="club-field" rows={3} maxLength={200} required minLength={3} value={text} onChange={(e) => setText(e.target.value)} placeholder="We’re starting half an hour later, at 10:30am." />
      </label>
      <button className="club-pill mt-3.5 w-full" disabled={busy}>
        {busy ? "Sending…" : going === 1 ? "Send it" : `Send to all ${going <= 2 ? inWords(going) : going}`}
      </button>
      {said.error ? <p role="alert" className="mt-3 text-sm text-red-400">{said.error}</p> : null}
      {said.done ? <p role="status" className="mt-3 text-sm text-mist">{said.done}</p> : null}
    </form>
  );
}

export function TokenCard({ slug, id, title, day, night, runs, left }: Bit & { title: string; day: string; night: string; runs: string; left: number }) {
  const [open, setOpen] = useState(false);
  const [wrong, setWrong] = useState<string | null>(null);
  const [busy, go] = useTransition();
  return (
    <section className="club-panel p-6">
      <h2 className="text-[17px]">Make it Double XP</h2>
      <p className="mt-1 text-sm text-balance text-mist">{`Use ${left === 1 ? "your last token" : `one of your ${inWords(left)} tokens`} for this night only.`}</p>
      <button type="button" className="club-pill club-pill-small mt-4 w-full" onClick={() => setOpen(true)}>
        Use a token
      </button>
      <TokenDialog
        open={open}
        title={title}
        day={day}
        night={night}
        runs={runs}
        left={left}
        busy={busy}
        wrong={wrong}
        onClose={() => setOpen(false)}
        onUse={() =>
          go(async () => {
            const r = await spendToken(slug, id);
            if (r.error) setWrong(r.error);
            else setOpen(false);
          })
        }
      />
    </section>
  );
}
