/** Shared game UI: quest progress cards and badge chips. Placeholder art until the designer's pins arrive. */

const tierStyle = {
  bronze: "from-orange-700 to-orange-400 text-orange-50",
  silver: "from-slate-500 to-slate-200 text-slate-900",
  gold: "from-yellow-600 to-yellow-300 text-yellow-950",
} as const;

export type Tier = keyof typeof tierStyle;

export function BadgePin({ name, tier, size = "md" }: { name: string; tier: Tier; size?: "sm" | "md" }) {
  const dim = size === "sm" ? "h-12 w-12 text-[9px]" : "h-20 w-20 text-[11px]";
  return (
    <figure className="flex w-24 flex-col items-center gap-1 text-center">
      <div
        className={`flex ${dim} items-center justify-center rounded-full bg-gradient-to-br p-1 font-black uppercase leading-tight shadow-lg ring-2 ring-white/20 ${tierStyle[tier]}`}
        aria-hidden
      >
        {name
          .split(" ")
          .map((w) => w[0])
          .join("")
          .slice(0, 3)}
      </div>
      <figcaption className="text-xs text-white/80">{name}</figcaption>
    </figure>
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
  area_name: string | null;
  badge_name: string | null;
  badge_tier: Tier | null;
  reward_title: string | null;
  reward_result: string | null;
  kind: string | null;
  xp?: number | null;
};

const REWARD_NOTE: Record<string, string> = {
  granted: "Reward unlocked: see Your rewards.",
  already_given: "Reward unlocked: see Your rewards.",
  needs_phone: "Check your phone number to unlock the reward.",
  out_of_codes: "Reward codes are on their way. We'll top them up soon.",
  unavailable: "This reward has ended.",
};

export function QuestCard({ q }: { q: QuestCardData }) {
  const target = q.target ?? 1;
  const progress = Math.min(q.progress ?? 0, target);
  const done = Boolean(q.completed_at);
  const unit = q.kind === "counties" ? "counties" : "clubs";
  return (
    <article
      className={`flex flex-col gap-2 rounded-lg border p-4 ${done ? "border-lime-400/60 bg-lime-400/5" : "border-white/10"}`}
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="font-bold">{q.title}</h3>
          {q.description && <p className="text-sm text-white/70">{q.description}</p>}
        </div>
        {q.badge_name && q.badge_tier && <BadgePin name={q.badge_name} tier={q.badge_tier} size="sm" />}
      </div>
      <div
        className="h-2 overflow-hidden rounded-full bg-white/10"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={target}
        aria-valuenow={progress}
        aria-label={`${q.title} progress`}
      >
        <div className="h-full rounded-full bg-lime-400" style={{ width: `${(progress / target) * 100}%` }} />
      </div>
      <p className="flex flex-wrap justify-between gap-2 text-xs text-white/60">
        <span>{done ? "✓ Complete" : `${progress} of ${target} ${unit}`}</span>
        <span>
          {[q.xp ? `+${q.xp} XP` : null, q.reward_title ? `Reward: ${q.reward_title}` : null]
            .filter(Boolean)
            .join(" · ")}
          {q.ends_at &&
            !done &&
            ` · ends ${new Date(new Date(q.ends_at).getTime() - 1000).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "Europe/London" })}`}
        </span>
      </p>
      {done && q.reward_result && REWARD_NOTE[q.reward_result] && (
        <p className="text-xs text-lime-300">{REWARD_NOTE[q.reward_result]}</p>
      )}
    </article>
  );
}
