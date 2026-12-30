import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { coinState, coinTips } from "@/lib/club-coins";

vi.mock("@/lib/env", () => ({ publicEnv: {} }));

const coins = { logo_path: "1/logo/a.png", folder: "1/abcdef12", notes: [], design: 1 };

describe("club coins", () => {
  it("knows where a logo has got to", () => {
    expect(coinState(null, coins)).toBe("none");
    expect(coinState("1/logo/a.png", null)).toBe("making");
    expect(coinState("1/logo/b.png", coins)).toBe("making");
    expect(coinState("1/logo/a.png", { ...coins, design: 0 })).toBe("making");
    expect(coinState("1/logo/a.png", coins)).toBe("ready");
    expect(coinState("1/logo/a.png", { ...coins, folder: null })).toBe("failed");
  });

  it("has a tip for every note the logo script can leave", () => {
    const py = readFileSync("scripts/club-coins/logo.py", "utf8");
    const notes = [...py.matchAll(/notes\.append\(f?"([^"]+)"/g)].map((m) => m[1]!);
    expect(notes.length).toBeGreaterThan(3);
    for (const n of notes) expect(coinTips([n]), n).toHaveLength(1);
    expect(coinTips([])).toEqual([]);
  });
});
