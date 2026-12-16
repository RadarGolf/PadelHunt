import { Suspense } from "react";
import { requireStaff } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

const day = (v: string) => new Date(v).toLocaleDateString("en-GB", { timeZone: "Europe/London", day: "numeric", month: "short" });

async function WaitlistNumbers() {
  await requireStaff();
  const supabase = await createClient();
  const [list, clubs] = await Promise.all([
    supabase.from("launch_waitlist").select("email, created_at, joined_at, club_ids", { count: "exact" }).order("created_at", { ascending: false }).limit(100),
    supabase.from("waitlist_report").select("club_id, name, town, picks").order("picks", { ascending: false }).limit(30),
  ]);
  const rows = list.data ?? [];
  const joined = rows.filter((r) => r.joined_at).length;
  return (
    <>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
        {[
          ["On the list", list.count ?? rows.length],
          ["Made an account (latest 100)", joined],
        ].map(([label, n]) => (
          <div key={label} className="rounded-lg border border-cream/15 p-4">
            <p className="text-2xl font-bold">{n}</p>
            <p className="text-sm text-cream/70">{label}</p>
          </div>
        ))}
      </div>

      <section className="flex flex-col gap-2">
        <h2 className="text-lg font-bold">Most picked clubs</h2>
        <p className="text-sm text-cream/70">Good clubs to call first. These picks also count as wants once the person makes an account.</p>
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="text-cream/60">
              <th className="py-1">Club</th>
              <th>Town</th>
              <th className="text-right">Picks</th>
            </tr>
          </thead>
          <tbody>
            {(clubs.data ?? []).map((c) => (
              <tr key={c.club_id} className="border-t border-cream/10">
                <td className="py-1">{c.name}</td>
                <td>{c.town}</td>
                <td className="text-right">{c.picks}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="text-lg font-bold">Latest sign-ups</h2>
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="text-cream/60">
              <th className="py-1">Email</th>
              <th>Joined list</th>
              <th>Clubs</th>
              <th>Account</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.email} className="border-t border-cream/10">
                <td className="py-1">{r.email}</td>
                <td>{day(r.created_at)}</td>
                <td>{r.club_ids.length}</td>
                <td>{r.joined_at ? day(r.joined_at) : ""}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </>
  );
}

export default function AdminWaitlist() {
  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-2xl font-bold">Player waitlist</h1>
      <p className="text-sm text-cream/70">
        People who joined at /waitlist before launch. No emails go out yet: the launch email needs the email service set up first.
      </p>
      <Suspense fallback={<p className="text-sm text-cream/60">Loading…</p>}>
        <WaitlistNumbers />
      </Suspense>
    </div>
  );
}
