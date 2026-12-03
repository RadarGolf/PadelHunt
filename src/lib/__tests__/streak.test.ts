import { describe, expect, it } from "vitest";
import { weekStreak } from "../streak";

describe("weekStreak", () => {
  // 2026-12-03 is a Thursday; its week starts Monday 2026-11-30.
  const today = "2026-12-03";

  it("counts back-to-back weeks including this one", () => {
    const r = weekStreak(["2026-12-01", "2026-11-23", "2026-11-22", "2026-11-16"], today);
    expect(r.streak).toBe(3);
  });

  it("keeps the streak alive when this week has no scan yet", () => {
    expect(weekStreak(["2026-11-24", "2026-11-17"], today).streak).toBe(2);
  });

  it("breaks on a missed week", () => {
    expect(weekStreak(["2026-12-02", "2026-11-16"], today).streak).toBe(1);
    expect(weekStreak(["2026-11-16"], today).streak).toBe(0);
  });

  it("treats Sunday as the end of the week", () => {
    expect(weekStreak(["2026-11-29"], "2026-11-30").streak).toBe(1);
  });

  it("lists the last weeks, ending with this one", () => {
    const { weeks } = weekStreak(["2026-12-03"], today, 3);
    expect(weeks).toEqual([
      { week: "2026-11-16", scanned: false, current: false },
      { week: "2026-11-23", scanned: false, current: false },
      { week: "2026-11-30", scanned: true, current: true },
    ]);
  });
});
