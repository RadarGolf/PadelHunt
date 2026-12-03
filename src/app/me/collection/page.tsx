import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { MetalPin, type Tier } from "@/components/game";
import { getUserId } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export const metadata = { title: "Your collection", robots: { index: false } };

async function Collection() {
  const userId = await getUserId();
  if (!userId) redirect("/sign-in?next=/me/collection");
  const supabase = await createClient();
  const { data: collection } = await supabase
    .from("my_collection")
    .select("slug, name, town, first_scanned_at, visits, tier")
    .order("first_scanned_at", { ascending: false });
  if (!collection?.length)
    return (
      <p className="panel p-5 text-cream/70">
        Nothing yet. Find a partner club on the{" "}
        <Link href="/map" className="text-brand-300 underline">
          map
        </Link>{" "}
        and scan the QR stand at reception.
      </p>
    );
  return (
    <>
      <p className="font-mono text-sm text-cream/60">
        {collection.length} club{collection.length === 1 ? "" : "s"} collected
      </p>
      <ul className="grid grid-cols-[minmax(0,1fr)] gap-3 lg:grid-cols-[repeat(2,minmax(0,1fr))]">
        {collection.map((c) => (
          <li key={c.slug}>
            <Link
              href={`/clubs/${c.slug}`}
              className="flex items-center gap-3 rounded-2xl border border-cream/10 bg-cream/5 py-3 pl-3 pr-4 hover:border-brand-400/60"
            >
              <MetalPin name={c.name ?? "Club"} look={(c.tier as Tier | null) ?? "none"} />
              <span className="flex min-w-0 flex-col gap-0.5">
                <span className="truncate font-bold">{c.name}</span>
                <span className="truncate text-[13px] text-cream/60">
                  {c.town ? `${c.town} · ` : ""}
                  {c.visits} visit{c.visits === 1 ? "" : "s"} · since{" "}
                  {new Date(c.first_scanned_at!).toLocaleDateString("en-GB", {
                    day: "numeric",
                    month: "short",
                    timeZone: "Europe/London",
                  })}
                </span>
              </span>
              {c.tier && (
                <span className="ml-auto flex-none font-mono text-[11px] uppercase text-cream/55">
                  {c.tier}
                </span>
              )}
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}

export default function CollectionPage() {
  return (
    <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-5 px-4 py-10">
      <Link href="/me" className="text-sm text-cream/60 hover:text-cream">
        ← Profile
      </Link>
      <h1 className="text-4xl">Collection</h1>
      <Suspense fallback={<p className="text-cream/60">Loading…</p>}>
        <Collection />
      </Suspense>
    </main>
  );
}
