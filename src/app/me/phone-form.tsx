"use client";

import { useActionState } from "react";
import { confirmPhoneCode, sendPhoneCode, type PhoneState } from "./actions";

const input = "rounded-md border border-cream/20 bg-cream/5 px-3 py-2";

export function PhoneForm() {
  const [sent, send, sending] = useActionState<PhoneState, FormData>(sendPhoneCode, {});
  const [checked, check, checking] = useActionState<PhoneState, FormData>(confirmPhoneCode, {});
  if (checked.ok) return <p role="status" className="text-brand-300">{checked.message}</p>;
  if (sent.ok && sent.phone) {
    return (
      <form action={check} className="flex flex-col gap-2">
        <p className="text-sm text-brand-300">{sent.message}</p>
        <input type="hidden" name="phone" value={sent.phone} />
        <label className="flex flex-col gap-1 text-sm">
          Code from the text
          <input name="code" inputMode="numeric" autoComplete="one-time-code" required className={`${input} w-40 font-mono text-lg tracking-widest`} />
        </label>
        <button disabled={checking} className="self-start rounded-md bg-brand-400 btn-chunky px-4 py-2 text-sm font-semibold text-ink-950 disabled:opacity-60">
          {checking ? "Checking…" : "Confirm"}
        </button>
        {checked.error && <p role="alert" className="text-sm text-red-400">{checked.error}</p>}
      </form>
    );
  }
  return (
    <form action={send} className="flex flex-col gap-2">
      <label className="flex flex-col gap-1 text-sm">
        UK mobile number
        <input name="phone" type="tel" autoComplete="tel" required placeholder="07700 900123" className={`${input} w-60`} />
      </label>
      <button disabled={sending} className="self-start rounded-md bg-brand-400 btn-chunky px-4 py-2 text-sm font-semibold text-ink-950 disabled:opacity-60">
        {sending ? "Sending…" : "Text me a code"}
      </button>
      <p className="text-xs text-cream/50">We only keep a scrambled fingerprint of your number, never the number itself.</p>
      {sent.error && <p role="alert" className="text-sm text-red-400">{sent.error}</p>}
    </form>
  );
}
