import { describe, expect, it } from "vitest";
import { monthLabel, parseReviewForm, starString } from "../reviews";

function form(values: Record<string, string>) {
  const f = new FormData();
  for (const [k, v] of Object.entries(values)) f.set(k, v);
  return f;
}

describe("parseReviewForm", () => {
  it("needs overall stars", () => {
    expect(parseReviewForm(form({ body: "Nice" }))).toEqual({
      ok: false,
      error: "Give the club an overall star rating",
    });
    expect(parseReviewForm(form({ overall: "" }))).toEqual({
      ok: false,
      error: "Give the club an overall star rating",
    });
  });

  it("reads a full review", () => {
    const r = parseReviewForm(
      form({
        overall: "4",
        courts: "5",
        facilities: "",
        atmosphere: "3",
        value: "",
        body: "  Great courts.  ",
        played: "2026-11",
      }),
    );
    expect(r).toEqual({
      ok: true,
      data: {
        overall: 4,
        courts: 5,
        facilities: null,
        atmosphere: 3,
        value: null,
        body: "Great courts.",
        playedMonth: "2026-11-01",
      },
    });
  });

  it("rejects stars out of range and bad months", () => {
    expect(parseReviewForm(form({ overall: "6" }))).toMatchObject({ ok: false });
    expect(parseReviewForm(form({ overall: "4", courts: "0" }))).toEqual({
      ok: false,
      error: "Stars go from 1 to 5",
    });
    expect(parseReviewForm(form({ overall: "4", played: "2026-13" }))).toEqual({
      ok: false,
      error: "Pick the month you played",
    });
  });

  it("limits the length of the text", () => {
    expect(parseReviewForm(form({ overall: "3", body: "x".repeat(1501) }))).toEqual({
      ok: false,
      error: "Keep your review under 1,500 characters",
    });
  });
});

describe("display helpers", () => {
  it("formats months and stars", () => {
    expect(monthLabel("2026-11-01")).toBe("November 2026");
    expect(monthLabel(null)).toBeNull();
    expect(starString(4)).toBe("★★★★☆");
    expect(starString(4.6)).toBe("★★★★★");
  });
});
