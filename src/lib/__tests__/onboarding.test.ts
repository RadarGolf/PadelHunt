import { describe, expect, it } from "vitest";
import { defaultMapFilters, parseWelcomeForm } from "../onboarding";

function form(values: Record<string, string>) {
  const f = new FormData();
  for (const [k, v] of Object.entries(values)) f.set(k, v);
  return f;
}

describe("parseWelcomeForm", () => {
  it("reads answers and leaves blanks empty", () => {
    const r = parseWelcomeForm(
      form({
        handle: "@Smash_99",
        home_area_id: "12",
        play_level: "improver",
        court_preference: "",
        travel_miles: "25",
      }),
    );
    expect(r).toEqual({
      ok: true,
      data: {
        handle: "Smash_99",
        display_name: "",
        home_area_id: 12,
        play_frequency: null,
        play_level: "improver",
        court_preference: null,
        heard_from: null,
        travel_miles: 25,
      },
    });
  });
  it("rejects bad usernames and unknown answers", () => {
    expect(parseWelcomeForm(form({ handle: "no spaces" }))).toMatchObject({ ok: false });
    expect(parseWelcomeForm(form({ handle: "ok_name", play_level: "pro" }))).toMatchObject({ ok: false });
  });
});

describe("defaultMapFilters", () => {
  it("turns answers into starting map filters", () => {
    expect(defaultMapFilters({ court_preference: "indoor", travel_miles: 10 })).toEqual({
      facilities: ["indoor"],
      radiusMiles: 10,
    });
    expect(defaultMapFilters({ court_preference: "either", travel_miles: null })).toEqual({
      facilities: [],
      radiusMiles: null,
    });
    expect(defaultMapFilters(null)).toEqual({ facilities: [], radiusMiles: null });
  });
});
