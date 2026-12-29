import { cap } from "./plan-words.ts";
import { inWords, nth } from "./visit.ts";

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

/** What the scan did for the player's crew: who else is here today, and the Crew Quests it moved. */
export type ScanCrew = {
  name: string;
  together: { handle: string; name: string | null; full_path: string | null }[];
  quests: { slug: string; title: string; progress: number; goal: number | null; coin_style: "metal" | "glass" | "trophy"; completed: boolean }[];
};

/** The club event this scan checked them in to, and the event quest it moved. */
export type ScanEvent = {
  id: string;
  title: string;
  /** They'd already bagged the club today, so the scan only checks them in. */ again: boolean;
  club: string;
  town: string | null;
  visits: number;
  xp: number;
  quest: { slug: string; title: string; progress: number; goal: number; done: boolean } | null;
};

/** What the scan did for my Season. */
export type ScanSeason = {
  points: number;
  kind: "new" | "abroad" | "again";
  country: string | null;
  total: number;
  area: string | null;
  rank: number | null;
  /** My place before it. Null when I had no points. */
  was: number | null;
  next_coin: number | null;
  /** The Season Coin it won. */
  coin: number | null;
  near: { handle: string; name: string | null; me: boolean; head_path: string | null; points: number; clubs: number; rank: number | null }[] | null;
};

/** The Crew Match it proved, and what that gave the Crew. */
export type ScanMatch = { id: string; kind: "crew" | "rival" | "league"; again: boolean; level: number | null; rival: string | null; crew_xp: number | null; club_xp: { amount: number; new: boolean } | null };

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
      crew?: ScanCrew | null;
      event?: ScanEvent | null;
      season?: ScanSeason | null;
      match?: ScanMatch | null;
    }
  | { result: "already_today"; club: string; event?: ScanEvent | null; match?: ScanMatch | null }
  | {
      result: "needs_staff";
      club: string;
      reason: "no_location" | "inaccurate" | "too_far";
      short_code: string;
      distance_m: number | null;
    }
  | { result: "invalid_code" | "not_partner"; club?: string }
  | { result: "rate_limited" }
  /** Only ever the answer to a scan the phone had kept. */
  | { result: "too_late" | "not_placed"; club?: string }
  /** No signal: kept on the phone, or not, because we can't tell where they are. */
  | { result: "saved" | "not_saved"; club: string }
  | { result: "error"; message: string; offline?: boolean };

export type ScanMessage = {
  tone: "win" | "info" | "desk" | "saved" | "error";
  title: string;
  body: string;
  code?: string;
  perk?: { title: string; details: string | null };
  completed?: CompletedQuest[];
  steps?: QuestStep[];
  xp?: number;
  levelUp?: { level: number; coins: number };
  prizes?: ScanPrize[];
  crew?: ScanCrew;
  season?: ScanSeason;
};

/** How many places it moved you up your table. */
export const climbed = (x: Pick<ScanSeason, "rank" | "was">) => (x.rank && x.was ? Math.max(0, x.was - x.rank) : 0);

/** Over the points: "New in Wales", "New club" or "Back again". */
export const seasonTitle = (x: ScanSeason): [string, string] => (x.kind === "abroad" && x.country ? ["New in", x.country] : x.kind === "again" ? ["Back", "again"] : ["New", "club"]);
/** What it did, as [title, line]. */
export function seasonMove(x: ScanSeason): [string, string | null] {
  const n = climbed(x);
  if (!x.rank || !x.area) return [`${x.total} ${x.total === 1 ? "point" : "points"} this Season`, null];
  if (n) return [`Up ${n === 1 ? "a place" : `${inWords(n)} places`} in ${x.area}`, `You were ${nth(x.was!)} before this scan`];
  return [`${nth(x.rank)} in ${x.area}`, x.was ? null : "Your first points this Season"];
}
/** What's next for Season Coins. */
export function seasonCoinLine(x: ScanSeason): string | null {
  if (x.coin) return `You’ve won the ${x.coin} point Season Coin.`;
  if (!x.next_coin) return null;
  const left = x.next_coin - x.total;
  return `${cap(inWords(left))} more ${left === 1 ? "point" : "points"} for your next Season Coin.`;
}

