/** Shared game UI: quest progress cards and badge chips. Placeholder art until the designer's pins arrive. */
import { ruleNeeds, ruleUnit, type QuestRule } from "@/lib/quest-rules";

const PIN = {
  bronze:
    "bg-[radial-gradient(circle_at_35%_28%,#f6c79a,#c77b3f_55%,#7e4520)] shadow-[inset_0_-4px_0_rgba(0,0,0,0.25),0_0_0_3px_rgba(199,123,63,0.35)]",
  silver:
    "bg-[radial-gradient(circle_at_35%_28%,#ffffff,#b9c2ce_55%,#6e7886)] shadow-[inset_0_-4px_0_rgba(0,0,0,0.25),0_0_0_3px_rgba(185,194,206,0.35)]",
  gold: "bg-[radial-gradient(circle_at_35%_28%,#fff3b0,#f2be2a_55%,#a87708)] shadow-[inset_0_-4px_0_rgba(0,0,0,0.25),0_0_0_3px_rgba(242,190,42,0.45)]",
  none: "bg-[radial-gradient(circle_at_35%_28%,#5a6485,#2b3456_70%)] shadow-[inset_0_-4px_0_rgba(0,0,0,0.3),0_0_0_3px_rgba(244,239,225,0.08)]",
  locked:
    "bg-[radial-gradient(circle_at_35%_30%,#4a5372,#232b45_70%)] shadow-[inset_0_-3px_0_rgba(0,0,0,0.35)]",
} as const;

export type Tier = "bronze" | "silver" | "gold";
export const TIERS: Tier[] = ["bronze", "silver", "gold"];
export type PinLook = keyof typeof PIN;

export const RING: Record<PinLook, string> = {
  bronze: "#e3965a",
  silver: "#dde3ec",
  gold: "#ffd24a",
  none: "#ff5f1f",
  locked: "#ff5f1f",
};

export function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w[0])
    .join("")
    .slice(0, 3)
    .toUpperCase();
}

const PIN_SIZE = {
  sm: "h-12 w-12 text-[13px]",
  md: "h-14 w-14 text-[15px]",
  lg: "h-20 w-20 text-xl",
  xl: "h-32 w-32 text-4xl",
};

/** A metal pin: bronze, silver or gold once earned, dark while in progress, faded while locked. */
export function MetalPin({
  name,
  look,
  size = "md",
}: {
  name: string;
  look: PinLook;
  size?: keyof typeof PIN_SIZE;
}) {
  return (
    <span
      aria-hidden
      className={`grid flex-none place-items-center rounded-full font-display ${PIN_SIZE[size]} ${PIN[look]} ${
        look === "none" || look === "locked"
          ? "text-cream/40"
          : "text-ink-950/75 [text-shadow:0_1px_0_rgba(255,255,255,0.45)]"
      }`}
    >
      {initials(name)}
    </span>
  );
}

export function BadgePin({ name, tier, size = "md" }: { name: string; tier: Tier; size?: "sm" | "md" }) {
  return (
    <figure className="flex w-24 flex-col items-center gap-1.5 text-center">
      <MetalPin name={name} look={tier} size={size === "sm" ? "sm" : "lg"} />
      <figcaption className="text-xs font-bold leading-tight text-cream/90">{name}</figcaption>
      <span className="font-mono text-[10px] uppercase text-cream/50">{tier}</span>
    </figure>
  );
}

/** Progress ring, 0 to 100. */
export function Ring({ pct, color, size = 44 }: { pct: number; color: string; size?: number }) {
  const p = Math.max(0, Math.min(100, Math.round(pct)));
  return (
    <span className="relative flex-none" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox="0 0 40 40" role="img" aria-label={`${p} percent done`}>
        <circle cx="20" cy="20" r="16" fill="none" stroke="rgba(244,239,225,0.12)" strokeWidth="4" />
        {p > 0 && (
          <circle
            cx="20"
            cy="20"
            r="16"
            fill="none"
            stroke={color}
            strokeWidth="4"
            strokeLinecap="round"
            strokeDasharray={`${(p * 1.005).toFixed(1)} 100.5`}
            transform="rotate(-90 20 20)"
          />
        )}
      </svg>
      <span className="absolute inset-0 grid place-items-center font-mono text-[10px]">{p}%</span>
    </span>
  );
}

