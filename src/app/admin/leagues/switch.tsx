"use client";

import { useActionState } from "react";
import type { FormState } from "@/lib/forms";

/** An on and off switch that saves as soon as it's pressed. */
export function Switch({ on, label, city, disabled, action }: { on: boolean; label: string; city?: number; disabled?: boolean; action: (s: FormState, f: FormData) => Promise<FormState> }) {
  const [state, run, busy] = useActionState<FormState, FormData>(action, {});
  return (
    <form action={run} className="flex items-center gap-3">
      {state?.error && <span className="text-sm text-red-400">{state.error}</span>}
      {city !== undefined && <input type="hidden" name="city" value={city} />}
      <input type="hidden" name="on" value={String(!on)} />
      <button
        role="switch"
        aria-checked={on}
        aria-label={label}
        disabled={busy || disabled}
        className={`relative h-7 w-12 shrink-0 rounded-full transition-colors disabled:opacity-50 ${on ? "bg-brand-400" : "bg-cream/20"}`}
      >
        <span className={`absolute top-1 left-1 size-5 rounded-full bg-white transition-transform ${on ? "translate-x-5" : ""}`} />
      </button>
    </form>
  );
}

export function TestButton({ city, name, action }: { city: number; name: string; action: (s: FormState, f: FormData) => Promise<FormState> }) {
  const [state, run, busy] = useActionState<FormState, FormData>(action, {});
  return (
    <form action={run} className="flex items-center gap-3">
      <input type="hidden" name="city" value={city} />
      <button disabled={busy} aria-label={`Open a test League in ${name}`} className="text-sm underline underline-offset-4 disabled:opacity-50">
        Open a test
      </button>
      {(state?.error || state?.message) && <span className="text-sm text-cream/60">{state.error ?? state.message}</span>}
    </form>
  );
}
