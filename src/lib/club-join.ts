/**
 * Club onboarding: plan prices, the founding deal and the invite messages.
 * Pure functions only, so the pages, the Stripe code and the tests share one source of truth.
 */

export type PlanTier = "basic" | "gold";
export type Billing = "month" | "year";

export type PlanPrices = { basicMonthPence: number; goldMonthPence: number };

export const DEFAULT_PRICES: PlanPrices = { basicMonthPence: 2500, goldMonthPence: 5000 };

/**
 * Founding club deal (Sam, 30 Dec 2026). Pay up front: half price for year one. Pay monthly: the
 * first 3 months free, then the normal price. Both are a 12-month contract that renews each year at
 * full price, and the card is always taken at sign-up.
 */
export const FOUNDING_YEAR_ONE_OFF = 0.5;
export const FOUNDING_FREE_MONTHS = 3;

export function monthPence(tier: PlanTier, prices: PlanPrices): number {
  return tier === "gold" ? prices.goldMonthPence : prices.basicMonthPence;
}

/** Founding Flagship: Gold free for this many days, then the normal yearly Gold price. */
export const FLAGSHIP_FREE_DAYS = 365;

/**
 * What a plan costs. `today` is what's taken at sign-up, `renews` the normal price of each payment
 * after the deal, `yearOne` everything paid in the first 12 months, and `freeMonths` how many monthly
 * payments are skipped at the start.
 */
export function quote(tier: PlanTier, billing: Billing, prices: PlanPrices, foundingOpen: boolean) {
  const month = monthPence(tier, prices);
  const full = billing === "year" ? month * 12 : month;
  const founding = foundingOpen;
  const freeMonths = founding && billing === "month" ? FOUNDING_FREE_MONTHS : 0;
  const upFront = founding ? Math.round(full * (1 - FOUNDING_YEAR_ONE_OFF)) : full;
  const today = billing === "year" ? upFront : freeMonths ? 0 : full;
  const yearOne = billing === "year" ? upFront : month * (12 - freeMonths);
  return { full, today, renews: full, founding, freeMonths, yearOne, perMonthToday: Math.round(yearOne / 12) };
}

/** The same day some months later, on the last day of the month when there's no such day. */
export function addMonths(from: Date, months: number): Date {
  const d = new Date(from);
  const day = d.getUTCDate();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() + months);
  d.setUTCDate(Math.min(day, new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate()));
  return d;
}

/** The end of the contract year a club is in now. A new 12 months starts then unless it's stopped. */
export function contractYearEnd(started: Date, now: Date): Date {
  let years = 1;
  while (addMonths(started, years * 12) <= now) years++;
  return addMonths(started, years * 12);
}

/** The first real payment on a founding monthly plan, or null once the free months are over. */
export function firstPayment(started: Date, now: Date): Date | null {
  const d = addMonths(started, FOUNDING_FREE_MONTHS);
  return d > now ? d : null;
}

/** "£25" or "£17.50". */
export function gbp(pence: number): string {
  const pounds = pence / 100;
  return `£${Number.isInteger(pounds) ? pounds.toLocaleString("en-GB") : pounds.toFixed(2)}`;
}

export function isPlanTier(v: unknown): v is PlanTier {
  return v === "basic" || v === "gold";
}
export function isBilling(v: unknown): v is Billing {
  return v === "month" || v === "year";
}

/** Invite tokens are 24 letters and digits (see create_club_invite). Anything else is not a link we made. */
export function isInviteToken(token: string): boolean {
  return /^[A-Za-z0-9]{24}$/.test(token);
}

export function inviteUrl(siteUrl: string, token: string): string {
  return `${siteUrl.replace(/\/$/, "")}/join/${token}`;
}

/** The email and WhatsApp/DM text staff send with a link. */
export function inviteMessages(input: { clubName: string; contactName?: string | null; wants: number; url: string; flagship?: boolean }) {
  const hi = input.contactName ? `Hi ${input.contactName.split(" ")[0]},` : "Hi,";
  const wanted =
    input.wants > 0
      ? `${input.wants} ${input.wants === 1 ? "player wants" : "players want"} to collect ${input.clubName}`
      : `Players are starting to collect padel clubs on PadelHunt`;
  const subject =
    input.wants > 0 ? `${wanted}` : `${input.clubName} on PadelHunt`;
  const email = [
    hi,
    "",
    `PadelHunt is the app where players collect padel clubs by scanning in when they play. ${input.clubName} is already on our map, but it's greyed out, so players can't collect it yet.${input.wants > 0 ? ` ${wanted}.` : ""}`,
    "",
    `This link is just for ${input.clubName}. It takes about five minutes to claim your page, pick a plan and go live:`,
    input.url,
    "",
    input.flagship
      ? `We'd love ${input.clubName} to be one of a handful of Founding Flagship clubs, so Gold is free for your first year. This offer is just for you, so please keep it between us. Not the right person? Forward this to whoever runs the club.`
      : "Founding clubs that join before launch get their first year half price if they pay up front, or their first 3 months free if they'd rather pay monthly. Not the right person? Just forward this to whoever runs the club.",
    "",
    "Sam, PadelHunt",
  ].join("\n");
  const whatsapp = `${hi} Sam from PadelHunt here. ${input.wants > 0 ? `${wanted} on the app. ` : ""}${input.flagship ? `We'd love you to be a Founding Flagship club, with Gold free for your first year. ` : ""}Here's your club's own link to claim it and go live (takes 5 mins): ${input.url}`;
  return { subject, email, whatsapp };
}
