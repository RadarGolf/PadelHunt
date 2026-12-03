import type { Metadata } from "next";
import Link from "next/link";
import { cacheLife, cacheTag } from "next/cache";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { BadgePin, type Tier } from "@/components/game";
import { createPublicClient } from "@/lib/supabase/public";

type Profile = {
  handle: string;
  display_name: string | null;
  bio: string | null;
  joined: string;
  clubs: number;
  counties: number;
  badges: { slug: string; name: string; tier: Tier; earned_at: string }[];
  showcase?: { slug: string; name: string; tier: Tier }[];
  quests: { slug: string; title: string; completed_at: string }[];
};

async function loadProfile(handle: string): Promise<Profile | null> {
  "use cache";
  cacheLife("minutes");
  cacheTag(`profile:${handle.toLowerCase()}`);
  if (!/^[A-Za-z0-9_]{3,24}$/.test(handle)) return null;
  const { data } = await createPublicClient().rpc("public_profile", { profile_handle: handle });
  return (data as Profile | null) ?? null;
}

export async function generateMetadata({ params }: PageProps<"/u/[handle]">): Promise<Metadata> {
  const p = await loadProfile((await params).handle);
  if (!p) return { title: "Player not found", robots: { index: false } };
  const name = p.display_name ?? `@${p.handle}`;
  return {
    title: `${name} on PadelHunt`,
    description: `${name} has collected ${p.clubs} padel clubs and ${p.badges.length} badges.`,
  };
}

async function ProfileView({ params }: { params: PageProps<"/u/[handle]">["params"] }) {
  const p = await loadProfile((await params).handle);
  if (!p) notFound();
  return (
    <>
      <header className="flex flex-col gap-1">
        <h1 className="text-4xl font-black">{p.display_name ?? `@${p.handle}`}</h1>
        <p className="text-cream/60">
          @{p.handle} · hunting since{" "}
          {new Date(p.joined).toLocaleDateString("en-GB", {
            month: "long",
            year: "numeric",
            timeZone: "Europe/London",
          })}
        </p>
        {p.bio && <p className="mt-2 text-cream/80">{p.bio}</p>}
      </header>
      <dl className="grid grid-cols-3 gap-3 text-center">
        {[
          ["Clubs", p.clubs],
          ["Counties", p.counties],
          ["Badges", p.badges.length],
        ].map(([label, n]) => (
          <div key={label} className="panel p-4">
            <dt className="text-xs uppercase tracking-wide text-cream/50">{label}</dt>
            <dd className="text-3xl font-black text-brand-300">{n}</dd>
          </div>
        ))}
      </dl>
      <section className="panel flex flex-col gap-3 p-4">
        <h2 className="text-lg">Showcase</h2>
        {p.showcase?.length ? (
          <div className="grid grid-cols-3 gap-3 sm:grid-cols-6">
            {p.showcase.map((b) => (
              <BadgePin key={b.slug} name={b.name} tier={b.tier} />
            ))}
          </div>
        ) : (
          <p className="text-cream/60">No badges yet.</p>
        )}
        {p.badges.length > (p.showcase?.length ?? 0) && (
          <p className="text-sm text-cream/60">
            {p.badges.length} badge{p.badges.length === 1 ? "" : "s"} earned in all.
          </p>
        )}
      </section>
      {p.quests.length > 0 && (
        <section className="flex flex-col gap-2">
          <h2 className="text-xl font-bold">Quests completed</h2>
          <ul className="flex flex-col gap-1 text-sm">
            {p.quests.map((q) => (
              <li key={q.slug}>
                ✓ {q.title}{" "}
                <span className="text-cream/50">
                  {new Date(q.completed_at).toLocaleDateString("en-GB", { timeZone: "Europe/London" })}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
      <Link href="/quests" className="text-brand-300 underline">
        Start your own hunt
      </Link>
    </>
  );
}

export default function PublicProfilePage(props: PageProps<"/u/[handle]">) {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-6 px-4 py-10">
      <Suspense fallback={<p className="text-cream/60">Loading…</p>}>
        <ProfileView params={props.params} />
      </Suspense>
    </main>
  );
}
