import { z } from "zod";

const optionalUrl = z
  .string()
  .trim()
  .max(300)
  .transform((s) => (s === "" ? null : /^https?:\/\//i.test(s) ? s : `https://${s}`))
  .pipe(z.url({ protocol: /^https?$/ }).nullable());

const courts = z
  .string()
  .trim()
  .transform((s) => (s === "" ? null : Number(s)))
  .pipe(z.number().int().min(0).max(40).nullable());

/** "@club", "club", or an instagram.com URL all become "club". */
export function normaliseInstagram(raw: string): string | null {
  const s = raw.trim().replace(/^https?:\/\/(www\.)?instagram\.com\//i, "").replace(/^@/, "").replace(/\/.*$/, "");
  return /^[A-Za-z0-9._]{1,30}$/.test(s) ? s : null;
}

export const detailsSchema = z.object({
  description: z.string().trim().max(2000).transform((s) => s || null),
  website_url: optionalUrl,
  booking_url: optionalUrl,
  instagram_handle: z.string().transform((s, ctx) => {
    if (s.trim() === "") return null;
    const h = normaliseInstagram(s);
    if (!h) ctx.addIssue({ code: "custom", message: "That doesn't look like an Instagram handle." });
    return h;
  }),
  indoor_courts: courts,
  outdoor_courts: courts,
  /** "From £24 an hour", typed in pounds ("24" or "24.50"), saved in pence. */
  price_from_pence: z
    .string()
    .trim()
    .transform((s, ctx) => {
      const v = s.replace(/^£/, "").trim();
      if (v === "") return null;
      if (!/^\d{1,4}(\.\d{1,2})?$/.test(v)) {
        ctx.addIssue({ code: "custom", message: "Type the court price in pounds, like 24 or 24.50." });
        return null;
      }
      return Math.round(Number(v) * 100);
    })
    .pipe(z.number().int().min(0).max(100000).nullable()),
  /** A number the club is happy for players to see and call. */
  public_phone: z.string().transform((s, ctx) => {
    const v = s.trim();
    if (v === "") return null;
    if (!/^\+?[0-9][0-9 ()-]{5,19}$/.test(v)) {
      ctx.addIssue({ code: "custom", message: "That doesn't look like a phone number." });
      return null;
    }
    return v;
  }),
});

export function parseDetails(form: FormData) {
  return detailsSchema.safeParse({
    description: String(form.get("description") ?? ""),
    website_url: String(form.get("website_url") ?? ""),
    booking_url: String(form.get("booking_url") ?? ""),
    instagram_handle: String(form.get("instagram_handle") ?? ""),
    indoor_courts: String(form.get("indoor_courts") ?? ""),
    outdoor_courts: String(form.get("outdoor_courts") ?? ""),
    price_from_pence: String(form.get("price_from") ?? ""),
    public_phone: String(form.get("public_phone") ?? ""),
  });
}

export const WEEKDAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

export type HoursRow = { weekday: number; opens: string | null; closes: string | null; closed: boolean };

const time = /^([01]\d|2[0-3]):[0-5]\d$/;

/**
 * Reads opens-0..6 / closes-0..6 / closed-0..6. Days left blank are skipped (unknown);
 * closing earlier than opening is fine (late-night venues) except when equal.
 */
export function parseHours(form: FormData): { rows: HoursRow[]; error?: string } {
  const rows: HoursRow[] = [];
  for (let d = 0; d < 7; d++) {
    const closed = form.get(`closed-${d}`) === "on";
    const opens = String(form.get(`opens-${d}`) ?? "").trim();
    const closes = String(form.get(`closes-${d}`) ?? "").trim();
    if (closed) {
      rows.push({ weekday: d, opens: null, closes: null, closed: true });
      continue;
    }
    if (!opens && !closes) continue;
    if (!time.test(opens) || !time.test(closes)) return { rows, error: `Add both times for ${WEEKDAYS[d]}.` };
    if (opens === closes) return { rows, error: `${WEEKDAYS[d]}: opening and closing times are the same.` };
    rows.push({ weekday: d, opens, closes, closed: false });
  }
  return { rows };
}

/** pdf-lib's standard fonts only cover Latin-1; swap anything else for a close match. */
export function pdfSafe(text: string): string {
  return text
    .normalize("NFKD")
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[–—]/g, "-")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^\x20-\x7E\xA0-\xFF]/g, "");
}
