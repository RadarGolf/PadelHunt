import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { ActionForm } from "@/components/action-form";
import { completionCounts } from "@/lib/admin-quests";
import { requireStaff } from "@/lib/auth";
import { QUEST_CADENCES, questStatus, type QuestStatus } from "@/lib/quest-form";
import { createClient } from "@/lib/supabase/server";
import { createStarterQuests, saveBadge, setQuestPublished } from "./actions";

const input = "rounded-md border border-white/20 bg-white/5 px-3 py-2 text-sm";
const pill: Record<QuestStatus, string> = {
  live: "bg-lime-400 text-black",
  scheduled: "bg-sky-400/20 text-sky-200",
  draft: "border border-white/20 text-white/60",
  ended: "bg-white/10 text-white/40",
};
const tierColour = { bronze: "text-orange-300", silver: "text-slate-200", gold: "text-yellow-300" } as const;

async function Quests() {
  await requireStaff(["editor"]);
  await connection();
  const supabase = await createClient();
  const [{ data: quests }, { data: badges }, done] = await Promise.all([
    supabase
      .from("quests")
      .select("id, slug, title, kind, cadence, target, published, starts_at, ends_at, pro_only, sort_order, badges ( name ), rewards ( title )")
      .order("sort_order")
      .order("title"),
    supabase.from("badges").select("id, name, tier, description").order("name"),
    completionCounts(),
  ]);
  const now = new Date();
  const groups = Object.entries(QUEST_CADENCES).map(([cadence, label]) => ({
    label,
    items: (quests ?? []).filter((q) => q.cadence === cadence),
  }));

  return (
    <>
      <div className="flex flex-wrap items-center gap-3">
        <Link href="/admin/quests/new" className="rounded-md bg-lime-400 px-4 py-2 text-sm font-semibold text-black">
          New quest
        </Link>
        <ActionForm action={createStarterQuests} submit="Create starter quests" pendingLabel="Creating…" className="flex items-center gap-3">
          <span className="text-sm text-white/60">Adds anything missing: milestones, Chappers Quest clubs, city and county drafts.</span>
        </ActionForm>
      </div>

      {groups.map((g) =>
        g.items.length ? (
          <section key={g.label} className="flex flex-col gap-2">
            <h2 className="text-lg font-semibold">{g.label}</h2>
            <ul className="flex flex-col divide-y divide-white/5 rounded-lg border border-white/10">
              {g.items.map((q) => {
                const status = questStatus(q, now);
                return (
                  <li key={q.id} className="flex flex-wrap items-center gap-3 p-3">
                    <span className={`rounded-full px-2 py-0.5 text-xs ${pill[status]}`}>{status}</span>
                    <Link href={`/admin/quests/${q.id}`} className="font-semibold hover:underline">
                      {q.title}
                    </Link>
                    <span className="text-xs text-white/50">
                      target {q.target}
                      {q.badges?.name && ` · badge: ${q.badges.name}`}
                      {q.rewards?.title && ` · reward: ${q.rewards.title}`}
                      {q.pro_only && " · Pro"}
                    </span>
                    <span className="ml-auto text-sm text-white/60">{done.get(q.id) ?? 0} finished</span>
                    <form action={setQuestPublished}>
                      <input type="hidden" name="id" value={q.id} />
                      <button name="published" value={q.published ? "off" : "on"} className="rounded-md border border-white/20 px-2 py-1 text-xs">
                        {q.published ? "Unpublish" : "Publish"}
                      </button>
                    </form>
                  </li>
                );
              })}
            </ul>
          </section>
        ) : null,
      )}

      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold">Badges</h2>
        <p className="text-sm text-white/60">Artwork comes from the designer later. Until then, players see the tier colour and name.</p>
        <ul className="flex flex-wrap gap-2">
          {(badges ?? []).map((b) => (
            <li key={b.id} title={b.description ?? ""} className={`rounded-full border border-white/15 px-3 py-1 text-sm ${tierColour[b.tier]}`}>
              {b.name}
            </li>
          ))}
        </ul>
        <ActionForm action={saveBadge} submit="Add badge" className="flex max-w-2xl flex-wrap items-end gap-2">
          <input name="name" required maxLength={60} placeholder="Badge name" aria-label="Badge name" className={input} />
          <select name="tier" aria-label="Tier" className={`${input} bg-neutral-900`}>
            <option value="bronze">Bronze</option>
            <option value="silver">Silver</option>
            <option value="gold">Gold</option>
          </select>
          <input name="description" maxLength={300} placeholder="What it's for (optional)" aria-label="Badge description" className={`${input} min-w-60 flex-1`} />
        </ActionForm>
      </section>
    </>
  );
}

export default function AdminQuestsPage() {
  return (
    <section className="flex flex-col gap-6">
      <h1 className="text-2xl font-bold">Quests &amp; badges</h1>
      <Suspense fallback={<p className="text-white/60">Loading quests…</p>}>
        <Quests />
      </Suspense>
    </section>
  );
}
