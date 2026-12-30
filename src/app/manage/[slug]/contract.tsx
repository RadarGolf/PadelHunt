"use client";

import { useActionState } from "react";
import type { FormState } from "@/lib/forms";
import { setPlanRenewal } from "./actions";

/** The 12-month contract a founding club is on, and the button that stops it renewing. */
export function Contract({ slug, year, ends, firstPayment }: { slug: string; year: string; ends: string | null; firstPayment: string | null }) {
  const [state, run, pending] = useActionState<FormState, FormData>(setPlanRenewal, {});
  return (
    <form action={run} className="flex flex-col items-start gap-3">
      <input type="hidden" name="slug" value={slug} />
      <input type="hidden" name="renew" value={ends ? "1" : "0"} />
      {firstPayment && <p className="text-sm text-cream/70">Your free months are on. The first payment is on {firstPayment}.</p>}
      <p className="text-sm text-cream/70">
        {ends
          ? `Your contract ends on ${ends} and won't renew. Players can collect you until then.`
          : `Your 12-month contract runs to ${year}, then renews for another 12 months.`}
      </p>
      {state.error && !pending && <p role="alert" className="text-sm text-red-400">{state.error}</p>}
      <button disabled={pending} className="btn-quiet px-4 py-2.5 text-sm font-semibold">
        {pending ? "Saving…" : ends ? "Keep my plan going" : "Don't renew"}
      </button>
    </form>
  );
}
