import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/env", () => ({ publicEnv: { NEXT_PUBLIC_SITE_URL: "https://padel-hunt.vercel.app" } }));
const { clubPathFromQr } = await import("@/lib/scan-url");

describe("clubPathFromQr", () => {
  it("accepts our own stand addresses", () => {
    expect(
      clubPathFromQr("https://padel-hunt.vercel.app/s/agri-padel/AGRICODE12345678", "http://localhost:3000"),
    ).toBe("/s/agri-padel/AGRICODE12345678");
    expect(clubPathFromQr("http://localhost:3000/s/agri-padel/ABC123", "http://localhost:3000")).toBe(
      "/s/agri-padel/ABC123",
    );
    expect(clubPathFromQr(" https://padelhunt.co.uk/s/x/y/ ", "https://padelhunt.co.uk")).toBe("/s/x/y");
  });
  it("refuses anything else", () => {
    expect(clubPathFromQr("https://evil.example/s/agri-padel/CODE", "https://padelhunt.co.uk")).toBeNull();
    expect(clubPathFromQr("https://padelhunt.co.uk/clubs/agri-padel", "https://padelhunt.co.uk")).toBeNull();
    expect(clubPathFromQr("javascript:alert(1)", "https://padelhunt.co.uk")).toBeNull();
    expect(clubPathFromQr("just text", "https://padelhunt.co.uk")).toBeNull();
  });
});
