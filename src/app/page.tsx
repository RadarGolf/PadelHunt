import Link from "next/link";
import { Suspense } from "react";
import { QuestRow, questView } from "@/components/game";
import { Coins, LevelBar, StreakStrip } from "@/components/hub";
import { getUserId } from "@/lib/auth";
import { getPlayerSummary } from "@/lib/data/player";
import { getMyQuests } from "@/lib/data/quests";
import { createClient } from "@/lib/supabase/server";

/** A padel court in perspective, where the player's character will stand. */
function Court({ children }: { children?: React.ReactNode }) {
  return (
    <div className="relative flex h-64 items-end justify-center sm:h-72" aria-hidden>
      <div className="absolute bottom-1.5 left-1/2 h-32 w-[300px] [transform:translateX(-50%)_perspective(500px)_rotateX(58deg)] rounded-md border-4 border-cream bg-court shadow-[0_0_60px_rgba(45,108,223,0.6)]">
        <div className="absolute inset-y-0 left-1/2 w-[3px] -translate-x-1/2 bg-cream" />
        <div className="absolute inset-x-[22%] top-1/2 h-[3px] -translate-y-1/2 bg-cream" />
      </div>
      {children}
    </div>
  );
}

function SignedOut() {
  return (
    <>
      <section className="flex flex-col items-center gap-4 text-center">
        <p className="font-mono text-xs uppercase tracking-[0.3em] text-ball">Coming 2027</p>
        <h1 className="text-5xl leading-none text-brand-400 [text-shadow:0_4px_0_var(--color-ink-990)] sm:text-7xl">
          PADELHUNT
        </h1>
        <p className="max-w-md text-lg text-cream/80">
          Hunt down every padel club in the UK. Scan in at partner clubs, complete quests and unlock rewards.
        </p>
      </section>
      <Court>
        <span className="relative mb-10 grid h-40 w-28 place-items-center rounded-[40px] bg-[radial-gradient(circle_at_50%_30%,#ff7a42,#ff5f1f_45%,#b33a0c)] font-display text-6xl text-cream shadow-[0_6px_0_#7a2808]">
          ?
        </span>
      </Court>
      <div className="flex flex-col items-center gap-3">
        <Link
          href="/sign-in?mode=sign-up"
          className="btn-chunky rounded-full bg-brand-400 px-8 py-4 font-display text-lg text-ink-950"
        >
          START HUNTING
        </Link>
        <Link href="/sign-in" className="text-sm text-cream/70 underline">
          I already have an account
        </Link>
      </div>
      <ol className="grid gap-3 sm:grid-cols-3">
        {[
          ["SCAN", "Find a partner club on the map and scan the QR stand at reception."],
          ["COLLECT", "Every club joins your collection. Visit again to upgrade its pin to Silver and Gold."],
          ["UNLOCK", "Finish quests for XP, coins, badges and discount codes from padel shops."],
        ].map(([t, d], i) => (
          <li key={t} className="panel flex flex-col gap-1 p-4">
            <span className="font-display text-brand-400">
              {i + 1}. {t}
            </span>
            <span className="text-sm text-cream/75">{d}</span>
          </li>
        ))}
      </ol>
    </>
  );
}

async function HomeView() {
  const userId = await getUserId();
  if (!userId) return <SignedOut />;
  const supabase = await createClient();
  const [p, quests, { data: profile }, { count: collected }] = await Promise.all([
    getPlayerSummary(supabase, userId),
    getMyQuests(),
    supabase.from("profiles").select("handle, display_name").eq("id", userId).maybeSingle(),
    supabase.from("my_collection").select("slug", { count: "exact", head: true }),
  ]);
  // The quests closest to their next step or finish.
  const upNext = quests
    .filter((q) => !q.completed_at)
    .map((q) => ({ q, pct: questView(q).pct }))
    .sort((a, b) => b.pct - a.pct)
    .slice(0, 2);
  const name = profile?.display_name ?? (profile?.handle ? profile.handle : "hunter");
  return (
    <>
      <h1 className="sr-only">Home</h1>
      <Court>
        <span className="relative mb-10 grid h-48 w-32 place-items-center rounded-3xl border-2 border-dashed border-cream/40 p-3 text-center text-xs text-cream/70">
          Your character (coming soon)
        </span>
      </Court>

      <section className="panel flex flex-col gap-2.5 p-4" aria-label="You">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-display text-xl">{name}</span>
          {p.title && (
            <span className="-skew-x-6 rounded-md bg-brand-400 px-2.5 py-0.5 text-[11px] font-bold tracking-wider text-ink-950">
              {p.title.toUpperCase()}
            </span>
          )}
        </div>
        <div className="flex items-center gap-3">
          <Coins n={p.coins} />
          <LevelBar p={p} note={false} />
        </div>
      </section>

      <StreakStrip p={p} />

      {upNext.length > 0 && (
        <section className="flex flex-col gap-2" aria-labelledby="up-next">
          <div className="flex items-baseline justify-between">
            <h2 id="up-next" className="text-lg">
              Up next
            </h2>
            <Link href="/quests" className="font-display text-xs text-brand-300">
              ALL QUESTS
            </Link>
          </div>
          <div className="grid grid-cols-[minmax(0,1fr)] gap-3 lg:grid-cols-[repeat(2,minmax(0,1fr))]">
            {upNext.map(({ q }) => (
              <Link key={q.slug} href="/quests" className="block">
                <QuestRow q={q} />
              </Link>
            ))}
          </div>
        </section>
      )}

      <Link
        href="/map"
        className="flex items-center justify-between rounded-2xl bg-gradient-to-br from-court to-[#1f4fb0] px-4 py-3 shadow-[0_5px_0_#143877] active:translate-y-1 active:shadow-none"
      >
        <span className="flex flex-col gap-0.5">
          <span className="font-display">Find a partner club</span>
          <span className="text-sm">
            {collected
              ? `${collected} collected so far. Who's next?`
              : "Your first scan starts your collection."}
          </span>
        </span>
        <span className="font-display text-sm text-ball">MAP</span>
      </Link>
    </>
  );
}

export default function Home() {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-5 px-4 py-8">
      <Suspense fallback={<Court />}>
        <HomeView />
      </Suspense>
    </main>
  );
}