export type QuestCardData = {
  slug: string | null;
  title: string | null;
  description: string | null;
  target: number | null;
  progress: number | null;
  completed_at: string | null;
  ends_at: string | null;
  goal?: number | null;
  badge_name: string | null;
  badge_tier: Tier | null;
  reward_title: string | null;
  reward_result: string | null;
  rule?: unknown;
  category?: string | null;
  cadence?: string | null;
  tier_targets?: number[] | null;
  tier?: Tier | null;
  xp?: number | null;
  coins?: number | null;
};

const NEEDS: Record<string, string> = {
  home_club: "Uses your home club",
  home_town: "Uses your home town",
  friends: "Play with friends",
};

const REWARD_NOTE: Record<string, string> = {
  granted: "Reward unlocked: find the code in Profile, Rewards.",
  already_given: "Reward unlocked: find the code in Profile, Rewards.",
  needs_phone: "Check your phone number to unlock the reward.",
  out_of_codes: "Reward codes are on their way. We'll top them up soon.",
  unavailable: "This reward has ended.",
};

/** One step's share of a tiered quest's XP or coins (matches quest_step_share in the database). */
export function stepShare(total: number | null | undefined, step: number) {
  const t = total ?? 0;
  return Math.floor((t * step) / 3) - Math.floor((t * (step - 1)) / 3);
}

/** Everything a quest row or pop-up shows, worked out once. */
export function questView(q: QuestCardData) {
  const rule = (q.rule ?? null) as QuestRule | null;
  const everyClub = rule?.goal === "all";
  const target = q.goal ?? (everyClub ? null : (q.target ?? 1));
  const progress = Math.min(q.progress ?? 0, target ?? 0);
  const done = Boolean(q.completed_at);
  const started = done || (q.progress ?? 0) > 0;
  // Tiered quests: steps reached, and the ring shows the way to the next step.
  const steps = q.tier_targets?.length === 3 ? q.tier_targets : null;
  const reached = steps ? (done ? 3 : steps.filter((t) => (q.progress ?? 0) >= t).length) : 0;
  const nextAt = steps && reached < 3 ? steps[reached] : null;
  const pct = done ? 100 : nextAt ? (progress / nextAt) * 100 : target ? (progress / target) * 100 : 0;
  const tier: Tier | null = steps ? (q.tier ?? (reached ? TIERS[reached - 1] : null)) : null;
  const look: PinLook = steps
    ? (tier ?? (started ? "none" : "locked"))
    : done
      ? (q.badge_tier ?? "bronze")
      : started
        ? "none"
        : "locked";
  const unit = ruleUnit(rule, target ?? 2);
  const needs = ruleNeeds(rule);
  const step = done
    ? "DONE"
    : steps
      ? `${reached} / 3`
      : target == null
        ? `${q.progress ?? 0} / all`
        : `${progress} / ${target}`;
  const ends =
    q.ends_at && !done
      ? new Date(new Date(q.ends_at).getTime() - 1000).toLocaleDateString("en-GB", {
          day: "numeric",
          month: "short",
          timeZone: "Europe/London",
        })
      : null;
  const pays = [q.xp ? `+${q.xp} XP` : null, q.coins ? `+${q.coins} coins` : null, q.reward_title].filter(
    (x): x is string => Boolean(x),
  );
  return {
    steps,
    reached,
    nextAt,
    tier,
    target,
    progress,
    done,
    started,
    pct,
    look,
    unit,
    needs,
    step,
    ends,
    pays,
    rewardNote: done && q.reward_result ? REWARD_NOTE[q.reward_result] : null,
  };
}

/** A compact quest row: pin, name, one line of description, step and a progress ring. */
export function QuestRow({ q, onOpen }: { q: QuestCardData; onOpen?: () => void }) {
  const v = questView(q);
  const name = q.title ?? "Quest";
  const body = (
    <>
      <MetalPin name={q.badge_name ?? name} look={v.look} />
      <span className="flex min-w-0 flex-grow flex-col gap-0.5 text-left">
        <span className={`font-bold ${v.started ? "" : "text-cream/80"}`}>{name}</span>
        <span className="truncate text-[13px] text-cream/60">
          {v.started && <span className="font-mono text-cream/80 sm:hidden">{v.step} · </span>}
          {v.ends ? `Ends ${v.ends} · ` : ""}
          {q.description}
        </span>
      </span>
      {v.started ? (
        <>
          <span className="hidden flex-none flex-col items-end gap-0.5 border-r border-cream/10 pr-3.5 font-mono sm:flex">
            <span className="text-[10px] tracking-widest text-cream/55">
              {v.done ? (v.steps ? "MAXED" : "COMPLETE") : v.steps ? "TIER" : "PROGRESS"}
            </span>
            <span className="text-sm font-medium">{v.step}</span>
          </span>
          <Ring pct={v.pct} color={RING[v.look]} />
        </>
      ) : (
        <span className="flex-none font-mono text-[13px] text-cream/55">{v.step}</span>
      )}
    </>
  );
  const cls = `flex w-full items-center gap-3 sm:gap-4 rounded-2xl border py-3 pl-3 pr-4 ${
    v.started
      ? "border-cream/10 bg-cream/5"
      : "border-cream/5 bg-[repeating-linear-gradient(135deg,rgba(244,239,225,0.03)_0_10px,rgba(244,239,225,0.015)_10px_20px)]"
  }`;
  return onOpen ? (
    <button
      type="button"
      onClick={onOpen}
      className={`${cls} cursor-pointer transition hover:border-brand-400/60`}
    >
      {body}
    </button>
  ) : (
    <article className={cls}>{body}</article>
  );
}

