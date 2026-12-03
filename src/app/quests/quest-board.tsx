"use client";

import { useEffect, useRef, useState } from "react";
import { QuestDetail, QuestRow, type QuestCardData } from "@/components/game";

const TIMED: Record<string, string> = { monthly: "This month", event: "Events" };

function groupOf(q: QuestCardData) {
  if (q.cadence && TIMED[q.cadence]) return TIMED[q.cadence];
  if (q.cadence === "achievement") return "Milestones";
  return q.category ?? "Always on";
}

/** Quests as compact rows with group tabs. Started quests first, then a faded "Not started" list. */
export function QuestBoard({ quests }: { quests: QuestCardData[] }) {
  const [tab, setTab] = useState("All");
  const [open, setOpen] = useState<QuestCardData | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const d = dialog.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  const groups = [...new Set(quests.map(groupOf))];
  // Timed hunts lead, milestones close the list.
  const order = (g: string) => (Object.values(TIMED).includes(g) ? 0 : g === "Milestones" ? 2 : 1);
  const tabs = ["All", ...groups.sort((a, b) => order(a) - order(b))];
  const shown = quests.filter((q) => tab === "All" || groupOf(q) === tab);
  const started = shown.filter((q) => q.completed_at || (q.progress ?? 0) > 0);
  // In progress first, completed after.
  started.sort((a, b) => Number(Boolean(a.completed_at)) - Number(Boolean(b.completed_at)));
  const fresh = shown.filter((q) => !q.completed_at && !(q.progress ?? 0));
  const doneCount = quests.filter((q) => q.completed_at).length;

  const grid = "grid grid-cols-[minmax(0,1fr)] gap-3 lg:grid-cols-[repeat(2,minmax(0,1fr))]";
  return (
    <>
      <div className="flex items-baseline justify-between gap-3">
        <p className="font-mono text-sm text-cream/60">
          {doneCount} of {quests.length} complete
        </p>
      </div>
      <nav
        aria-label="Quest groups"
        className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none]"
      >
        {tabs.map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setTab(t)}
            aria-pressed={t === tab}
            className={`min-h-10 flex-none rounded-full border px-4 text-sm font-bold ${
              t === tab
                ? "border-brand-400 bg-brand-400 text-ink-950"
                : "border-cream/15 bg-cream/5 hover:border-cream/40"
            }`}
          >
            {t}
          </button>
        ))}
      </nav>

      {started.length > 0 && (
        <div className={grid}>
          {started.map((q) => (
            <QuestRow key={q.slug} q={q} onOpen={() => setOpen(q)} />
          ))}
        </div>
      )}

      {fresh.length > 0 && (
        <>
          <div className="mt-2 flex items-center gap-3">
            <span className="text-xs font-bold uppercase tracking-[1.5px] text-cream/55">Not started</span>
            <span className="h-px flex-grow bg-cream/10" />
          </div>
          <div className={grid}>
            {fresh.map((q) => (
              <QuestRow key={q.slug} q={q} onOpen={() => setOpen(q)} />
            ))}
          </div>
        </>
      )}

      <dialog
        ref={dialog}
        onClose={() => setOpen(null)}
        onClick={(e) => e.target === e.currentTarget && setOpen(null)}
        className="m-auto w-[min(92vw,420px)] rounded-3xl border-2 border-ink-700 bg-ink-900 p-0 text-cream shadow-[0_6px_0_var(--color-ink-990)] backdrop:bg-ink-990/80"
      >
        {open && (
          <div className="relative flex flex-col gap-5 p-6 pt-10">
            <button
              type="button"
              onClick={() => setOpen(null)}
              aria-label="Close"
              className="absolute right-3 top-3 grid h-10 w-10 place-items-center rounded-full bg-ink-700 text-xl"
            >
              ×
            </button>
            <QuestDetail q={open} />
          </div>
        )}
      </dialog>
    </>
  );
}
