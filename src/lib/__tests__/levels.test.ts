import { describe, expect, it } from "vitest";
import { levelProgress, parseLevelsForm } from "../levels";

function form(values: Record<string, string>) {
  const f = new FormData();
  for (const [k, v] of Object.entries(values)) f.set(k, v);
  return f;
}

describe("parseLevelsForm", () => {
  it("renumbers levels in XP order and drops empty rows", () => {
    const r = parseLevelsForm(
      form({
        xp_1: "0",
        coins_1: "50",
        xp_2: "500",
        coins_2: "100",
        title_2: "Rookie",
        xp_3: "",
        xp_4: "200",
        coins_4: "1,000",
      }),
    );
    expect(r).toEqual({
      ok: true,
      rows: [
        { level: 1, xp_required: 0, coins: 0, title: null },
        { level: 2, xp_required: 200, coins: 1000, title: null },
        { level: 3, xp_required: 500, coins: 100, title: "Rookie" },
      ],
    });
  });

  it("rejects bad tables", () => {
    expect(parseLevelsForm(form({ xp_1: "0" }))).toEqual({ ok: false, error: "Keep at least two levels." });
    expect(parseLevelsForm(form({ xp_1: "10", xp_2: "20" }))).toEqual({
      ok: false,
      error: "Level 1 must start at 0 XP.",
    });
    expect(parseLevelsForm(form({ xp_1: "0", xp_2: "20", xp_3: "20" }))).toMatchObject({ ok: false });
    expect(parseLevelsForm(form({ xp_1: "0", xp_2: "1.5" }))).toMatchObject({ ok: false });
  });
});

describe("levelProgress", () => {
  it("is a fraction of the way to the next level", () => {
    expect(levelProgress(350, 200, 500)).toBe(0.5);
    expect(levelProgress(30000, 25000, null)).toBe(1);
  });
});
