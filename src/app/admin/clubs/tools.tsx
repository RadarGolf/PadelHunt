"use client";

import { useActionState } from "react";
import { importClubsCsv, refineLocations, type ActionState } from "./actions";

export function ClubTools() {
  const [importState, importAction, importing] = useActionState<ActionState, FormData>(importClubsCsv, {});
  const [refineState, refineAction, refining] = useActionState<ActionState>(refineLocations, {});
  return (
    <div className="grid gap-4 md:grid-cols-2">
      <form action={importAction} className="flex flex-col gap-2 rounded-lg border border-white/10 p-4">
        <h2 className="font-semibold">Import clubs from CSV</h2>
        <p className="text-sm text-white/60">
          Columns: name, postcode (or lat and lng), plus optional address, town, website, google_place_id.
          Existing clubs are updated, never duplicated, and claimed clubs keep their own details.
        </p>
        <input name="file" type="file" accept=".csv,text/csv" className="text-sm" aria-label="CSV file" />
        <button
          disabled={importing}
          className="self-start rounded-md bg-lime-400 px-3 py-2 text-sm font-semibold text-black disabled:opacity-60"
        >
          {importing ? "Importing…" : "Import"}
        </button>
        <Result state={importState} />
      </form>
      <form action={refineAction} className="flex flex-col gap-2 rounded-lg border border-white/10 p-4">
        <h2 className="font-semibold">Refine locations</h2>
        <p className="text-sm text-white/60">
          Moves approximate pins onto their exact postcode and links every club to its county for county
          quests.
        </p>
        <button
          disabled={refining}
          className="self-start rounded-md border border-white/20 px-3 py-2 text-sm disabled:opacity-60"
        >
          {refining ? "Working…" : "Refine now"}
        </button>
        <Result state={refineState} />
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
      <p role="status" className="text-sm text-lime-300">
        {state.message}
      </p>
    );
  return null;
}
