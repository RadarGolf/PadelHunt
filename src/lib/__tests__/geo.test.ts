import { describe, expect, it } from "vitest";
import { distanceMetres, formatMiles, normalisePostcode } from "@/lib/geo";

describe("geo", () => {
  it("measures Manchester to Leeds at roughly 36 miles", () => {
    const m = distanceMetres({ lat: 53.4808, lng: -2.2426 }, { lat: 53.8008, lng: -1.5491 });
    expect(m / 1609.344).toBeGreaterThan(33);
    expect(m / 1609.344).toBeLessThan(39);
  });
  it("formats miles", () => {
    expect(formatMiles(804)).toBe("0.5 mi");
    expect(formatMiles(40_000)).toBe("25 mi");
  });
  it.each([
    ["m125bt", "M12 5BT"],
    [" sw1a 1aa ", "SW1A 1AA"],
    ["LS22", "LS22"],
    ["Manchester", null],
  ])("normalises %s", (input, out) => {
    expect(normalisePostcode(input)).toBe(out);
  });
});
