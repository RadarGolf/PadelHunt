"use client";

import { useActionState } from "react";
import type { FormState } from "@/lib/forms";
import { submitClaim } from "./actions";

const input = "rounded-md border border-cream/20 bg-cream/5 px-3 py-2";

export function ClaimForm({ clubId }: { clubId: number }) {
  const [state, action, pending] = useActionState<FormState, FormData>(submitClaim, {});
  if (state.ok) return <p role="status" className="rounded-md bg-brand-400/10 p-4 text-brand-200">{state.message}</p>;
  return (
    <form action={action} className="flex flex-col gap-3">
      <input type="hidden" name="clubId" value={clubId} />
      <label className="flex flex-col gap-1 text-sm">Your name<input name="contactName" required className={input} autoComplete="name" /></label>
      <label className="flex flex-col gap-1 text-sm">Your role at the club<input name="role" required placeholder="Owner, manager, head coach…" className={input} /></label>
      <label className="flex flex-col gap-1 text-sm">
        Work email
        <input name="email" type="email" required className={input} autoComplete="email" />
        <span className="text-xs text-cream/50">An address at the club&apos;s own website domain gets approved fastest.</span>
      </label>
      <label className="flex flex-col gap-1 text-sm">Phone (optional)<input name="phone" type="tel" className={input} autoComplete="tel" /></label>
      <label className="flex flex-col gap-1 text-sm">Anything we should know? (optional)<textarea name="message" rows={3} className={input} /></label>
      <button disabled={pending} className="self-start rounded-md bg-brand-400 btn-chunky px-4 py-2 font-semibold text-ink-950 disabled:opacity-60">
        {pending ? "Sending…" : "Send claim"}
      </button>
      {state.error && <p role="alert" className="text-red-400">{state.error}</p>}
    </form>
  );
}
