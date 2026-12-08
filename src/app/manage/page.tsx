import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { getUserId } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { JoinHeader } from "@/app/join/ui";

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
                  className="club-panel flex items-center justify-between p-5 transition-colors hover:border-paper/25"
                >
                  <span>
                    <span className="font-semibold">{m.clubs.name}</span>
                    {m.clubs.town && <span className="text-mist"> · {m.clubs.town}</span>}
                  </span>
                  {m.clubs.partner_status === "active" && (
                    <span className="kicker">Live</span>
                  )}
                </Link>
              </li>
            ) : null,
          )}
        </ul>
      ) : (
        <p className="text-mist">
          You don&apos;t manage any clubs yet. Find your club on the <Link href="/map" className="text-paper underline decoration-hunt underline-offset-4">map</Link> and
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
    <>
    <JoinHeader />
    <main className="rise mx-auto flex w-full max-w-3xl flex-1 flex-col gap-6 px-4 py-10">
      <span className="kicker">Club dashboard</span>
      <h1 className="-mt-3 text-4xl">Your clubs</h1>
      <Suspense fallback={<p className="text-mist">Loading…</p>}>
        <MyClubs />
      </Suspense>
    </main>
    </>
  );
}
