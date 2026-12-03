import { Suspense } from "react";
import { createClient } from "@/lib/supabase/server";

async function Stats() {
  const supabase = await createClient();
  const count = async (q: PromiseLike<{ count: number | null }>) => (await q).count ?? 0;
  const [clubs, unclaimed, partners, players] = await Promise.all([
    count(supabase.from("clubs").select("*", { count: "exact", head: true })),
    count(supabase.from("clubs").select("*", { count: "exact", head: true }).eq("status", "unclaimed")),
    count(supabase.from("clubs").select("*", { count: "exact", head: true }).eq("partner_status", "active")),
    count(supabase.from("profiles").select("id", { count: "exact", head: true })),
  ]);
  const tiles = [
    { label: "Clubs listed", value: clubs },
    { label: "Unclaimed", value: unclaimed },
    { label: "Partner clubs", value: partners },
    { label: "Players", value: players },
  ];
  return (
    <dl className="grid grid-cols-2 gap-4 lg:grid-cols-4">
      {tiles.map((t) => (
        <div key={t.label} className="rounded-lg border border-white/10 p-4">
          <dt className="text-sm text-white/60">{t.label}</dt>
          <dd className="text-3xl font-bold tabular-nums">{t.value}</dd>
        </div>
      ))}
    </dl>
  );
}

export default function AdminHome() {
  return (
    <section className="flex flex-col gap-6">
      <h1 className="text-2xl font-bold">Overview</h1>
      <Suspense fallback={<p className="text-white/60">Loading numbers…</p>}>
        <Stats />
      </Suspense>
    </section>
  );
}
