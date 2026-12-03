import { z } from "zod";

/** Sign-up questions. Every one is optional; answers set default map filters and give anonymous totals. */
export const QUESTIONS = {
  play_frequency: {
    label: "How often do you play?",
    options: {
      new: "I'm new to padel",
      monthly: "About once a month",
      weekly: "Every week",
      several_weekly: "A few times a week",
    },
  },
  play_level: {
    label: "How would you rate your game?",
    options: {
      beginner: "Beginner",
      improver: "Improver",
      intermediate: "Intermediate",
      advanced: "Advanced",
    },
  },
  court_preference: {
    label: "Indoor or outdoor?",
    options: { indoor: "Indoor", outdoor: "Outdoor", either: "Either" },
  },
  heard_from: {
    label: "How did you hear about PadelHunt?",
    options: {
      instagram: "Instagram",
      youtube: "YouTube",
      tiktok: "TikTok",
      friend: "A friend",
      club: "At a club",
      search: "Searching online",
      other: "Somewhere else",
    },
  },
} as const;

export const TRAVEL_CHOICES = [5, 10, 25, 50] as const;

const choice = <T extends Record<string, string>>(opts: T) =>
  z
    .union([z.literal(""), z.enum(Object.keys(opts) as [keyof T & string])])
    .optional()
    .transform((v) => (v ? v : null));

const schema = z.object({
  handle: z
    .string()
    .trim()
    .transform((v) => v.replace(/^@/, ""))
    .refine(
      (v) => v === "" || /^[a-zA-Z0-9_]{3,24}$/.test(v),
      "Usernames are 3 to 24 letters, numbers or underscores.",
    ),
  display_name: z.string().trim().max(60, "Keep your name under 60 characters."),
  home_area_id: z
    .string()
    .optional()
    .transform((v) => (v && /^\d+$/.test(v) ? Number(v) : null)),
  play_frequency: choice(QUESTIONS.play_frequency.options),
  play_level: choice(QUESTIONS.play_level.options),
  court_preference: choice(QUESTIONS.court_preference.options),
  heard_from: choice(QUESTIONS.heard_from.options),
  travel_miles: z
    .string()
    .optional()
    .transform((v) => (v && /^\d+$/.test(v) && Number(v) >= 1 && Number(v) <= 200 ? Number(v) : null)),
});

export type WelcomeAnswers = z.output<typeof schema>;

export function parseWelcomeForm(
  form: FormData,
): { ok: true; data: WelcomeAnswers } | { ok: false; error: string } {
  const keys = [
    "handle",
    "display_name",
    "home_area_id",
    "play_frequency",
    "play_level",
    "court_preference",
    "heard_from",
    "travel_miles",
  ];
  const parsed = schema.safeParse(Object.fromEntries(keys.map((k) => [k, String(form.get(k) ?? "")])));
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Check your answers." };
  return { ok: true, data: parsed.data };
}

/** Map defaults from a player's answers: indoor players start with the indoor filter, and their travel distance. */
export function defaultMapFilters(
  prefs: { court_preference: string | null; travel_miles: number | null } | null,
) {
  return {
    facilities:
      prefs?.court_preference === "indoor"
        ? ["indoor"]
        : prefs?.court_preference === "outdoor"
          ? ["outdoor"]
          : [],
    radiusMiles: prefs?.travel_miles ?? null,
  };
}
