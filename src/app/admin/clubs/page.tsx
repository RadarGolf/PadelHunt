import Link from "next/link";
import { Suspense } from "react";
import { requireStaff } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { makePartners, pausePartners, reviewClubs } from "./actions";
import { ClubTools } from "./tools";

const PAGE_SIZE = 50;

async function ClubList({ searchParams }: { searchParams: PageProps<"/admin/clubs">["searchParams"] }) {
  await requireStaff();
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q.trim() : "";
  const filter = typeof sp.filter === "string" ? sp.filter : "";
  const page = Math.max(1, Number(sp.page) || 1);

  const supabase = await createClient();
  let query = supabase
    .from("clubs")
    .select(
      "id, slug, name, town, postcode, status, partner_status, location_precision, on_chappers_tour, source, website_url",
      {
        count: "exact",
      },
    )
    .order("name")
    .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);
  if (q) query = query.ilike("name", `%${q.replace(/[%_]/g, "")}%`);
  if (filter === "approximate") query = query.in("location_precision", ["district", "town"]);
  if (filter === "unclaimed") query = query.eq("status", "unclaimed");
  if (filter === "hidden") query = query.eq("status", "hidden");
  if (filter === "rejected") query = query.eq("status", "rejected");
  if (filter === "partners") query = query.eq("partner_status", "active");
  // "Most wanted": non-partner clubs with the most "I want to collect this club" votes, top first.
  let wantedOrder: number[] | null = null;
  if (filter === "wanted") {
    const { data: top } = await supabase.rpc("most_wanted_clubs", { max_rows: 500 });
    wantedOrder = (top ?? []).map((r) => r.club_id);
    query = query.in("id", wantedOrder.length ? wantedOrder : [-1]);
  }
  const { data: rows, count } = await query;
  const data = wantedOrder
    ? [...(rows ?? [])].sort((a, b) => wantedOrder.indexOf(a.id) - wantedOrder.indexOf(b.id))
    : rows;
  const { data: tallies } = await supabase.rpc("club_want_counts", {
    club_ids: (data ?? []).map((c) => c.id),
  });
  const wants = new Map((tallies ?? []).map((t) => [t.club_id, t.wants]));
  const pages = Math.max(1, Math.ceil((count ?? 0) / PAGE_SIZE));

  return (
    <div className="flex flex-col gap-4">
      <form className="flex flex-wrap gap-2" role="search">
        <input
          name="q"
          defaultValue={q}
          placeholder="Search clubs"
          aria-label="Search clubs"
          className="rounded-md border border-cream/20 bg-cream/5 px-3 py-2"
        />
        <select
          name="filter"
          defaultValue={filter}
          aria-label="Show"
          className="rounded-md border border-cream/20 bg-ink-900 px-2 py-2"
        >
          <option value="">All clubs</option>
          <option value="approximate">Approximate location</option>
          <option value="unclaimed">Unclaimed</option>
          <option value="hidden">Waiting for review</option>
          <option value="rejected">Rejected</option>
          <option value="partners">Partners</option>
          <option value="wanted">Most wanted by players</option>
        </select>
        <button className="rounded-md border border-cream/20 px-3 py-2">Search</button>
      </form>
      <p className="text-sm text-cream/60">{count ?? 0} clubs</p>
      <form action={reviewClubs} className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span className="text-cream/60">With ticked clubs:</span>
          <button
            name="decision"
            value="unclaimed"
            className="rounded-md bg-brand-400 btn-chunky px-3 py-1.5 font-semibold text-ink-950"
          >
            Approve (show on map)
          </button>
          <button
            name="decision"
            value="rejected"
            className="rounded-md border border-red-400/60 px-3 py-1.5 text-red-300"
          >
            Reject (not a padel venue)
          </button>
          <button name="decision" value="hidden" className="rounded-md border border-cream/20 px-3 py-1.5">
            Back to review
          </button>
          <button
            formAction={makePartners}
            className="rounded-md border border-brand-400/60 px-3 py-1.5 text-brand-300"
          >
            Make partner
          </button>
          <button formAction={pausePartners} className="rounded-md border border-cream/20 px-3 py-1.5">
            Pause partner
          </button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="text-cream/50">
              <tr>
                <th className="py-2 pr-2 font-medium">
                  <span className="sr-only">Select</span>
                </th>
                <th className="py-2 pr-4 font-medium">Club</th>
                <th className="py-2 pr-4 font-medium">Town</th>
                <th className="py-2 pr-4 font-medium">Status</th>
                <th className="py-2 pr-4 font-medium">Location</th>
                <th
                  className="py-2 pr-4 font-medium"
                  title="Players who tapped “I want to collect this club”"
                >
                  Wanted by
                </th>
              </tr>
            </thead>
            <tbody>
              {(data ?? []).map((c) => (
                <tr key={c.id} className="border-t border-cream/5">
                  <td className="py-2 pr-2">
                    <input type="checkbox" name="ids" value={c.id} aria-label={`Select ${c.name}`} />
                  </td>
                  <td className="py-2 pr-4">
                    <Link href={`/clubs/${c.slug}`} className="hover:underline">
                      {c.name}
                    </Link>
                    <span className="ml-2 text-xs text-cream/40">{c.slug}</span>
                    {c.partner_status !== "active" && (
                      <Link href={`/admin/invites?club=${c.slug}`} className="ml-2 text-xs text-brand-300 underline">
                        Invite
                      </Link>
                    )}
                    {c.on_chappers_tour && <span className="ml-2 text-xs text-yellow-300">Tour</span>}
                    {c.website_url && (
                      <a
                        href={c.website_url}
                        target="_blank"
                        rel="noopener"
                        className="ml-2 text-xs text-cream/50 underline"
                      >
                        website
                      </a>
                    )}
                  </td>
                  <td className="py-2 pr-4 text-cream/70">{c.town}</td>
                  <td className="py-2 pr-4">
                    {c.status}
                    {c.partner_status === "active" && (
                      <>
                        {" · "}
                        <Link href={`/manage/${c.slug}`} className="text-brand-300 underline">
                          partner (QR stand)
                        </Link>
                      </>
                    )}
                  </td>
                  <td className="py-2 pr-4">
                    {c.location_precision === "district" || c.location_precision === "town" ? (
                      <span className="text-amber-300">approximate</span>
                    ) : (
                      c.location_precision
                    )}
                  </td>
                  <td className="py-2 pr-4 tabular-nums">
                    {wants.get(c.id) ? (
                      <span className="font-semibold text-brand-300">{wants.get(c.id)}</span>
                    ) : (
                      <span className="text-cream/30">0</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </form>
      {pages > 1 && (
        <nav className="flex gap-3 text-sm" aria-label="Pages">
          {page > 1 && <Link href={{ query: { q, filter, page: page - 1 } }}>← Previous</Link>}
          <span className="text-cream/50">
            Page {page} of {pages}
          </span>
          {page < pages && <Link href={{ query: { q, filter, page: page + 1 } }}>Next →</Link>}
        </nav>
      )}
    </div>
  );
}

export default function AdminClubsPage(props: PageProps<"/admin/clubs">) {
  return (
    <section className="flex flex-col gap-6">
      <h1 className="text-2xl font-bold">Clubs</h1>
      <ClubTools />
      <Suspense fallback={<p className="text-cream/60">Loading clubs…</p>}>
        <ClubList searchParams={props.searchParams} />
      </Suspense>
    </section>
  );
}
