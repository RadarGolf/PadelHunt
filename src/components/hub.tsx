/** Shared player panels for Home and Profile: coins, level bar and the weekly streak strip. */
import type { PlayerSummary } from "@/lib/data/player";

export function Coins({ n }: { n: number }) {
  return (
    <span className="flex items-center gap-1.5 rounded-full bg-ink-990 py-1 pl-1 pr-3 font-mono text-sm">
      <span aria-hidden className="h-5 w-5 rounded-full bg-ball shadow-[inset_0_-2px_0_#9db022]" />
      {n.toLocaleString("en-GB")}
      <span className="sr-only"> coins</span>
    </span>
  );
}

export function LevelBar({ p, note = true }: { p: PlayerSummary; note?: boolean }) {
  return (
    <div className="flex flex-grow flex-col gap-1.5">
      <div className="flex items-baseline justify-between font-display">
        <span className="text-lg text-ball">LEVEL {p.level}</span>
        <span className="text-sm">
          {p.xp.toLocaleString("en-GB")}
          {p.next.xp != null && ` / ${p.next.xp.toLocaleString("en-GB")}`} XP
        </span>
      </div>
      <div
        className="h-3 rounded-full bg-ink-990"
        role="progressbar"
        aria-label="XP to next level"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={p.bar}
      >
        <div
          className="h-3 rounded-full bg-gradient-to-b from-[#eaff70] to-[#b8cc1e]"
          style={{ width: `${p.bar}%` }}
        />
      </div>
      {note && (
        <p className="text-xs text-cream/60">
          {p.next.xp != null
            ? `${(p.next.xp - p.xp).toLocaleString("en-GB")} XP to level ${p.next.level}${p.next.coins ? `, which pays ${p.next.coins} coins` : ""}.`
            : "Top level!"}{" "}
          Collect new clubs, visit again and finish quests to earn XP.
        </p>
      )}
    </div>
  );
}

export function StreakStrip({ p }: { p: PlayerSummary }) {
  return (
    <section className="panel flex items-center gap-3 p-3" aria-label="Weekly streak">
      <div className="flex-none border-r-2 border-dashed border-ink-700 pr-3 text-center font-display text-brand-400">
        <div className="text-3xl leading-none">{p.streak}</div>
        <div className="text-[11px]">WEEK{p.streak === 1 ? "" : "S"}</div>
      </div>
      <ol className="grid flex-grow grid-cols-6 gap-1.5 text-center font-mono text-[10px]">
        {p.weeks.map((w) => (
          <li key={w.week} className="flex flex-col gap-1">
            <span className={w.current ? "text-ball" : "text-cream/55"}>
              {w.current
                ? "THIS"
                : new Date(`${w.week}T12:00:00Z`)
                    .toLocaleDateString("en-GB", { day: "numeric", month: "short" })
                    .toUpperCase()}
            </span>
            <span
              aria-label={w.scanned ? "scanned" : "no scan"}
              className={`h-7 rounded-lg ${w.scanned ? "bg-brand-400" : w.current ? "border-2 border-ball" : "border-2 border-ink-700"}`}
            />
          </li>
        ))}
      </ol>
    </section>
  );
}
