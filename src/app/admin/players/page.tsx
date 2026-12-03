import { Suspense } from "react";
import { requireStaff } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

const LABELS: Record<string, Record<string, string>> = {
  play_frequency: {
    new: "New to padel",
    monthly: "About monthly",
    weekly: "Weekly",
    several_weekly: "Several times a week",
  },
  play_level: {
    beginner: "Beginner",
    improver: "Improver",
    intermediate: "Intermediate",
    advanced: "Advanced",
  },
  court_preference: { indoor: "Indoor", outdoor: "Outdoor", either: "Either" },
  heard_from: {
    instagram: "Instagram",
    youtube: "YouTube",
    tiktok: "TikTok",
    friend: "A friend",
    club: "At a club",
    search: "Search",
    other: "Other",
  },
};
const TITLES: Record<string, string> = {
  play_frequency: "How often they play",
  play_level: "Level",
  court_preference: "Indoor or outdoor",
  heard_from: "How they heard about us",
};

type Insights = {
  players: number;
  answered: number;
  home_towns: { name: string; players: number }[];
} & Record<string, Record<string, number>>;

async function PlayerInsights() {
  await requireStaff();
  const supabase = await createClient();
  const { data } = await supabase.rpc("player_insights");
  const ins = data as Insights | null;
  if (!ins) return <p className="text-cream/60">No data yet.</p>;
  return (
    <>
      <p className="text-sm text-cream/70">
        {ins.answered} of {ins.players} players answered the sign-up questions. Totals only: individual
        answers stay private.
      </p>
      <div className="grid gap-4 md:grid-cols-2">
        {Object.keys(TITLES).map((key) => {
          const counts = ins[key] ?? {};
          const total = Object.values(counts).reduce((a, b) => a + b, 0);
          return (
            <section key={key} className="rounded-lg border border-cream/10 p-4">
              <h2 className="mb-3 font-semibold">{TITLES[key]}</h2>
              {total === 0 ? (
                <p className="text-sm text-cream/50">No answers yet.</p>
              ) : (
                <ul className="flex flex-col gap-2 text-sm">
                  {Object.entries(LABELS[key]).map(([value, label]) => {
                    const n = counts[value] ?? 0;
                    const pct = total ? Math.round((n / total) * 100) : 0;
                    return (
                      <li key={value} className="grid grid-cols-[9rem_1fr_3rem] items-center gap-2">
                        <span className="text-cream/80">{label}</span>
                        <span className="h-2 rounded-full bg-cream/10">
                          <span className="block h-2 rounded-full bg-brand-400 btn-chunky" style={{ width: `${pct}%` }} />
                        </span>
                        <span className="text-right tabular-nums text-cream/60">{n}</span>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          );
        })}
        <section className="rounded-lg border border-cream/10 p-4">
          <h2 className="mb-3 font-semibold">Top home towns</h2>
          {ins.home_towns.length ? (
            <ol className="flex flex-col gap-1 text-sm">
              {ins.home_towns.map((t) => (
                <li key={t.name} className="flex justify-between">
                  <span>{t.name}</span>
                  <span className="tabular-nums text-cream/60">{t.players}</span>
                </li>
              ))}
            </ol>
          ) : (
            <p className="text-sm text-cream/50">No home towns picked yet.</p>
          )}
        </section>
      </div>
    </>
  );
}

export default function PlayersPage() {
  return (
    <section className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-bold">Players</h1>
        <p className="text-cream/60">What players told us when they joined.</p>
      </div>
      <Suspense fallback={<p className="text-cream/60">Loading…</p>}>
        <PlayerInsights />
      </Suspense>
    </section>
  );
}
