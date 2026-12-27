import { describe, expect, it } from "vitest";
import { clock, guestProblem, isGameCode, longDay, siteOf, spotsLine, whenLine } from "@/lib/game-link";

const now = new Date("2026-12-27T20:00:00Z");

describe("a shared game's words", () => {
  it("says the time as a UK clock shows it", () => {
    expect(clock("2027-01-02T18:00:00Z")).toBe("6pm");
    expect(clock("2027-07-03T17:30:00Z")).toBe("6:30pm");
    expect(clock("2027-01-02T00:00:00Z")).toBe("12am");
  });
  it("names the day the way people do", () => {
    expect(whenLine("2026-12-27T21:00:00Z", now)).toBe("Today at 9pm");
    expect(whenLine("2026-12-28T18:00:00Z", now)).toBe("Tomorrow at 6pm");
    expect(whenLine("2027-01-02T18:00:00Z", now)).toBe("Saturday at 6pm");
    expect(whenLine("2027-01-03T18:00:00Z", now)).toBe("Sunday 3 January at 6pm");
    expect(longDay("2027-01-16T18:00:00Z")).toBe("Saturday 16 January");
  });
  it("counts the spots", () => {
    expect(spotsLine(3, 4)).toBe("Three in, one spot left");
    expect(spotsLine(1, 4)).toBe("One in, three spots left");
    expect(spotsLine(4, 4)).toBe("Four in, game full");
  });
  it("only names a site for a plain https link", () => {
    expect(siteOf("https://www.playtomic.com/x")).toBe("playtomic.com");
    expect(siteOf("https://playtomic.com@evil.example/x")).toBeNull();
    expect(siteOf("javascript:alert(1)")).toBeNull();
  });
  it("knows a link code from anything else", () => {
    expect(isGameCode("abcDEF1234567890abcd")).toBe(true);
    expect(isGameCode("../admin")).toBe(false);
  });
  it("explains why a name didn't go through", () => {
    expect(guestProblem("ok")).toBeNull();
    expect(guestProblem("already")).toBeNull();
    expect(guestProblem("length")).toMatch(/2 to 20/);
    expect(guestProblem(null)).toMatch(/Try again/);
  });
});
