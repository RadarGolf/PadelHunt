import { z } from "zod";
import { audienceProblem, parseRuleForm, type QuestRule } from "./quest-rules";

export const QUEST_CADENCES = {
  permanent: "Always live",
  monthly: "Monthly hunt",
  event: "One-off event",
  achievement: "Achievement (milestone badge)",
} as const;

export const QUEST_AUDIENCES = {
  player: "Each player on their own",
  crew: "A crew together (Crew Quest)",
} as const;

export const COIN_STYLES = {
  metal: "Metal coin",
  glass: "Glass coin",
  trophy: "Glass trophy",
} as const;

/** A featured quest's poster colour until staff pick the brand's own. */
export const DEFAULT_POSTER_COLOUR = "#E85002";

export function slugify(s: string): string {
  return s
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 80);
}

/** Offset of Europe/London from UTC at a given instant, in minutes (0 in winter, 60 in summer). */
function londonOffsetMinutes(at: Date): number {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/London",
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).formatToParts(at);
  const get = (t: string) => Number(parts.find((p) => p.type === t)!.value);
  const asUtc = Date.UTC(get("year"), get("month") - 1, get("day"), get("hour"), get("minute"));
  return Math.round((asUtc - at.getTime()) / 60000);
}

/** "2027-03-01" → midnight UK time on that day, as an ISO string. endOfDay gives the following midnight. */
export function ukDateToIso(date: string, endOfDay = false): string | null {
  const m = date.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return null;
  const guess = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3] + (endOfDay ? 1 : 0)));
  return new Date(guess.getTime() - londonOffsetMinutes(guess) * 60000).toISOString();
}

/** ISO instant → "YYYY-MM-DD" in UK time, for date inputs. endOfDay undoes ukDateToIso(…, true). */
export function isoToUkDate(iso: string | null, endOfDay = false): string {
  if (!iso) return "";
  const at = new Date(new Date(iso).getTime() - (endOfDay ? 1000 : 0));
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/London" }).format(at);
}

