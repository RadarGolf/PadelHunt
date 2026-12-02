import { describe, expect, it } from "vitest";
import { parseCodes } from "@/lib/reward-codes";

describe("parseCodes", () => {
  it("reads lines and commas, drops duplicates and junk", () => {
    expect(parseCodes("PDH-001\nPDH-002, PDH-001\n\nab\r\nPDH-003")).toEqual({ codes: ["PDH-001", "PDH-002", "PDH-003"], skipped: 2 });
  });
});
