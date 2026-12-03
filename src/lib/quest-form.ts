import { z } from "zod";

export const QUEST_KINDS = {
  area: "Collect clubs in an area",
  clubs: "Collect clubs from a list",
  total_clubs: "Collect any clubs (milestone)",
  counties: "Collect clubs in different counties",
} as const;

export const QUEST_CADENCES = {
  permanent: "Always live",
  monthly: "Monthly hunt",
  event: "One-off event",
  achievement: "Achievement (milestone badge)",
} as const;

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
    kind: z.enum(Object.keys(QUEST_KINDS) as [keyof typeof QUEST_KINDS]),
    cadence: z.enum(Object.keys(QUEST_CADENCES) as [keyof typeof QUEST_CADENCES]),
    area_id: optionalId,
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
    clubs: z.string(),
  })
  .transform((v, ctx) => {
    const starts_at = v.starts ? ukDateToIso(v.starts) : null;
    const ends_at = v.ends ? ukDateToIso(v.ends, true) : null;
    if (v.kind === "area" && !v.area_id)
      ctx.addIssue({ code: "custom", message: "Pick the area for this quest." });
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
        kind: v.kind,
        cadence: v.cadence,
        area_id: v.kind === "area" ? v.area_id : null,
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
      },
      clubSlugs: v.kind === "clubs" ? parseClubList(v.clubs) : [],
    };
  });

export function parseQuestForm(form: FormData) {
  const s = (k: string) => String(form.get(k) ?? "");
  return schema.safeParse({
    title: s("title"),
    slug: s("slug"),
    description: s("description"),
    kind: s("kind"),
    cadence: s("cadence"),
    area_id: s("area_id"),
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
    clubs: s("clubs"),
  });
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
