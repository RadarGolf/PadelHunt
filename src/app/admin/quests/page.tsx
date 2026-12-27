import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { ActionForm } from "@/components/action-form";
import { completionCounts } from "@/lib/admin-quests";
import { requireStaff } from "@/lib/auth";
import { questStatus, type QuestStatus } from "@/lib/quest-form";
import { describeRule, type QuestRule } from "@/lib/quest-rules";
import { createClient } from "@/lib/supabase/server";
import { createStarterQuests, saveBadge, setNeighbours, setQuestPublished, suggestNeighbours } from "./actions";

const input = "rounded-md border border-cream/20 bg-cream/5 px-3 py-2 text-sm";
const pill: Record<QuestStatus, string> = {
  live: "bg-brand-400 btn-chunky text-ink-950",
  scheduled: "bg-sky-400/20 text-sky-200",
  draft: "border border-cream/20 text-cream/60",
  ended: "bg-cream/10 text-cream/40",
};
const tierColour = { bronze: "text-orange-300", silver: "text-slate-200", gold: "text-yellow-300" } as const;

async function Quests() {
  await requireStaff(["editor"]);
  await connection();
  const supabase = await createClient();
  const [{ data: quests }, { data: badges }, done, { data: neighbours }, { data: counties }] = await Promise.all([
    supabase
      .from("quests")
      .select(
        "id, slug, title, category, audience, rule, cadence, target, xp, coins, published, starts_at, ends_at, pro_only, sort_order, badges ( name ), rewards ( title )",
      )
      .order("sort_order")
      .order("title"),
    supabase.from("badges").select("id, name, tier, description").order("name"),
    completionCounts(),
    supabase.from("area_neighbours").select("area_id, neighbour_id"),
    supabase.from("areas").select("id, name").eq("kind", "county").order("name"),
  ]);
  const now = new Date();
  const labels = [...new Set((quests ?? []).map((q) => q.category ?? "Other"))];
  const groups = labels.map((label) => ({
    label,
    items: (quests ?? []).filter((q) => (q.category ?? "Other") === label),
  }));
  const countyName = new Map((counties ?? []).map((c) => [c.id, c.name]));
  const pairs = (neighbours ?? [])
    .filter((n) => n.area_id < n.neighbour_id)
    .map((n) => ({ a: n.area_id, b: n.neighbour_id, label: `${countyName.get(n.area_id)} – ${countyName.get(n.neighbour_id)}` }))
    .sort((x, y) => x.label.localeCompare(y.label));

  return (
    <>
      <div className="flex flex-wrap items-center gap-3">
        <Link href="/admin/quests/new" className="rounded-md bg-brand-400 btn-chunky px-4 py-2 text-sm font-semibold text-ink-950">
          New quest
        </Link>
        <ActionForm action={createStarterQuests} submit="Create starter quests" pendingLabel="Creating…" className="flex items-center gap-3">
          <span className="text-sm text-cream/60">
            Adds anything missing: the 57 base quests, milestones, Chappers Quest clubs, city and county drafts. Never changes
            quests you&apos;ve edited.
          </span>
        </ActionForm>
      </div>

      {groups.map((g) =>
        g.items.length ? (
          <section key={g.label} className="flex flex-col gap-2">
            <h2 className="text-lg font-semibold">{g.label}</h2>
            <ul className="flex flex-col divide-y divide-cream/5 rounded-lg border border-cream/10">
              {g.items.map((q) => {
                const status = questStatus(q, now);
                return (
                  <li key={q.id} className="flex flex-wrap items-center gap-3 p-3">
                    <span className={`rounded-full px-2 py-0.5 text-xs ${pill[status]}`}>{status}</span>
                    <Link href={`/admin/quests/${q.id}`} className="font-semibold hover:underline">
                      {q.title}
                    </Link>
                    <span className="text-xs text-cream/50">
                      {q.rule && (q.rule as QuestRule).goal === "all" ? "every club" : `target ${q.target}`}
                      {q.xp != null && ` · ${q.xp} XP`}
                      {q.coins ? ` · ${q.coins} coins` : ""}
                      {q.rewards?.title && ` · discount: ${q.rewards.title}`}
                      {q.audience === "crew" && " · Crew Quest"}
                      {q.pro_only && " · Pro"}
                    </span>
                    <span className="basis-full text-xs text-cream/40">{describeRule((q.rule ?? {}) as QuestRule)}</span>
                    <span className="ml-auto text-sm text-cream/60">{done.get(q.id) ?? 0} finished</span>
                    <form action={setQuestPublished}>
                      <input type="hidden" name="id" value={q.id} />
                      <button name="published" value={q.published ? "off" : "on"} className="rounded-md border border-cream/20 px-2 py-1 text-xs">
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
        <h2 className="text-lg font-semibold">County neighbours</h2>
        <p className="text-sm text-cream/60">
          Used by quests like Over the Fence. Worked out from clubs close to each other across county lines, so check
          the list and fix any that look wrong.
        </p>
        <ActionForm action={suggestNeighbours} submit="Work out from club locations" pendingLabel="Working out…" className="flex flex-wrap items-end gap-2">
          <label className="flex flex-col gap-1 text-sm">
            Clubs within (miles)
            <input name="miles" type="number" min={1} max={50} defaultValue={12} className={`${input} w-24`} />
          </label>
        </ActionForm>
        <details>
          <summary className="cursor-pointer text-sm">{pairs.length} neighbour pairs</summary>
          <ul className="mt-2 flex flex-col gap-1 text-sm">
            {pairs.map((p) => (
              <li key={`${p.a}-${p.b}`} className="flex items-center gap-3">
                {p.label}
                <ActionForm action={setNeighbours} submit="Remove" pendingLabel="Removing…" className="flex items-center gap-2">
                  <input type="hidden" name="a" value={p.a} />
                  <input type="hidden" name="b" value={p.b} />
                  <input type="hidden" name="remove" value="1" />
                </ActionForm>
              </li>
            ))}
          </ul>
        </details>
        <ActionForm action={setNeighbours} submit="Add neighbours" className="flex flex-wrap items-end gap-2">
          {(["a", "b"] as const).map((k) => (
            <select key={k} name={k} required aria-label={k === "a" ? "First county" : "Second county"} className={`${input} bg-ink-900`}>
              <option value="">Pick a county</option>
              {(counties ?? []).map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          ))}
        </ActionForm>
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold">Badges</h2>
        <p className="text-sm text-cream/60">Artwork comes from the designer later. Until then, players see the tier colour and name.</p>
        <ul className="flex flex-wrap gap-2">
          {(badges ?? []).map((b) => (
            <li key={b.id} title={b.description ?? ""} className={`rounded-full border border-cream/15 px-3 py-1 text-sm ${tierColour[b.tier]}`}>
              {b.name}
            </li>
          ))}
        </ul>
        <ActionForm action={saveBadge} submit="Add badge" className="flex max-w-2xl flex-wrap items-end gap-2">
          <input name="name" required maxLength={60} placeholder="Badge name" aria-label="Badge name" className={input} />
          <select name="tier" aria-label="Tier" className={`${input} bg-ink-900`}>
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
      <Suspense fallback={<p className="text-cream/60">Loading quests…</p>}>
        <Quests />
      </Suspense>
    </section>
  );
}
