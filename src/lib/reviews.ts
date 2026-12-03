import { z } from "zod";

/** The optional star categories, in the order they're shown. */
export const REVIEW_CATEGORIES = [
  { key: "courts", label: "Courts" },
  { key: "facilities", label: "Facilities" },
  { key: "atmosphere", label: "Atmosphere" },
  { key: "value", label: "Value" },
] as const;

export const REPORT_REASONS = [
  { value: "spam", label: "Spam or advertising" },
  { value: "offensive", label: "Offensive or abusive" },
  { value: "fake", label: "Fake or not a real visit" },
  { value: "personal_info", label: "Shares someone's personal details" },
  { value: "other", label: "Something else" },
] as const;

export type ReportReason = (typeof REPORT_REASONS)[number]["value"];

/** Why the automatic check held something back, in words for the author. */
export const HOLD_REASON_TEXT: Record<string, string> = {
  link: "it contains a link",
  "email address": "it contains an email address",
  "phone number": "it contains a phone number",
  language: "of some of the language",
  spam: "it looks like spam",
  "all capitals": "it's written in capitals",
  reports: "other players reported it",
};

const stars = z.coerce.number().int().min(1).max(5);
const optionalStars = z
  .union([z.literal(""), stars])
  .optional()
  .transform((v) => (v === "" || v === undefined ? null : v));

const schema = z.object({
  overall: stars,
  courts: optionalStars,
  facilities: optionalStars,
  atmosphere: optionalStars,
  value: optionalStars,
  body: z
    .string()
    .optional()
    .transform((v) => v?.trim() || null)
    .refine((v) => v === null || v.length <= 1500, "Keep your review under 1,500 characters"),
  played: z
    .string()
    .optional()
    .transform((v) => v?.trim() || null)
    .refine((v) => v === null || /^\d{4}-(0[1-9]|1[0-2])$/.test(v), "Pick the month you played"),
});

export type ReviewInput = {
  overall: number;
  courts: number | null;
  facilities: number | null;
  atmosphere: number | null;
  value: number | null;
  body: string | null;
  playedMonth: string | null; // yyyy-mm-01
};

/** Reads the review form. Overall stars are required; everything else is optional. */
export function parseReviewForm(
  form: FormData,
): { ok: true; data: ReviewInput } | { ok: false; error: string } {
  const raw = Object.fromEntries(
    ["overall", "courts", "facilities", "atmosphere", "value", "body", "played"].map((k) => [
      k,
      form.get(k) ?? undefined,
    ]),
  );
  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    const first = parsed.error.issues[0];
    const field = String(first?.path[0] ?? "");
    const message =
      field === "overall"
        ? "Give the club an overall star rating"
        : ["courts", "facilities", "atmosphere", "value"].includes(field)
          ? "Stars go from 1 to 5"
          : (first?.message ?? "Check the form");
    return { ok: false, error: message };
  }
  const d = parsed.data;
  return {
    ok: true,
    data: {
      overall: d.overall,
      courts: d.courts,
      facilities: d.facilities,
      atmosphere: d.atmosphere,
      value: d.value,
      body: d.body,
      playedMonth: d.played ? `${d.played}-01` : null,
    },
  };
}

/** "November 2026" from a yyyy-mm-dd date. */
export function monthLabel(date: string | null | undefined): string | null {
  if (!date || !/^\d{4}-\d{2}/.test(date)) return null;
  const [y, m] = date.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString("en-GB", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
}

/** "★★★★☆" for screen display; pair it with a text label for screen readers. */
export function starString(n: number | null | undefined): string {
  const v = Math.max(0, Math.min(5, Math.round(Number(n ?? 0))));
  return "★".repeat(v) + "☆".repeat(5 - v);
}
