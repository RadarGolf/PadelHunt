import { describe, expect, it } from "vitest";
import { contractYearEnd, DEFAULT_PRICES, firstPayment, gbp, inviteMessages, inviteUrl, isInviteToken, quote } from "@/lib/club-join";

describe("quote", () => {
  it("halves year one for founding clubs that pay up front, then charges full price", () => {
    expect(quote("basic", "year", DEFAULT_PRICES, true)).toMatchObject({ full: 30000, today: 15000, renews: 30000, founding: true, perMonthToday: 1250 });
    expect(quote("gold", "year", DEFAULT_PRICES, true)).toMatchObject({ today: 30000, yearOne: 30000, renews: 60000 });
  });
  it("gives founding clubs that pay monthly 3 months free, 25% off year one", () => {
    expect(quote("basic", "month", DEFAULT_PRICES, true)).toMatchObject({ today: 0, renews: 2500, freeMonths: 3, yearOne: 22500, founding: true });
    expect(quote("gold", "month", DEFAULT_PRICES, true)).toMatchObject({ today: 0, renews: 5000, yearOne: 45000 });
  });
  it("charges full price once the deal has closed", () => {
    expect(quote("gold", "year", DEFAULT_PRICES, false)).toMatchObject({ today: 60000, renews: 60000, founding: false });
  });
  it("keeps monthly at full price once the deal has closed", () => {
    expect(quote("basic", "month", DEFAULT_PRICES, false)).toMatchObject({ today: 2500, renews: 2500, freeMonths: 0, founding: false });
  });
});

describe("contract dates", () => {
  const d = (s: string) => new Date(`${s}T10:00:00Z`);
  it("runs in 12-month years from the start", () => {
    expect(contractYearEnd(d("2027-01-31"), d("2027-02-01"))).toEqual(d("2028-01-31"));
    expect(contractYearEnd(d("2027-01-31"), d("2028-01-31"))).toEqual(d("2029-01-31"));
    expect(contractYearEnd(d("2028-02-29"), d("2028-03-01"))).toEqual(d("2029-02-28"));
  });
  it("takes the first monthly payment after 3 free months", () => {
    expect(firstPayment(d("2026-11-30"), d("2026-12-30"))).toEqual(d("2027-02-28"));
    expect(firstPayment(d("2026-11-30"), d("2027-03-01"))).toBeNull();
  });
});

describe("gbp", () => {
  it("formats pence", () => {
    expect(gbp(24000)).toBe("£240");
    expect(gbp(4050)).toBe("£40.50");
    expect(gbp(96000)).toBe("£960");
  });
});

describe("invite links", () => {
  it("only accepts tokens we make", () => {
    expect(isInviteToken("abcdefghjkmnpqrstuvwxyz2")).toBe(true);
    expect(isInviteToken("short")).toBe(false);
    expect(isInviteToken("abcdefghjkmnpqrstuvwxy/2")).toBe(false);
  });
  it("builds the link and messages", () => {
    const url = inviteUrl("https://padelhunt.co.uk/", "abcdefghjkmnpqrstuvwxyz2");
    expect(url).toBe("https://padelhunt.co.uk/join/abcdefghjkmnpqrstuvwxyz2");
    const m = inviteMessages({ clubName: "Northgate Padel", contactName: "Jordan Ellis", wants: 37, url });
    expect(m.subject).toBe("37 players want to collect Northgate Padel");
    expect(m.email).toContain("Hi Jordan,");
    expect(m.email).toContain(url);
    expect(m.whatsapp).toContain(url);
    expect(inviteMessages({ clubName: "X", wants: 1, url }).subject).toBe("1 player wants to collect X");
  });
  it("only mentions the flagship offer on flagship links", () => {
    const url = "https://padelhunt.co.uk/join/abc";
    const flag = inviteMessages({ clubName: "Big Club", wants: 0, url, flagship: true });
    expect(flag.email).toContain("Gold is free for your first year");
    expect(flag.email).not.toContain("half price");
    expect(flag.whatsapp).toContain("Founding Flagship");
    const plain = inviteMessages({ clubName: "Big Club", wants: 0, url });
    expect(plain.email).not.toContain("Flagship");
    expect(plain.email).toContain("first 3 months free");
    expect(plain.whatsapp).not.toContain("Flagship");
  });
});
