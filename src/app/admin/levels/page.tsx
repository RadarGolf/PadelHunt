import Link from "next/link";
import { Suspense } from "react";
import { ActionForm } from "@/components/action-form";
import { requireStaff } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { saveLevels } from "./actions";

const input = "w-full rounded-md border border-cream/20 bg-cream/5 px-2 py-1 text-sm";
const XP_KEYS = ["xp.new_club", "xp.repeat_visit", "xp.quest_default"];

async function Levels() {
  const { roles } = await requireStaff(["editor"]);
  const supabase = await createClient();
  const [{ data: levels }, { data: settings }, { data: spread }] = await Promise.all([
    supabase.from("levels").select("level, xp_required, coins, title").order("level"),
    supabase.from("settings").select("key, value, description").in("key", XP_KEYS),
    supabase.from("player_progress").select("level"),
  ]);
  const players = new Map<number, number>();
  for (const p of spread ?? []) players.set(p.level, (players.get(p.level) ?? 0) + 1);
  const rows = [...(levels ?? []), ...Array.from({ length: 3 }, () => null)];
  const totalCoins = (levels ?? []).reduce((n, l) => n + l.coins, 0);

  return (
    <>
      <section className="flex flex-col gap-2 rounded-lg border border-cream/10 p-4">
        <h2 className="font-semibold">How players earn XP</h2>
        <ul className="text-sm text-cream/80">
          {XP_KEYS.map((k) => {
            const s = settings?.find((x) => x.key === k);
            return (
              <li key={k}>
                <span className="font-mono text-brand-300">{String(s?.value ?? "?")} XP</span> ·{" "}
                {s?.description ?? k}
              </li>
            );
          })}
        </ul>
        <p className="text-xs text-cream/50">
          Change these in{" "}
          <Link href="/admin/settings" className="underline">
            Settings
          </Link>
          {roles.includes("admin") ? "" : " (admins only)"}. Each quest can also set its own XP in the quest
          builder. New numbers apply to scans and quests from now on.
        </p>
      </section>

      <ActionForm action={saveLevels} submit="Save levels" className="flex flex-col gap-3">
        <p className="text-sm text-cream/60">
          Coins are paid once per level, the first time a player reaches it. Clear a row&apos;s XP to remove
          that level; use the empty rows at the bottom to add more. {levels?.length ?? 0} levels,{" "}
          {totalCoins.toLocaleString("en-GB")} coins in total.
        </p>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[520px] text-left text-sm">
            <thead className="text-cream/50">
              <tr>
                <th className="py-2 pr-3 font-medium">Level</th>
                <th className="py-2 pr-3 font-medium">XP needed</th>
                <th className="py-2 pr-3 font-medium">Coins for reaching it</th>
                <th className="py-2 pr-3 font-medium">Name (optional)</th>
                <th className="py-2 pr-3 font-medium">Players here</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((l, i) => {
                const n = i + 1;
                return (
                  <tr key={n} className="border-t border-cream/5">
                    <td className="py-1 pr-3 font-bold">
                      {l ? l.level : <span className="text-cream/40">new</span>}
                    </td>
                    <td className="py-1 pr-3">
                      <input
                        name={`xp_${n}`}
                        type="number"
                        min={0}
                        defaultValue={l?.xp_required ?? ""}
                        readOnly={l?.level === 1}
                        aria-label={`XP for row ${n}`}
                        className={input}
                      />
                    </td>
                    <td className="py-1 pr-3">
                      <input
                        name={`coins_${n}`}
                        type="number"
                        min={0}
                        defaultValue={l?.level === 1 ? 0 : (l?.coins ?? "")}
                        readOnly={l?.level === 1}
                        aria-label={`Coins for row ${n}`}
                        className={input}
                      />
                    </td>
                    <td className="py-1 pr-3">
                      <input
                        name={`title_${n}`}
                        maxLength={40}
                        defaultValue={l?.title ?? ""}
                        aria-label={`Name for row ${n}`}
                        className={input}
                      />
                    </td>
                    <td className="py-1 pr-3 tabular-nums text-cream/60">
                      {l ? (players.get(l.level) ?? 0) : ""}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </ActionForm>
    </>
  );
}

export default function LevelsPage() {
  return (
    <section className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-bold">Levels and XP</h1>
        <p className="text-cream/60">
          Players level up with XP from scans and quests. Each level pays coins, which unlock discounts on the
          Rewards page (and character outfits later). These numbers are starting guesses: tune them as you see
          how fast people level.
        </p>
      </div>
      <Suspense fallback={<p className="text-cream/60">Loading levels…</p>}>
        <Levels />
      </Suspense>
    </section>
  );
}
