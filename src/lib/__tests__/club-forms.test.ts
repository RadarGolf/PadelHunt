import { describe, expect, it } from "vitest";
import { normaliseInstagram, parseDetails, parseHours, pdfSafe } from "@/lib/club-forms";

function form(values: Record<string, string>) {
  const f = new FormData();
  for (const [k, v] of Object.entries(values)) f.set(k, v);
  return f;
}

describe("parseDetails", () => {
  it("cleans up urls, handles and court counts", () => {
    const r = parseDetails(
      form({ description: "  Great club ", website_url: "padelclub.co.uk", booking_url: "", instagram_handle: "@padel.club", indoor_courts: "6", outdoor_courts: "" }),
    );
    expect(r.success).toBe(true);
    expect(r.data).toEqual({
      description: "Great club",
      website_url: "https://padelclub.co.uk",
      booking_url: null,
      instagram_handle: "padel.club",
      indoor_courts: 6,
      outdoor_courts: null,
      price_from_pence: null,
      public_phone: null,
    });
  });
  it("reads the court price in pounds and a public phone", () => {
    const r = parseDetails(form({ price_from: "£24.50", public_phone: "0113 496 0000" }));
    expect(r.success).toBe(true);
    expect(r.data?.price_from_pence).toBe(2450);
    expect(r.data?.public_phone).toBe("0113 496 0000");
    expect(parseDetails(form({ price_from: "cheap" })).success).toBe(false);
    expect(parseDetails(form({ public_phone: "call us" })).success).toBe(false);
  });
  it("rejects junk", () => {
    expect(parseDetails(form({ indoor_courts: "-1" })).success).toBe(false);
    expect(parseDetails(form({ website_url: "javascript:alert(1)" })).success).toBe(false);
    expect(parseDetails(form({ instagram_handle: "not a handle!" })).success).toBe(false);
  });
});

describe("normaliseInstagram", () => {
  it("accepts profile urls", () => expect(normaliseInstagram("https://www.instagram.com/padelhunt/")).toBe("padelhunt"));
});

describe("parseHours", () => {
  it("reads open, closed and unknown days", () => {
    const r = parseHours(form({ "opens-0": "07:00", "closes-0": "22:00", "closed-6": "on" }));
    expect(r.error).toBeUndefined();
    expect(r.rows).toEqual([
      { weekday: 0, opens: "07:00", closes: "22:00", closed: false },
      { weekday: 6, opens: null, closes: null, closed: true },
    ]);
  });
  it("needs both times", () => {
    expect(parseHours(form({ "opens-2": "07:00" })).error).toMatch(/Wednesday/);
  });
});

describe("pdfSafe", () => {
  it("keeps names printable", () => expect(pdfSafe("Café ‘Padel’ – Club 🎾")).toBe("Cafe 'Padel' - Club "));
});
