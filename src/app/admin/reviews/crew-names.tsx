import { ActionForm } from "@/components/action-form";
import { requireStaff } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { decideCrewName } from "./actions";

/** Crew names that players reported. Removing one leaves the crew without a name until its captain picks another. */
export async function CrewNames() {
  await requireStaff(["moderator"]);
  const supabase = await createClient();
  const { data } = await supabase
    .from("crew_name_reports")
    .select("crew_id, name, crews ( name )")
    .eq("status", "open")
    .order("created_at");
  const reported = new Map<string, { crew: number; name: string; count: number }>();
  for (const r of data ?? []) {
    if (r.crews?.name !== r.name) continue; // already renamed
    const row = reported.get(`${r.crew_id}`) ?? { crew: r.crew_id, name: r.name, count: 0 };
    reported.set(`${r.crew_id}`, { ...row, count: row.count + 1 });
  }

  return (
    <section className="flex flex-col gap-4">
      <h2 className="text-lg font-semibold">
        Crew names <span className="text-cream/50">({reported.size})</span>
      </h2>
      <p className="text-sm text-cream/60">
        Rude words are blocked when a crew picks its name. This is for anything that slips through.
      </p>
      {reported.size === 0 && <p className="text-cream/60">Nothing waiting.</p>}
      {[...reported.values()].map((r) => (
        <article key={r.crew} className="flex flex-wrap items-center gap-3 rounded-lg border border-cream/10 p-4">
          <span className="font-semibold">{r.name}</span>
          <span className="text-sm text-cream/50">
            {r.count} report{r.count === 1 ? "" : "s"}
          </span>
          <div className="ml-auto flex gap-2">
            <ActionForm action={decideCrewName} submit="Keep it" pendingLabel="Saving…">
              <input type="hidden" name="crew" value={r.crew} />
              <input type="hidden" name="decision" value="keep" />
            </ActionForm>
            <ActionForm action={decideCrewName} submit="Remove name" pendingLabel="Removing…">
              <input type="hidden" name="crew" value={r.crew} />
              <input type="hidden" name="decision" value="remove" />
            </ActionForm>
          </div>
        </article>
      ))}
    </section>
  );
}
