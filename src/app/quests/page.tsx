import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { getUserId } from "@/lib/auth";
import { getMyQuests } from "@/lib/data/quests";
import { QuestBoard } from "./quest-board";

export const metadata = {
  title: "Quests",
  description: "Padel hunts across the UK: collect clubs, earn badges and unlock rewards from partner shops.",
};

async function QuestList() {
  await connection();
  const [quests, userId] = await Promise.all([getMyQuests(), getUserId()]);
  return (
    <>
      {!userId && (
        <p className="panel p-4 text-sm">
          <Link href="/sign-in?next=/quests" className="text-brand-300 underline">
            Sign in
          </Link>{" "}
          to track your progress. Scan the QR stand at any partner club to start collecting.
        </p>
      )}
      {quests.length > 0 && <QuestBoard quests={quests} />}
      {!quests.length && (
        <p className="text-cream/60">No quests are live yet. The first hunts open at launch.</p>
      )}
    </>
  );
}

export default function QuestsPage() {
  return (
    <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-5 px-4 py-10">
      <h1 className="text-4xl font-black">Quests</h1>
      <Suspense fallback={<p className="text-cream/60">Loading quests…</p>}>
        <QuestList />
      </Suspense>
    </main>
  );
}
