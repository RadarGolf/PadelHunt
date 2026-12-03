/** Shared game UI: quest progress cards and badge chips. Placeholder art until the designer's pins arrive. */
import { ruleNeeds, ruleUnit, type QuestRule } from "@/lib/quest-rules";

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
      <figcaption className="text-xs text-cream/80">{name}</figcaption>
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
  goal?: number | null;
  badge_name: string | null;
  badge_tier: Tier | null;
  reward_title: string | null;
  reward_result: string | null;
  rule?: unknown;
  xp?: number | null;
  coins?: number | null;
};

const NEEDS: Record<string, string> = {
  home_club: "Uses your home club",
  home_town: "Uses your home town",
  friends: "Play with friends",
};

const REWARD_NOTE: Record<string, string> = {
  granted: "Reward unlocked: see Your rewards.",
  already_given: "Reward unlocked: see Your rewards.",
  needs_phone: "Check your phone number to unlock the reward.",
  out_of_codes: "Reward codes are on their way. We'll top them up soon.",
  unavailable: "This reward has ended.",
};

export function QuestCard({ q }: { q: QuestCardData }) {
  const rule = (q.rule ?? null) as QuestRule | null;
  const everyClub = rule?.goal === "all";
  const target = q.goal ?? (everyClub ? null : (q.target ?? 1));
  const progress = Math.min(q.progress ?? 0, target ?? 0);
  const done = Boolean(q.completed_at);
  const unit = ruleUnit(rule, target ?? 2);
  const needs = ruleNeeds(rule);
  return (
    <article
      className={`flex flex-col gap-2 rounded-lg border p-4 ${done ? "border-brand-400/60 bg-brand-400/5" : "border-cream/10"}`}
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="font-bold">{q.title}</h3>
          {q.description && <p className="text-sm text-cream/70">{q.description}</p>}
        </div>
        {q.badge_name && q.badge_tier && <BadgePin name={q.badge_name} tier={q.badge_tier} size="sm" />}
      </div>
      <div
        className="h-2 overflow-hidden rounded-full bg-cream/10"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={target ?? 1}
        aria-valuenow={done ? (target ?? 1) : progress}
        aria-label={`${q.title} progress`}
      >
        <div
          className="h-full rounded-full bg-brand-400 btn-chunky"
          style={{ width: `${done ? 100 : target ? (progress / target) * 100 : 0}%` }}
        />
      </div>
      <p className="flex flex-wrap justify-between gap-2 text-xs text-cream/60">
        <span>
          {done
            ? "✓ Complete"
            : target == null
              ? "Every partner club counts. Scan one to see how many."
              : `${progress} of ${target} ${unit}`}
          {!done && needs && <span className="text-cream/40"> · {NEEDS[needs]}</span>}
        </span>
        <span>
          {[
            q.xp ? `+${q.xp} XP` : null,
            q.coins ? `+${q.coins} coins` : null,
            q.reward_title ? `Reward: ${q.reward_title}` : null,
          ]
            .filter(Boolean)
            .join(" · ")}
          {q.ends_at &&
            !done &&
            ` · ends ${new Date(new Date(q.ends_at).getTime() - 1000).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "Europe/London" })}`}
        </span>
      </p>
      {done && q.reward_result && REWARD_NOTE[q.reward_result] && (
        <p className="text-xs text-brand-300">{REWARD_NOTE[q.reward_result]}</p>
      )}
    </article>
  );
}
