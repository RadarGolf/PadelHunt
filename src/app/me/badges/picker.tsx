"use client";

import { useState } from "react";
import { ActionForm } from "@/components/action-form";
import { MetalPin, type Tier } from "@/components/game";
import { saveShowcase } from "../actions";

export type EarnedBadge = { id: number; name: string; tier: Tier };

/** Tap badges to pick up to 6 for the profile showcase, in the order tapped. */
export function ShowcasePicker({ badges, picked }: { badges: EarnedBadge[]; picked: number[] }) {
  const [sel, setSel] = useState(picked);
  const byId = new Map(badges.map((b) => [b.id, b]));
  const toggle = (id: number) =>
    setSel((s) => (s.includes(id) ? s.filter((x) => x !== id) : s.length < 6 ? [...s, id] : s));
  return (
    <ActionForm action={saveShowcase} submit="Save showcase" className="flex flex-col gap-5">
      <ol className="grid grid-cols-3 gap-3 sm:grid-cols-6" aria-label="Your showcase">
        {Array.from({ length: 6 }, (_, i) => {
          const b = byId.get(sel[i]);
          return (
            <li key={i} className="flex flex-col items-center gap-1.5 text-center">
              {b ? (
                <>
                  <MetalPin name={b.name} look={b.tier} size="lg" />
                  <span className="text-xs font-bold leading-tight">{b.name}</span>
                  <input type="hidden" name="badge" value={b.id} />
                </>
              ) : (
                <span className="grid h-20 w-20 place-items-center rounded-full border-2 border-dashed border-cream/20 font-mono text-xs text-cream/40">
                  {i + 1}
                </span>
              )}
            </li>
          );
        })}
      </ol>
      <p className="text-sm text-cream/60">
        Tap a badge to add it, tap again to take it off. {sel.length} of 6 picked.
      </p>
      <ul className="grid grid-cols-3 gap-3 sm:grid-cols-6">
        {badges.map((b) => {
          const on = sel.includes(b.id);
          return (
            <li key={b.id}>
              <button
                type="button"
                onClick={() => toggle(b.id)}
                aria-pressed={on}
                disabled={!on && sel.length >= 6}
                className={`flex w-full flex-col items-center gap-1.5 rounded-2xl border p-2 text-center disabled:opacity-40 ${
                  on ? "border-brand-400 bg-brand-400/10" : "border-cream/10 bg-cream/5"
                }`}
              >
                <MetalPin name={b.name} look={b.tier} size="md" />
                <span className="text-xs font-bold leading-tight">{b.name}</span>
                <span className="font-mono text-[10px] uppercase text-cream/50">{b.tier}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </ActionForm>
  );
}