/** The full quest: big pin, what counts, progress and what it pays. Used in the quest pop-up. */
export function QuestDetail({ q }: { q: QuestCardData }) {
  const v = questView(q);
  const name = q.title ?? "Quest";
  return (
    <div className="flex flex-col items-center gap-4 text-center">
      <MetalPin name={q.badge_name ?? name} look={v.look} size="xl" />
      <div className="flex flex-col gap-1">
        <h2 className="font-display text-2xl">{name}</h2>
        {q.badge_name && q.badge_name !== name && (
          <p className="font-mono text-xs uppercase tracking-widest text-cream/55">
            {q.badge_name} · {v.steps ? (v.tier ?? "no") : (q.badge_tier ?? "bronze")} pin
          </p>
        )}
      </div>
      {q.description && <p className="text-cream/80">{q.description}</p>}
      {v.steps && (
        <ol className="grid w-full grid-cols-3 gap-2" aria-label="Steps">
          {TIERS.map((t, i) => (
            <li
              key={t}
              className={`flex flex-col items-center gap-1 rounded-2xl border p-2 ${
                i < v.reached ? "border-cream/15 bg-cream/5" : "border-cream/5"
              }`}
            >
              <MetalPin name={q.badge_name ?? name} look={i < v.reached ? t : "locked"} size="sm" />
              <span className="font-display text-[11px] uppercase">{t}</span>
              <span className="font-mono text-[11px] text-cream/70">
                {v.steps![i]} {ruleUnit((q.rule ?? null) as QuestRule | null, v.steps![i])}
              </span>
              {(stepShare(q.xp, i + 1) > 0 || stepShare(q.coins, i + 1) > 0) && (
                <span className="font-mono text-[10px] text-ball">
                  {[
                    stepShare(q.xp, i + 1) && `+${stepShare(q.xp, i + 1)} XP`,
                    stepShare(q.coins, i + 1) && `+${stepShare(q.coins, i + 1)} coins`,
                  ]
                    .filter(Boolean)
                    .join(" ")}
                </span>
              )}
            </li>
          ))}
        </ol>
      )}
      <div className="flex w-full flex-col gap-2">
        <div
          className="h-3 overflow-hidden rounded-full bg-ink-990"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(v.pct)}
          aria-label={`${name} progress`}
        >
          <div
            className="h-full rounded-full bg-gradient-to-b from-[#eaff70] to-[#b8cc1e]"
            style={{ width: `${v.pct}%` }}
          />
        </div>
        <p className="font-mono text-sm">
          {v.done
            ? "Complete"
            : v.nextAt
              ? `${v.progress} of ${v.nextAt} ${ruleUnit((q.rule ?? null) as QuestRule | null, v.nextAt)} for ${TIERS[v.reached]}`
              : v.target == null
                ? "Every partner club counts. Scan one to see how many."
                : `${v.progress} of ${v.target} ${v.unit}`}
        </p>
        {!v.done && v.needs && <p className="text-xs text-cream/55">{NEEDS[v.needs]}</p>}
        {v.ends && <p className="text-xs text-cream/55">Ends {v.ends}</p>}
      </div>
      {v.pays.length > 0 && (
        <ul className="flex flex-wrap justify-center gap-2">
          {v.pays.map((p) => (
            <li key={p} className="rounded-full bg-ink-990 px-3 py-1 font-mono text-xs text-ball">
              {p}
            </li>
          ))}
        </ul>
      )}
      {v.rewardNote && <p className="text-sm text-brand-300">{v.rewardNote}</p>}
    </div>
  );
}

/** Kept for pages not yet moved to rows. */
export const QuestCard = QuestRow;
