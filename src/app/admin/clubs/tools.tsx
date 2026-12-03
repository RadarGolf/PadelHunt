"use client";

import { useActionState } from "react";
import { importClubsCsv, mergeClubs, refineLocations, type ActionState } from "./actions";

export function ClubTools() {
  const [importState, importAction, importing] = useActionState<ActionState, FormData>(importClubsCsv, {});
  const [refineState, refineAction, refining] = useActionState<ActionState>(refineLocations, {});
  const [mergeState, mergeAction, merging] = useActionState<ActionState, FormData>(mergeClubs, {});
  return (
    <div className="grid gap-4 md:grid-cols-2">
      <form action={importAction} className="flex flex-col gap-2 rounded-lg border border-cream/10 p-4">
        <h2 className="font-semibold">Import clubs from CSV</h2>
        <p className="text-sm text-cream/60">
          Columns: name, postcode (or lat and lng), plus optional address, town, website, google_place_id.
          Existing clubs are updated, never duplicated, and claimed clubs keep their own details.
        </p>
        <input name="file" type="file" accept=".csv,text/csv" className="text-sm" aria-label="CSV file" />
        <button
          disabled={importing}
          className="self-start rounded-md bg-brand-400 btn-chunky px-3 py-2 text-sm font-semibold text-ink-950 disabled:opacity-60"
        >
          {importing ? "Importing…" : "Import"}
        </button>
        <Result state={importState} />
      </form>
      <form action={refineAction} className="flex flex-col gap-2 rounded-lg border border-cream/10 p-4">
        <h2 className="font-semibold">Refine locations</h2>
        <p className="text-sm text-cream/60">
          Moves approximate pins onto their exact postcode and links every club to its county for county
          quests.
        </p>
        <button
          disabled={refining}
          className="self-start rounded-md border border-cream/20 px-3 py-2 text-sm disabled:opacity-60"
        >
          {refining ? "Working…" : "Refine now"}
        </button>
        <Result state={refineState} />
      </form>
      <form action={mergeAction} className="flex flex-col gap-2 rounded-lg border border-cream/10 p-4 md:col-span-2">
        <h2 className="font-semibold">Merge duplicate clubs</h2>
        <p className="text-sm text-cream/60">
          Paste each club&apos;s page address (or slug). The duplicate is hidden, and its tour link, Google id, team,
          facilities and claims move to the club you keep. Keep the claimed one if either is claimed.
        </p>
        <div className="flex flex-wrap gap-2">
          <input name="keep" required placeholder="Club to keep" aria-label="Club to keep" className="min-w-60 flex-1 rounded-md border border-cream/20 bg-cream/5 px-3 py-2 text-sm" />
          <input name="remove" required placeholder="Duplicate to remove" aria-label="Duplicate to remove" className="min-w-60 flex-1 rounded-md border border-cream/20 bg-cream/5 px-3 py-2 text-sm" />
          <button disabled={merging} className="rounded-md border border-cream/20 px-3 py-2 text-sm disabled:opacity-60">
            {merging ? "Merging…" : "Merge"}
          </button>
        </div>
        <Result state={mergeState} />
      </form>
    </div>
  );
}

function Result({ state }: { state: ActionState }) {
  if (state.error)
    return (
      <p role="alert" className="text-sm text-red-400">
        {state.error}
      </p>
    );
  if (state.message)
    return (
      <p role="status" className="text-sm text-brand-300">
        {state.message}
      </p>
    );
  return null;
}
