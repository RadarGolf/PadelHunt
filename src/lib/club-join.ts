/**
 * Club onboarding: plan prices, the founding deal and the invite messages.
 * Pure functions only, so the pages, the Stripe code and the tests share one source of truth.
 */

export type PlanTier = "basic" | "gold";
export type Billing = "month" | "year";

export type PlanPrices = { basicMonthPence: number; goldMonthPence: number };

export const DEFAULT_PRICES: PlanPrices = { basicMonthPence: 2500, goldMonthPence: 5000 };

/** Founding club deal: 30% off year one, then full price. Yearly only. */
export const FOUNDING_YEAR_ONE_OFF = 0.3;

export function monthPence(tier: PlanTier, prices: PlanPrices): number {
  return tier === "gold" ? prices.goldMonthPence : prices.basicMonthPence;
}

/**
 * What a plan costs. `today` is the first payment, `renews` each later one. Yearly with the
 * founding deal open gets 30% off the first year, then renews at full price.
 */
/** Founding Flagship: Gold free for this many days, then the normal yearly Gold price. */
export const FLAGSHIP_FREE_DAYS = 365;

export function quote(tier: PlanTier, billing: Billing, prices: PlanPrices, foundingOpen: boolean) {
  const month = monthPence(tier, prices);
  const full = billing === "year" ? month * 12 : month;
  const founding = billing === "year" && foundingOpen;
  const today = founding ? Math.round(full * (1 - FOUNDING_YEAR_ONE_OFF)) : full;
  const renews = full;
  return { full, today, renews, founding, perMonthToday: billing === "year" ? Math.round(today / 12) : today };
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
      : "Founding clubs that join before launch get 30% off their first year. Not the right person? Just forward this to whoever runs the club.",
    "",
    "Sam, PadelHunt",
  ].join("\n");
  const whatsapp = `${hi} Sam from PadelHunt here. ${input.wants > 0 ? `${wanted} on the app. ` : ""}${input.flagship ? `We'd love you to be a Founding Flagship club, with Gold free for your first year. ` : ""}Here's your club's own link to claim it and go live (takes 5 mins): ${input.url}`;
  return { subject, email, whatsapp };
}
