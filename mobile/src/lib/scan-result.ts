/** What record_scan() returns. Kept in one place so the scan screen and tests agree. */
export type CompletedQuest = {
  /** Quest slug, picks the quest's coin art (older servers may not send it). */
  slug?: string;
  title: string;
  cadence: string;
  badge: string | null;
  badge_tier: "bronze" | "silver" | "gold" | null;
  reward: string | null;
  reward_result: string | null;
};

/** A tiered quest step (Bronze or Silver) reached by this scan. */
export type QuestStep = { slug?: string; title: string; badge: string | null; tier: "bronze" | "silver" | "gold" };

/** A prize this scan won: a code for Hunter Pro players, held (locked) for free players. */
export type ScanPrize = {
  state: "code" | "held";
  title: string;
  retailer: string | null;
  code?: string | null;
  expires_at?: string | null;
  hold_until?: string | null;
  level?: number | null;
  value_pence?: number | null;
};

export type ScanResult =
  | {
      result: "collected" | "visited";
      club: string;
      collection_count: number;
      perk: { title: string; details: string | null } | null;
      flagged: boolean;
      completed?: CompletedQuest[];
      steps?: QuestStep[];
      xp?: number;
      level?: number | null;
      level_up?: number | null;
      coins?: number;
      pro?: boolean;
      prizes?: ScanPrize[];
    }
  | { result: "already_today"; club: string }
  | {
      result: "needs_staff";
      club: string;
      reason: "no_location" | "inaccurate" | "too_far";
      short_code: string;
      distance_m: number | null;
    }
  | { result: "invalid_code" | "not_partner"; club?: string }
  | { result: "rate_limited" }
  | { result: "error"; message: string };

export type ScanMessage = {
  tone: "win" | "info" | "desk" | "error";
  title: string;
  body: string;
  code?: string;
  perk?: { title: string; details: string | null };
  completed?: CompletedQuest[];
  steps?: QuestStep[];
  xp?: number;
  levelUp?: { level: number; coins: number };
  prizes?: ScanPrize[];
};

function progressBits(r: { xp?: number; level_up?: number | null; coins?: number; steps?: QuestStep[]; prizes?: ScanPrize[] }) {
  return {
    prizes: r.prizes?.length ? r.prizes : undefined,
    steps: r.steps?.length ? r.steps : undefined,
    xp: r.xp && r.xp > 0 ? r.xp : undefined,
    levelUp: r.level_up ? { level: r.level_up, coins: r.coins ?? 0 } : undefined,
  };
}

export function describeScan(r: ScanResult): ScanMessage {
  switch (r.result) {
    case "collected":
      return {
        tone: "win",
        title: `${r.club} collected!`,
        body: `That's ${r.collection_count} ${r.collection_count === 1 ? "club" : "clubs"} in your collection.${
          r.flagged ? " We'll double-check this one, as you got here very fast." : ""
        }`,
        perk: r.perk ?? undefined,
        completed: r.completed?.length ? r.completed : undefined,
        ...progressBits(r),
      };
    case "visited":
      return {
        tone: "info",
        title: `Welcome back to ${r.club}`,
        body: "Visit logged. It counts towards your quests.",
        perk: r.perk ?? undefined,
        completed: r.completed?.length ? r.completed : undefined,
        ...progressBits(r),
      };
    case "already_today":
      return {
        tone: "info",
        title: "Already scanned today",
        body: `You've already logged ${r.club} today. Come back tomorrow.`,
      };
    case "needs_staff": {
      const why =
        r.reason === "no_location"
          ? "We couldn't get your location."
          : r.reason === "inaccurate"
            ? "Your phone's location isn't accurate enough right now."
            : "Your phone says you're not at the club.";
      return {
        tone: "desk",
        title: "Show this code at the desk",
        body: `${why} Staff at ${r.club} can confirm your visit. The code lasts 2 hours.`,
        code: r.short_code,
      };
    }
    case "not_partner":
      return {
        tone: "error",
        title: "Not a partner club yet",
        body: `${r.club ?? "This club"} isn't collectable yet. Ask them to join PadelHunt.`,
      };
    case "invalid_code":
      return {
        tone: "error",
        title: "This code doesn't work",
        body: "The stand may have been replaced. Ask the desk for the current one.",
      };
    case "rate_limited":
      return {
        tone: "error",
        title: "Slow down",
        body: "You've scanned a lot in a short time. Try again later.",
      };
    default:
      return { tone: "error", title: "Something went wrong", body: r.message };
  }
}

const TIER_RANK = { gold: 3, silver: 2, bronze: 1 } as const;

/** One tap-to-continue moment of the scan reveal. */
export type RevealBeat =
  | { kind: "club" }
  | { kind: "quest"; quest: CompletedQuest }
  | { kind: "step"; step: QuestStep }
  | { kind: "xp"; xp: number; level: number | null }
  | { kind: "coins"; coins: number }
  | { kind: "prize"; prize: ScanPrize }
  | { kind: "summary" };

/**
 * The reveal's beats, in order, only the ones this scan earned:
 * the club coin, one beat per finished quest (best badge first) and quest step,
 * XP with any level up, coins, each prize, then the summary.
 */
export function revealBeats(msg: ScanMessage): RevealBeat[] {
  const rank = (q: CompletedQuest) => (q.badge_tier ? TIER_RANK[q.badge_tier] : 0);
  const quests = [...(msg.completed ?? [])].sort((a, b) => rank(b) - rank(a));
  const beats: RevealBeat[] = [{ kind: "club" }];
  for (const q of quests) beats.push({ kind: "quest", quest: q });
  for (const st of msg.steps ?? []) beats.push({ kind: "step", step: st });
  if (msg.xp || msg.levelUp) beats.push({ kind: "xp", xp: msg.xp ?? 0, level: msg.levelUp?.level ?? null });
  if (msg.levelUp?.coins) beats.push({ kind: "coins", coins: msg.levelUp.coins });
  for (const p of msg.prizes ?? []) beats.push({ kind: "prize", prize: p });
  beats.push({ kind: "summary" });
  return beats;
}
