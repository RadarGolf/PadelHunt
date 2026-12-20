import { describe, expect, it } from "vitest";
import { DEFAULT_PRICES, gbp, inviteMessages, inviteUrl, isInviteToken, quote } from "@/lib/club-join";

describe("quote", () => {
  it("gives yearly founding clubs 30% off year one, then full price", () => {
    expect(quote("basic", "year", DEFAULT_PRICES, true)).toMatchObject({ full: 30000, today: 21000, renews: 30000, founding: true, perMonthToday: 1750 });
    expect(quote("gold", "year", DEFAULT_PRICES, true)).toMatchObject({ today: 42000, renews: 60000 });
  });
  it("charges full price once the deal has closed", () => {
    expect(quote("gold", "year", DEFAULT_PRICES, false)).toMatchObject({ today: 60000, renews: 60000, founding: false });
  });
  it("keeps monthly at full price", () => {
    expect(quote("basic", "month", DEFAULT_PRICES, true)).toMatchObject({ today: 2500, renews: 2500, founding: false });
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
    expect(flag.email).not.toContain("30% off");
    expect(flag.whatsapp).toContain("Founding Flagship");
    const plain = inviteMessages({ clubName: "Big Club", wants: 0, url });
    expect(plain.email).not.toContain("Flagship");
    expect(plain.whatsapp).not.toContain("Flagship");
  });
});
