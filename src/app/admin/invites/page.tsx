import Link from "next/link";
import { Suspense } from "react";
import { requireStaff } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { InviteForm } from "./invite-form";
import { revokeInvite, setPlanByHand } from "./actions";

export const metadata = { title: "Club invites", robots: { index: false } };

const day = (d: string | null) => (d ? new Date(d).toLocaleDateString("en-GB", { day: "numeric", month: "short" }) : "");

function stage(r: { revoked_at: string | null; claimed_at: string | null; opened_at: string | null; expires_at: string; plan_status: string | null; tier: string | null }) {
  if (r.plan_status === "active") return { text: `Live · ${r.tier === "gold" ? "Gold" : "Basic"}`, tone: "text-brand-300" };
  if (r.revoked_at) return { text: "Cancelled", tone: "text-cream/40" };
  if (r.claimed_at) return { text: r.plan_status === "pending" ? "Claimed · chose a plan, not paid" : "Claimed · no plan yet", tone: "text-amber-300" };
  if (new Date(r.expires_at) < new Date()) return { text: "Expired", tone: "text-cream/40" };
  if (r.opened_at) return { text: `Opened ${day(r.opened_at)}`, tone: "text-cream" };
  return { text: "Not opened yet", tone: "text-cream/60" };
}

async function Report() {
  await requireStaff(["editor"]);
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("club_invite_report", { max_rows: 200 });
  if (error) return <p className="text-red-400">Couldn&apos;t load invites.</p>;
  if (!data?.length) return <p className="text-cream/60">No invites sent yet.</p>;
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-sm">
        <thead className="text-cream/60">
          <tr>
            <th className="py-2 pr-4 font-normal">Club</th>
            <th className="py-2 pr-4 font-normal">Sent to</th>
            <th className="py-2 pr-4 font-normal">Sent</th>
            <th className="py-2 pr-4 font-normal">Where they got to</th>
            <th className="py-2 pr-4 font-normal"><span className="sr-only">Actions</span></th>
          </tr>
        </thead>
        <tbody>
          {data.map((r) => {
            const s = stage(r);
            const open = !r.revoked_at && !r.claimed_at && new Date(r.expires_at) > new Date();
            return (
              <tr key={r.id} className="border-t border-cream/10 align-top">
                <td className="py-2 pr-4">
                  <Link href={`/clubs/${r.club_slug}`} className="hover:underline">{r.club_name}</Link>
                  {(r.offer === "flagship" || r.flagship) && (
                    <span className="ml-2 rounded-full bg-brand-400/15 px-2 py-0.5 text-xs text-brand-300">Flagship</span>
                  )}
                </td>
                <td className="py-2 pr-4">
                  {r.contact_name && <span>{r.contact_name} · </span>}
                  <span className="text-cream/70">{r.email}</span>
                </td>
                <td className="py-2 pr-4 whitespace-nowrap text-cream/70">
                  {day(r.created_at)}
                  {r.sent_by_name && <span className="text-cream/40"> by {r.sent_by_name}</span>}
                </td>
                <td className={`py-2 pr-4 ${s.tone}`}>{s.text}</td>
                <td className="py-2 pr-4">
                  {open && (
                    <form action={revokeInvite}>
                      <input type="hidden" name="id" value={r.id} />
                      <button className="text-sm text-red-300 underline">Cancel link</button>
                    </form>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

async function Form({ searchParams }: { searchParams: PageProps<"/admin/invites">["searchParams"] }) {
  const { roles } = await requireStaff(["editor"]);
  const club = (await searchParams).club;
  return <InviteForm club={typeof club === "string" ? club : undefined} isAdmin={roles.includes("admin")} />;
}

export default function InvitesPage(props: PageProps<"/admin/invites">) {
  return (
    <section className="flex flex-col gap-8">
      <div className="flex flex-col gap-2">
        <h1 className="text-2xl font-bold">Club invites</h1>
        <p className="text-sm text-cream/70">
          Make a personal link for a club. It opens the club&apos;s own page with how many players want it, then
          walks them through claiming, picking a plan, paying and going live.
        </p>
      </div>
      <Suspense fallback={<p className="text-cream/60">Loading…</p>}>
        <Form searchParams={props.searchParams} />
      </Suspense>
      <div className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold">Sent links</h2>
        <Suspense fallback={<p className="text-cream/60">Loading invites…</p>}>
          <Report />
        </Suspense>
      </div>
      <details className="flex flex-col gap-3 rounded-lg border border-cream/10 p-4">
        <summary className="cursor-pointer font-semibold">Set a club&apos;s plan by hand</summary>
        <p className="mt-2 text-sm text-cream/70">
          For a club that paid another way, a free trial, or before Stripe is switched on. Ticking Active makes the
          club collectable straight away; unticking takes it off.
        </p>
        <form action={setPlanByHand} className="mt-3 flex flex-wrap items-end gap-3">
          <label className="flex flex-col gap-1 text-sm">
            Club slug
            <input name="slug" required className="rounded-md border border-cream/20 bg-cream/5 px-3 py-2" />
          </label>
          <label className="flex flex-col gap-1 text-sm">
            Plan
            <select name="tier" className="rounded-md border border-cream/20 bg-ink-950 px-3 py-2">
              <option value="basic">Basic</option>
              <option value="gold">Gold</option>
            </select>
          </label>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" name="active" defaultChecked /> Active
          </label>
          <button className="rounded-md border border-cream/30 px-4 py-2 text-sm">Save plan</button>
        </form>
      </details>
    </section>
  );
}