/** Club slugs from pasted text: one per line, or full club page addresses. */
export function parseClubList(text: string): string[] {
  return [
    ...new Set(
      text
        .split(/[\s,]+/)
        .map((s) =>
          s
            .trim()
            .replace(/^.*\/clubs\//, "")
            .replace(/[/?#].*$/, "")
            .toLowerCase(),
        )
        .filter((s) => /^[a-z0-9-]+$/.test(s)),
    ),
  ];
}

const optionalId = z
  .string()
  .transform((s) => (s ? Number(s) : null))
  .pipe(z.number().int().positive().nullable());

const schema = z
  .object({
    title: z.string().trim().min(3, "Give the quest a title (3+ characters).").max(80),
    slug: z.string().trim(),
    description: z
      .string()
      .trim()
      .max(1000)
      .transform((s) => s || null),
    cadence: z.enum(Object.keys(QUEST_CADENCES) as [keyof typeof QUEST_CADENCES]),
    audience: z.enum(["player", "crew"]),
    coin_style: z.enum(["metal", "glass", "trophy"]),
    category: z
      .string()
      .trim()
      .max(40, "Keep the group name under 40 characters.")
      .transform((s) => s || null),
    target: z.coerce.number().int().min(1, "The target must be at least 1.").max(1000),
    starts: z.string(),
    ends: z.string(),
    only_scans_in_window: z.boolean(),
    published: z.boolean(),
    pro_only: z.boolean(),
    badge_id: optionalId,
    reward_id: optionalId,
    sort_order: z.coerce.number().int().min(0).max(10000),
    xp: z
      .union([z.literal(""), z.coerce.number().int().min(0, "XP can't be negative.").max(100000)])
      .transform((v) => (v === "" ? null : v)),
    coins: z
      .union([z.literal(""), z.coerce.number().int().min(0, "Coins can't be negative.").max(100000)])
      .transform((v) => (v === "" ? null : v)),
    clubs: z.string(),
    featured_by: z
      .string()
      .trim()
      .max(40, "Keep the featured name under 40 characters.")
      .refine((s) => s.length !== 1, "Give the featured name at least 2 characters.")
      .transform((s) => s || null),
    featured_colour: z.string().regex(/^#[0-9A-Fa-f]{6}$/, "Pick a poster colour."),
  })
  .transform((v, ctx) => {
    const starts_at = v.starts ? ukDateToIso(v.starts) : null;
    const ends_at = v.ends ? ukDateToIso(v.ends, true) : null;
    if (starts_at && ends_at && ends_at <= starts_at)
      ctx.addIssue({ code: "custom", message: "The end date must be after the start date." });
    if (v.only_scans_in_window && !starts_at) {
      ctx.addIssue({
        code: "custom",
        message: "Add a start date, or untick “only scans during the hunt count”.",
      });
    }
    const slug = slugify(v.slug || v.title);
    if (slug.length < 2) ctx.addIssue({ code: "custom", message: "Add a web address name (slug)." });
    return {
      quest: {
        slug,
        title: v.title,
        description: v.description,
        cadence: v.cadence,
        audience: v.audience,
        coin_style: v.coin_style,
        category: v.category,
        target: v.target,
        starts_at,
        ends_at,
        only_scans_in_window: v.only_scans_in_window,
        published: v.published,
        pro_only: v.pro_only,
        badge_id: v.badge_id,
        reward_id: v.reward_id,
        sort_order: v.sort_order,
        xp: v.xp,
        coins: v.coins,
        featured_by: v.featured_by,
        featured_colour: v.featured_by ? v.featured_colour : null,
      },
      clubs: parseClubList(v.clubs),
    };
  });

type Parsed =
  | {
      success: true;
      data: {
        quest: z.output<typeof schema>["quest"] & { rule: QuestRule; tier_targets: number[] | null };
        clubSlugs: string[];
      };
    }
  | { success: false; error: string };

/** The whole Quest Builder form: details, rewards and the rule. */
export function parseQuestForm(form: FormData): Parsed {
  const s = (k: string) => String(form.get(k) ?? "");
  const parsed = schema.safeParse({
    title: s("title"),
    slug: s("slug"),
    description: s("description"),
    cadence: s("cadence"),
    audience: s("audience") || "player",
    coin_style: s("coin_style") || (s("audience") === "crew" ? "glass" : "metal"),
    category: s("category"),
    target: s("target") || "1",
    starts: s("starts"),
    ends: s("ends"),
    only_scans_in_window: form.get("only_scans_in_window") === "on",
    published: form.get("published") === "on",
    pro_only: form.get("pro_only") === "on",
    badge_id: s("badge_id"),
    reward_id: s("reward_id"),
    sort_order: s("sort_order") || "100",
    xp: s("xp").trim(),
    coins: s("coins").trim(),
    clubs: s("clubs"),
    featured_by: s("featured_by"),
    featured_colour: s("featured_colour") || DEFAULT_POSTER_COLOUR,
  });
  if (!parsed.success) return { success: false, error: parsed.error.issues[0]?.message ?? "Check the form." };
  const rule = parseRuleForm(form);
  if (!rule.ok) return { success: false, error: rule.error };
  const { quest, clubs } = parsed.data;
  const problem = audienceProblem(rule.rule, quest.audience);
  if (problem) return { success: false, error: problem };
  if (rule.rule.count === "together" && quest.target < 2)
    return { success: false, error: "Ask for at least 2 crew members at the same club." };
  const clubSlugs = rule.rule.club?.quest_list ? clubs : [];
  if (rule.rule.club?.quest_list && !clubSlugs.length)
    return { success: false, error: "Add the clubs for “only clubs on the list”, one per line." };
  if (rule.rule.goal === "all" && quest.target !== 1) quest.target = 1;
  // Bronze, Silver and Gold steps: Gold is the target.
  let tier_targets: number[] | null = null;
  if (form.get("tiered") === "on" && quest.audience === "player" && rule.rule.goal !== "all") {
    const bronze = Number(s("tier_bronze"));
    const silver = Number(s("tier_silver"));
    if (
      !Number.isInteger(bronze) ||
      !Number.isInteger(silver) ||
      bronze < 1 ||
      !(bronze < silver && silver < quest.target)
    )
      return {
        success: false,
        error: `Steps must go up: Bronze, then Silver, then Gold at ${quest.target} (the target).`,
      };
    tier_targets = [bronze, silver, quest.target];
  }
  return { success: true, data: { quest: { ...quest, rule: rule.rule, tier_targets }, clubSlugs } };
}

export type QuestStatus = "draft" | "scheduled" | "live" | "ended";

export function questStatus(
  q: { published: boolean; starts_at: string | null; ends_at: string | null },
  now: Date,
): QuestStatus {
  if (!q.published) return "draft";
  if (q.starts_at && new Date(q.starts_at) > now) return "scheduled";
  if (q.ends_at && new Date(q.ends_at) <= now) return "ended";
  return "live";
}
