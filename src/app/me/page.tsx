import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { getStaffRoles, getUserId } from "@/lib/auth";
import { MetalPin, type Tier } from "@/components/game";
import { getMyQuests } from "@/lib/data/quests";
import { getPlayerSummary } from "@/lib/data/player";
import { Coins, LevelBar, StreakStrip } from "@/components/hub";
import { createClient } from "@/lib/supabase/server";

export const metadata = { title: "Your PadelHunt", robots: { index: false } };

type ShowcaseBadge = { id: number; slug: string; name: string; tier: Tier };

const ICONS = {
  quests: (
    <>
      <circle cx="12" cy="9" r="6" />
      <path d="M8.5 14L7 22l5-3 5 3-1.5-8" />
    </>
  ),
  collection: (
    <>
      <path d="M12 21s-7-6.3-7-11a7 7 0 0 1 14 0c0 4.7-7 11-7 11z" />
      <circle cx="12" cy="10" r="2.5" />
    </>
  ),
  badges: (
    <>
      <circle cx="12" cy="12" r="8" />
      <circle cx="12" cy="12" r="4" />
    </>
  ),
  friends: (
    <>
      <circle cx="9" cy="8" r="3.5" />
      <path d="M2.5 20a6.5 6.5 0 0 1 13 0M16 4.5a3.5 3.5 0 0 1 0 7M21.5 20a6.5 6.5 0 0 0-4-6" />
    </>
  ),
  rewards: (
    <>
      <rect x="3" y="8" width="18" height="13" rx="2" />
      <path d="M12 8v13M3 12h18M12 8S10 3 7.5 4 9 8 12 8zM12 8s2-5 4.5-4S15 8 12 8z" />
    </>
  ),
  settings: (
    <>
      <circle cx="12" cy="12" r="3" />
      <path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1L7 17M17 7l2.1-2.1" />
    </>
  ),
};

function Tile({
  href,
  label,
  icon,
  count,
}: {
  href: string;
  label: string;
  icon: keyof typeof ICONS;
  count?: string | number;
}) {
  return (
    <Link
      href={href}
      className="flex aspect-square flex-col items-center justify-center gap-2 rounded-2xl border-2 border-ink-700 bg-ink-900 shadow-[0_5px_0_var(--color-ink-990)] transition hover:border-brand-400 active:translate-y-1 active:shadow-none sm:aspect-auto sm:py-6"
    >
      <span className="relative">
        <svg
          width="34"
          height="34"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          aria-hidden
          className="text-brand-400"
        >
          {ICONS[icon]}
        </svg>
        {count !== undefined && (
          <span className="absolute -right-4 -top-2 min-w-6 rounded-full bg-ball px-1.5 text-center font-mono text-xs font-medium text-ink-950">
            {count}
          </span>
        )}
      </span>
      <span className="font-display text-xs tracking-wide sm:text-sm">{label}</span>
    </Link>
  );
}

async function Me() {
  const userId = await getUserId();
  if (!userId) redirect("/sign-in?next=/me");
  const supabase = await createClient();
  const [
    { count: collected },
    { count: rewards },
    { count: managed },
    { count: friends },
    { count: badges },
    quests,
    { data: profile },
    { data: showcase },
    p,
    staffRoles,
  ] = await Promise.all([
    supabase.from("my_collection").select("slug", { count: "exact", head: true }),
    supabase.from("my_rewards").select("code", { count: "exact", head: true }),
    supabase.from("club_members").select("club_id", { count: "exact", head: true }).eq("user_id", userId),
    supabase.from("friendships").select("requester", { count: "exact", head: true }).eq("status", "accepted"),
    supabase.from("user_badges").select("badge_id", { count: "exact", head: true }).eq("user_id", userId),
    getMyQuests(),
    supabase
      .from("profiles")
      .select("handle, display_name, is_public, areas ( name )")
      .eq("id", userId)
      .maybeSingle(),
    supabase.rpc("my_showcase"),
    getPlayerSummary(supabase, userId),
    getStaffRoles(userId),
  ]);
  const pins = (showcase as ShowcaseBadge[] | null) ?? [];
  const done = quests.filter((q) => q.completed_at).length;
  const name = profile?.display_name ?? (profile?.handle ? `@${profile.handle}` : "New hunter");

  return (
    <>
      <section className="flex items-center gap-4">
        <div
          aria-hidden
          className="grid h-24 w-24 flex-none place-items-center rounded-3xl border-2 border-dashed border-cream/25 text-center text-[11px] text-cream/50"
        >
          Character coming soon
        </div>
        <div className="flex min-w-0 flex-col gap-1">
          {p.title && (
            <span className="font-display text-xs tracking-wide text-ball">{p.title.toUpperCase()}</span>
          )}
          <span className="truncate font-display text-2xl">{name}</span>
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <Coins n={p.coins} />
            {profile?.areas?.name && <span className="text-cream/60">{profile.areas.name}</span>}
            {profile?.handle && profile.is_public && (
              <Link href={`/u/${profile.handle}`} className="text-brand-300 underline">
                Public profile
              </Link>
            )}
          </div>
        </div>
      </section>

      <section className="panel p-4" aria-label="Your level">
        <LevelBar p={p} />
      </section>

      <StreakStrip p={p} />

      <section className="panel flex flex-col gap-3 p-4" aria-labelledby="showcase">
        <div className="flex items-baseline justify-between">
          <h2 id="showcase" className="text-lg">
            Showcase
          </h2>
          <Link href="/me/badges" className="font-display text-xs text-brand-300">
            EDIT
          </Link>
        </div>
        {pins.length ? (
          <ul className="grid grid-cols-3 gap-3 sm:grid-cols-6">
            {pins.map((b) => (
              <li key={b.id} className="flex flex-col items-center gap-1 text-center">
                <MetalPin name={b.name} look={b.tier} size="lg" />
                <span className="text-xs font-bold leading-tight">{b.name}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-cream/60">
            Finish quests to earn badges. Your first one comes with your first club.
          </p>
        )}
      </section>

      <nav aria-label="Your PadelHunt" className="grid grid-cols-3 gap-3">
        <Tile href="/quests" label="QUESTS" icon="quests" count={`${done}/${quests.length}`} />
        <Tile href="/me/collection" label="COLLECTION" icon="collection" count={collected ?? 0} />
        <Tile href="/me/badges" label="BADGES" icon="badges" count={badges ?? 0} />
        <Tile href="/friends" label="FRIENDS" icon="friends" count={friends ?? 0} />
        <Tile href="/me/rewards" label="REWARDS" icon="rewards" count={rewards ?? 0} />
        <Tile href="/me/settings" label="SETTINGS" icon="settings" />
      </nav>

      {staffRoles.length > 0 && (
        <Link href="/admin" className="panel p-4 font-display text-sm text-ball">
          ADMIN →
        </Link>
      )}

      {!!managed && (
        <Link href="/manage" className="panel p-4 font-display text-sm text-brand-300">
          MANAGE YOUR CLUB →
        </Link>
      )}
    </>
  );
}

export default function MePage() {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-5 px-4 py-8">
      <h1 className="sr-only">Your profile</h1>
      <Suspense fallback={<p className="text-cream/60">Loading…</p>}>
        <Me />
      </Suspense>
    </main>
  );
}
