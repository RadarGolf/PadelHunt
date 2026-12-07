import { describe, expect, it } from "vitest";
import { DEFAULT_PRICES, gbp, inviteMessages, inviteUrl, isInviteToken, quote } from "@/lib/club-join";

describe("quote", () => {
  it("gives yearly founding clubs 50% off year one, then 25% off", () => {
    expect(quote("basic", "year", DEFAULT_PRICES, true)).toMatchObject({ full: 48000, today: 24000, renews: 36000, founding: true, perMonthToday: 2000 });
    expect(quote("gold", "year", DEFAULT_PRICES, true)).toMatchObject({ today: 48000, renews: 72000 });
  });
  it("charges full price once the deal has closed", () => {
    expect(quote("gold", "year", DEFAULT_PRICES, false)).toMatchObject({ today: 96000, renews: 96000, founding: false });
  });
  it("keeps monthly at full price", () => {
    expect(quote("basic", "month", DEFAULT_PRICES, true)).toMatchObject({ today: 4000, renews: 4000, founding: false });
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
});
