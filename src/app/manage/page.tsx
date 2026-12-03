import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { getUserId } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export const metadata = { title: "Your clubs", robots: { index: false } };

async function MyClubs() {
  const userId = await getUserId();
  if (!userId) redirect("/sign-in?next=/manage");
  const supabase = await createClient();
  const [{ data: clubs }, { data: claims }] = await Promise.all([
    supabase.from("club_members").select("role, clubs ( slug, name, town, partner_status )").eq("user_id", userId),
    supabase.from("club_claims").select("id, status, clubs ( name )").eq("user_id", userId).eq("status", "pending"),
  ]);
  return (
    <>
      {clubs?.length ? (
        <ul className="flex flex-col gap-3">
          {clubs.map((m) =>
            m.clubs ? (
              <li key={m.clubs.slug}>
                <Link
                  href={`/manage/${m.clubs.slug}`}
                  className="flex items-center justify-between rounded-lg border border-cream/10 p-4 hover:bg-cream/5"
                >
                  <span>
                    <span className="font-semibold">{m.clubs.name}</span>
                    {m.clubs.town && <span className="text-cream/50"> · {m.clubs.town}</span>}
                  </span>
                  {m.clubs.partner_status === "active" && (
                    <span className="rounded-full bg-brand-400 btn-chunky px-2 py-0.5 text-xs font-semibold text-ink-950">Partner</span>
                  )}
                </Link>
              </li>
            ) : null,
          )}
        </ul>
      ) : (
        <p className="text-cream/60">
          You don&apos;t manage any clubs yet. Find your club on the <Link href="/map" className="text-brand-300 underline">map</Link> and
          press &ldquo;Claim this club&rdquo;.
        </p>
      )}
      {claims?.map((c) => (
        <p key={c.id} className="text-sm text-amber-300">
          Your claim for {c.clubs?.name} is being checked. We&apos;ll email you.
        </p>
      ))}
    </>
  );
}

export default function ManagePage() {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-6 px-4 py-10">
      <h1 className="text-3xl font-black">Your clubs</h1>
      <Suspense fallback={<p className="text-cream/60">Loading…</p>}>
        <MyClubs />
      </Suspense>
    </main>
  );
}