function progressBits(r: { crew?: ScanCrew | null; season?: ScanSeason | null; xp?: number; level_up?: number | null; coins?: number; steps?: QuestStep[]; prizes?: ScanPrize[] }) {
  return {
    // Only worth a page when someone is here with you or a Crew Quest moved.
    crew: r.crew && (r.crew.together.length || r.crew.quests.length) ? r.crew : undefined,
    // One point for going back isn't a page, unless it moved you up or won a Coin.
    season: r.season && (r.season.kind !== "again" || r.season.coin || climbed(r.season) > 0) ? r.season : undefined,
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
        body: "Visit logged. It counts towards your Quests.",
        perk: r.perk ?? undefined,
        completed: r.completed?.length ? r.completed : undefined,
        ...progressBits(r),
      };
    case "already_today":
      return {
        tone: "info",
        title: "Already bagged today",
        body: `Each club counts once a day. Come back to ${r.club} tomorrow for your next visit.`,
      };
    case "needs_staff": {
      const why =
        r.reason === "no_location"
          ? "We can't see where you are"
          : r.reason === "inaccurate"
            ? "Your location isn't clear"
            : "You look too far away";
      return {
        tone: "desk",
        title: why,
        body: `Your phone can't place you at ${r.club}. Show this code at the desk and they'll log the visit. It lasts two hours.`,
        code: r.short_code,
      };
    }
    case "not_partner":
      return {
        tone: "error",
        title: "Not on PadelHunt yet",
        body: `${r.club ?? "This club"} hasn't joined yet, so there's no Coin to bag. Tell the desk you'd like one.`,
      };
    case "invalid_code":
      return {
        tone: "error",
        title: "That code has been replaced",
        body: "Ask the desk for the current stand, then scan that one.",
      };
    case "rate_limited":
      return {
        tone: "error",
        title: "Slow down",
        body: "You've scanned a lot in a short time. Try again later.",
      };
    case "saved":
      return {
        tone: "saved",
        title: "No signal, but your scan is safe",
        body: "Open PadelHunt once you're back online. As long as it's within six hours, it counts.",
      };
    case "not_saved":
      return {
        tone: "error",
        title: "There's no signal here",
        body: "We can keep your scan if we know where you are. Check location is on, then scan again.",
      };
    case "too_late":
    case "not_placed":
      return { tone: "info", title: "That scan didn't count", body: "Scan the stand next time you're there." };
    default:
      return { tone: "error", title: "Something went wrong", body: r.message };
  }
}

/** The event a scan checked them in to. */
export const eventOf = (r: ScanResult): ScanEvent | null => ("event" in r ? (r.event ?? null) : null);

/** The Crew Match it proved. */
export const matchOf = (r: ScanResult): ScanMatch | null => ("match" in r ? (r.match ?? null) : null);

/** Which count a scan that didn't work adds to. Null when nothing went wrong. */
export function scanTrouble(r: ScanResult): "scan_no_location" | "scan_inaccurate" | "scan_too_far" | "scan_wrong_code" | "scan_failed" | null {
  switch (r.result) {
    case "needs_staff":
      return r.reason === "no_location" ? "scan_no_location" : r.reason === "inaccurate" ? "scan_inaccurate" : "scan_too_far";
    case "invalid_code":
    case "not_partner":
      return "scan_wrong_code";
    case "not_saved":
    case "rate_limited":
    case "error":
      return "scan_failed";
    default:
      return null;
  }
}

const TIER_RANK = { gold: 3, silver: 2, bronze: 1 } as const;

/** One tap-to-continue moment of the scan reveal. */
export type RevealBeat =
  | { kind: "club" }
  | { kind: "quest"; quest: CompletedQuest }
  | { kind: "step"; step: QuestStep }
  | { kind: "xp"; xp: number; level: number | null; coins: number }
  | { kind: "prize"; prize: ScanPrize }
  | { kind: "crew"; crew: ScanCrew }
  | { kind: "season"; season: ScanSeason }
  | { kind: "summary" };

/**
 * The reveal's beats, in order, only the ones this scan earned:
 * the club coin, one beat per finished quest (best badge first) and quest step,
 * XP with any level up and its coins, each prize, what it did for the crew, then the summary.
 * Going back to a club shows its XP with the visit, and needs no summary when nothing else was won.
 */
export function revealBeats(msg: ScanMessage): RevealBeat[] {
  const rank = (q: CompletedQuest) => (q.badge_tier ? TIER_RANK[q.badge_tier] : 0);
  const quests = [...(msg.completed ?? [])].sort((a, b) => rank(b) - rank(a));
  const beats: RevealBeat[] = [{ kind: "club" }];
  for (const q of quests) beats.push({ kind: "quest", quest: q });
  for (const st of msg.steps ?? []) beats.push({ kind: "step", step: st });
  const back = msg.tone === "info";
  if (msg.levelUp || (msg.xp && !back)) beats.push({ kind: "xp", xp: msg.xp ?? 0, level: msg.levelUp?.level ?? null, coins: msg.levelUp?.coins ?? 0 });
  for (const p of msg.prizes ?? []) beats.push({ kind: "prize", prize: p });
  if (msg.crew) beats.push({ kind: "crew", crew: msg.crew });
  if (msg.season) beats.push({ kind: "season", season: msg.season });
  if (back && beats.length === 1) return beats;
  beats.push({ kind: "summary" });
  return beats;
}
