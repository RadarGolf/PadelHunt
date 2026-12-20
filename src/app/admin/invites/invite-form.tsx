"use client";

import { useActionState, useState } from "react";
import { createInvite, type InviteState } from "./actions";

const input = "rounded-md border border-cream/20 bg-cream/5 px-3 py-2";

function Copy({ text, label }: { text: string; label: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      onClick={async () => {
        await navigator.clipboard.writeText(text);
        setDone(true);
        setTimeout(() => setDone(false), 1500);
      }}
      className="rounded-md border border-cream/30 px-3 py-1.5 text-sm hover:bg-cream/10"
    >
      {done ? "Copied" : label}
    </button>
  );
}

export function InviteForm({ club, isAdmin }: { club?: string; isAdmin?: boolean }) {
  const [state, run, pending] = useActionState<InviteState, FormData>(createInvite, {});
  return (
    <div className="flex flex-col gap-5">
      <form action={run} className="grid gap-3 sm:grid-cols-3">
        <label className="flex flex-col gap-1 text-sm sm:col-span-3">
          Club page address or slug
          <input name="club" required defaultValue={club} placeholder="padelhunt.co.uk/clubs/northgate-padel" className={input} />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          Their name (optional)
          <input name="name" autoComplete="off" className={input} />
        </label>
        <label className="flex flex-col gap-1 text-sm sm:col-span-2">
          Email to send it to
          <input name="email" type="email" required autoComplete="off" className={input} />
          <span className="text-xs text-cream/50">
            Use the club&apos;s published email or someone you&apos;ve spoken to. If they sign up with this address
            they join straight away; any other address goes to Claims for a check.
          </span>
        </label>
        {isAdmin && (
          <label className="flex items-start gap-2 text-sm sm:col-span-3">
            <input type="checkbox" name="flagship" className="mt-1" />
            <span>
              Founding Flagship offer: Gold free for the first year
              <span className="block text-xs text-cream/50">
                Admins only. Only this club sees it, on its own link. Players and other clubs just see a Gold club.
              </span>
            </span>
          </label>
        )}
        <div className="flex items-center gap-3 sm:col-span-3">
          <button disabled={pending} className="rounded-md bg-brand-400 btn-chunky px-4 py-2 text-sm font-semibold text-ink-950 disabled:opacity-60">
            {pending ? "Making link…" : "Make invite link"}
          </button>
          {state.error && !pending && (
            <p role="alert" className="text-sm text-red-400">{state.error}</p>
          )}
        </div>
      </form>
      {state.url && !pending && (
        <section aria-label="Invite ready" className="flex flex-col gap-3 rounded-lg border border-brand-400/40 bg-brand-400/5 p-4">
          <p className="font-semibold">
            {state.flagship ? "Flagship link" : "Link"} for {state.clubName} is ready. It works for 30 days.
          </p>
          <code className="break-all rounded bg-ink-990 p-2 text-sm">{state.url}</code>
          <div className="flex flex-wrap gap-2">
            <Copy text={state.url} label="Copy link" />
            <Copy text={state.whatsapp!} label="Copy WhatsApp / DM message" />
            <Copy text={`${state.subject}\n\n${state.emailBody}`} label="Copy email" />
            <a
              href={`mailto:${state.email}?subject=${encodeURIComponent(state.subject!)}&body=${encodeURIComponent(state.emailBody!)}`}
              className="rounded-md bg-brand-400 btn-chunky px-3 py-1.5 text-sm font-semibold text-ink-950"
            >
              Open in my email app
            </a>
          </div>
          <details className="text-sm text-cream/70">
            <summary className="cursor-pointer">See the email</summary>
            <p className="mt-2 font-semibold">{state.subject}</p>
            <p className="mt-1 whitespace-pre-line">{state.emailBody}</p>
          </details>
        </section>
      )}
    </div>
  );
}
