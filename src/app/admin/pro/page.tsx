import { Suspense } from "react";
import { ActionForm } from "@/components/action-form";
import { requireStaff } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { creatorCounts, type ProRow } from "@/lib/pro-report";
import { setPro } from "./actions";

const input = "rounded-md border border-cream/20 bg-cream/5 px-3 py-2 text-sm";
const day = (v: string | null) =>
  v ? new Date(v).toLocaleDateString("en-GB", { timeZone: "Europe/London", day: "numeric", month: "short", year: "numeric" }) : "";

const STATUS: Record<string, string> = {
  trial: "Free month",
  active: "Paying",
  grace: "Payment failed",
  cancelled: "Cancelled (still Pro)",
  expired: "Ended",
};

async function ProMembers() {
  const { roles } = await requireStaff();
  const supabase = await createClient();
  const { data } = await supabase
    .from("pro_report")
    .select("user_id, handle, status, source, period, started_at, expires_at, will_renew, referral_code, paid_since")
    .order("started_at", { ascending: false })
    .limit(1000);
  const rows = (data ?? []) as ProRow[];
  const live = rows.filter((r) => r.status !== "expired" && (!r.expires_at || new Date(r.expires_at) > new Date()));
  const count = (s: string) => live.filter((r) => r.status === s).length;
  const creators = creatorCounts(rows, new Date());

  return (
    <>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
        {[
          ["Pro now", live.length],
          ["Paying", count("active")],
          ["Free month", count("trial")],
          ["Won't renew", count("cancelled")],
          ["Payment failed", count("grace")],
        ].map(([label, n]) => (
          <div key={label} className="rounded-lg border border-cream/10 p-3">
            <p className="text-xs uppercase tracking-wide text-cream/50">{label}</p>
            <p className="text-2xl font-bold">{n}</p>
          </div>
        ))}
      </div>

      <section className="flex flex-col gap-2">
        <h2 className="font-semibold">Creator and partner codes</h2>
        <p className="text-sm text-cream/60">
          Paying sign-ups that count for each code: yearly members straight away, monthly members once they&apos;re
          past the free month and have been subscribed for 3 months.
        </p>
        <table className="w-full max-w-xl text-left text-sm">
          <thead className="text-cream/50">
            <tr>
              <th className="py-2 pr-4 font-medium">Code</th>
              <th className="py-2 pr-4 font-medium">Counted</th>
              <th className="py-2 pr-4 font-medium">Not yet</th>
            </tr>
          </thead>
          <tbody>
            {creators.map((c) => (
              <tr key={c.code} className="border-t border-cream/5">
                <td className="py-2 pr-4 font-mono">{c.code}</td>
                <td className="py-2 pr-4">{c.counted}</td>
                <td className="py-2 pr-4 text-cream/60">{c.pending}</td>
              </tr>
            ))}
            {!creators.length && (
              <tr>
                <td colSpan={3} className="py-3 text-cream/50">
                  No sign-ups through a code yet.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </section>

      {roles.includes("admin") && (
        <section className="flex max-w-md flex-col gap-2 rounded-lg border border-cream/10 p-4">
          <h2 className="font-semibold">Give Hunter Pro</h2>
          <p className="text-sm text-cream/60">For testers, prizes and support. Pick 0 months to take a staff grant away.</p>
          <ActionForm action={setPro} submit="Save">
            <input name="handle" required placeholder="@handle" aria-label="Player handle" className={input} />
            <select name="months" defaultValue="1" aria-label="How long" className={`${input} bg-ink-900`}>
              {[0, 1, 3, 6, 12].map((m) => (
                <option key={m} value={m}>
                  {m === 0 ? "Take it away" : `${m} month${m === 1 ? "" : "s"}`}
                </option>
              ))}
            </select>
          </ActionForm>
        </section>
      )}

      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="text-cream/50">
            <tr>
              <th className="py-2 pr-4 font-medium">Player</th>
              <th className="py-2 pr-4 font-medium">Status</th>
              <th className="py-2 pr-4 font-medium">Plan</th>
              <th className="py-2 pr-4 font-medium">From</th>
              <th className="py-2 pr-4 font-medium">Until</th>
              <th className="py-2 pr-4 font-medium">Code</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.user_id} className="border-t border-cream/5">
                <td className="py-2 pr-4">{r.handle ? `@${r.handle}` : "No handle yet"}</td>
                <td className="py-2 pr-4">{STATUS[r.status] ?? r.status}</td>
                <td className="py-2 pr-4 text-cream/70">
                  {r.source === "staff" ? "Given by staff" : r.period === "year" ? "Yearly" : "Monthly"}
                  {r.source === "play_store" ? " · Android" : r.source === "app_store" ? " · iPhone" : ""}
                </td>
                <td className="py-2 pr-4">{day(r.started_at)}</td>
                <td className="py-2 pr-4">
                  {day(r.expires_at)}
                  {r.will_renew && r.status !== "expired" && r.source !== "staff" ? " (renews)" : ""}
                </td>
                <td className="py-2 pr-4 font-mono">{r.referral_code ?? ""}</td>
              </tr>
            ))}
            {!rows.length && (
              <tr>
                <td colSpan={6} className="py-3 text-cream/50">
                  No Hunter Pro members yet. Purchases arrive here from the App Store and Google Play once RevenueCat is
                  connected.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </>
  );
}

export default function AdminProPage() {
  return (
    <section className="flex flex-col gap-6">
      <h1 className="text-2xl font-bold">Hunter Pro</h1>
      <Suspense fallback={<p className="text-cream/60">Loading members…</p>}>
        <ProMembers />
      </Suspense>
    </section>
  );
}
