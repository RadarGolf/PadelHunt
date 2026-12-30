"use client";

import { useActionState } from "react";
import { remakeCoins } from "./actions";

export function Remake({ club, name }: { club: number; name: string }) {
  const [state, act, busy] = useActionState(remakeCoins, {});
  return (
    <form action={act}>
      <input type="hidden" name="club" value={club} />
      <button disabled={busy} aria-label={`Make the Coins for ${name} again`} className="rounded-md border border-cream/20 px-3 py-1.5 text-sm hover:border-cream/50 disabled:opacity-50">
        {busy ? "Asking…" : "Make again"}
      </button>
      {state.error && <p role="alert" className="mt-1 text-sm text-red-300">{state.error}</p>}
    </form>
  );
}
