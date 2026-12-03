import Link from "next/link";
import { Suspense } from "react";
import { requireStaff } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { decideClaim } from "./actions";

async function Claims() {
  await requireStaff(["editor"]);
  const supabase = await createClient();
  const { data } = await supabase
    .from("club_claims")
    .select("id, contact_name, role_at_club, work_email, phone, message, domain_match, created_at, clubs ( slug, name, website_url )")
    .eq("status", "pending")
    .order("created_at");
  if (!data?.length) return <p className="text-cream/60">No claims waiting. 🎾</p>;
  return (
    <ul className="flex flex-col gap-4">
      {data.map((c) => (
        <li key={c.id} className="rounded-lg border border-cream/10 p-4">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <Link href={`/clubs/${c.clubs?.slug}`} className="text-lg font-semibold hover:underline">{c.clubs?.name}</Link>
            <span className="text-xs text-cream/50">{new Date(c.created_at).toLocaleString("en-GB")}</span>
          </div>
          <p className="mt-1 text-sm">
            {c.contact_name} · {c.role_at_club} · {c.work_email}
            {c.phone && ` · ${c.phone}`}
          </p>
          <p className={`mt-1 text-sm ${c.domain_match ? "text-brand-300" : "text-amber-300"}`}>
            {c.domain_match
              ? "✓ Email matches the club's website"
              : `Email doesn't match the club's website${c.clubs?.website_url ? ` (${c.clubs.website_url})` : ""}. Check by phone or Instagram.`}
          </p>
          {c.message && <p className="mt-2 whitespace-pre-line text-sm text-cream/70">“{c.message}”</p>}
          <form action={decideClaim} className="mt-3 flex flex-wrap items-center gap-2">
            <input type="hidden" name="id" value={c.id} />
            <input name="note" placeholder="Note (optional)" aria-label="Decision note" className="rounded-md border border-cream/20 bg-cream/5 px-2 py-1 text-sm" />
            <button name="decision" value="approve" className="rounded-md bg-brand-400 btn-chunky px-3 py-1.5 text-sm font-semibold text-ink-950">Approve</button>
            <button name="decision" value="reject" className="rounded-md border border-red-400/60 px-3 py-1.5 text-sm text-red-300">Reject</button>
          </form>
        </li>
      ))}
    </ul>
  );
}

export default function ClaimsPage() {
  return (
    <section className="flex flex-col gap-6">
      <h1 className="text-2xl font-bold">Club claims</h1>
      <Suspense fallback={<p className="text-cream/60">Loading claims…</p>}>
        <Claims />
      </Suspense>
    </section>
  );
}
