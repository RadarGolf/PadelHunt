import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { QuestCard } from "@/components/game";
import { getUserId } from "@/lib/auth";
import { getMyQuests } from "@/lib/data/quests";

export const metadata = {
  title: "Quests",
  description: "Padel hunts across the UK: collect clubs, earn badges and unlock rewards from partner shops.",
};

// Timed hunts first, then the always-on quests in their groups, then milestones.
const TIMED = [
  { cadence: "monthly", title: "This month's hunts" },
  { cadence: "event", title: "Events" },
];

async function QuestList() {
  await connection();
  const [quests, userId] = await Promise.all([getMyQuests(), getUserId()]);
  return (
    <>
      {!userId && (
        <p className="rounded-md bg-cream/5 p-4 text-sm">
          <Link href="/sign-in?next=/quests" className="text-brand-300 underline">Sign in</Link> to track your progress. Scan the QR
          stand at any partner club to start collecting.
        </p>
      )}
      {[
        ...TIMED.map((s) => ({ key: s.cadence, title: s.title, items: quests.filter((q) => q.cadence === s.cadence) })),
        ...[...new Set(quests.filter((q) => q.cadence === "permanent").map((q) => q.category ?? "Always on"))].map((c) => ({
          key: `group-${c}`,
          title: c,
          items: quests.filter((q) => q.cadence === "permanent" && (q.category ?? "Always on") === c),
        })),
        { key: "achievement", title: "Milestones", items: quests.filter((q) => q.cadence === "achievement") },
      ].map((s) => {
        const items = s.items;
        return items.length ? (
          <section key={s.key} className="flex flex-col gap-3">
            <h2 className="text-xl font-bold">{s.title}</h2>
            <div className="grid gap-3 sm:grid-cols-2">
              {items.map((q) => (
                <QuestCard key={q.slug} q={q} />
              ))}
            </div>
          </section>
        ) : null;
      })}
      {!quests.length && <p className="text-cream/60">No quests are live yet. The first hunts open at launch.</p>}
    </>
  );
}

export default function QuestsPage() {
  return (
    <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col gap-6 px-4 py-10">
      <h1 className="text-4xl font-black">Quests</h1>
      <Suspense fallback={<p className="text-cream/60">Loading quests…</p>}>
        <QuestList />
      </Suspense>
    </main>
  );
}
