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

const SECTIONS = [
  { cadence: "monthly", title: "This month's hunts" },
  { cadence: "event", title: "Events" },
  { cadence: "permanent", title: "Always on" },
  { cadence: "achievement", title: "Milestones" },
];

async function QuestList() {
  await connection();
  const [quests, userId] = await Promise.all([getMyQuests(), getUserId()]);
  return (
    <>
      {!userId && (
        <p className="rounded-md bg-white/5 p-4 text-sm">
          <Link href="/sign-in?next=/quests" className="text-lime-300 underline">Sign in</Link> to track your progress. Scan the QR
          stand at any partner club to start collecting.
        </p>
      )}
      {SECTIONS.map((s) => {
        const items = quests.filter((q) => q.cadence === s.cadence);
        return items.length ? (
          <section key={s.cadence} className="flex flex-col gap-3">
            <h2 className="text-xl font-bold">{s.title}</h2>
            <div className="grid gap-3 sm:grid-cols-2">
              {items.map((q) => (
                <QuestCard key={q.slug} q={q} />
              ))}
            </div>
          </section>
        ) : null;
      })}
      {!quests.length && <p className="text-white/60">No quests are live yet. The first hunts open at launch.</p>}
    </>
  );
}

export default function QuestsPage() {
  return (
    <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col gap-6 px-4 py-10">
      <h1 className="text-4xl font-black">Quests</h1>
      <Suspense fallback={<p className="text-white/60">Loading quests…</p>}>
        <QuestList />
      </Suspense>
    </main>
  );
}
