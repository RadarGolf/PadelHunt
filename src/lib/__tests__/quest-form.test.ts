import { describe, expect, it } from "vitest";
import { isoToUkDate, parseClubList, parseQuestForm, questStatus, slugify, ukDateToIso } from "@/lib/quest-form";

const form = (v: Record<string, string>) => {
  const f = new FormData();
  for (const [k, val] of Object.entries(v)) f.set(k, val);
  return f;
};

describe("UK dates", () => {
  it("uses GMT in winter and BST in summer", () => {
    expect(ukDateToIso("2027-01-01")).toBe("2027-01-01T00:00:00.000Z");
    expect(ukDateToIso("2027-07-01")).toBe("2027-06-30T23:00:00.000Z");
    expect(ukDateToIso("2027-01-31", true)).toBe("2027-02-01T00:00:00.000Z");
  });
  it("round-trips for the date inputs", () => {
    expect(isoToUkDate(ukDateToIso("2027-07-01"))).toBe("2027-07-01");
    expect(isoToUkDate(ukDateToIso("2027-07-31", true), true)).toBe("2027-07-31");
  });
});

describe("parseClubList", () => {
  it("accepts slugs and page addresses", () => {
    expect(parseClubList("rocket-padel\nhttps://padelhunt.co.uk/clubs/padel-social-club/\nrocket-padel")).toEqual([
      "rocket-padel",
      "padel-social-club",
    ]);
  });
});

describe("parseQuestForm", () => {
  it("builds a monthly hunt", () => {
    const r = parseQuestForm(
      form({ title: "January Hunt", kind: "clubs", cadence: "monthly", target: "3", starts: "2027-01-01", ends: "2027-01-31", only_scans_in_window: "on", clubs: "a-club b-club", published: "on" }),
    );
    expect(r.success).toBe(true);
    expect(r.data?.quest).toMatchObject({ slug: "january-hunt", starts_at: "2027-01-01T00:00:00.000Z", ends_at: "2027-02-01T00:00:00.000Z", published: true });
    expect(r.data?.clubSlugs).toEqual(["a-club", "b-club"]);
  });
  it("needs an area for area quests and a start date for window-only hunts", () => {
    expect(parseQuestForm(form({ title: "Leeds", kind: "area", cadence: "permanent", target: "5" })).success).toBe(false);
    expect(parseQuestForm(form({ title: "Hunt", kind: "total_clubs", cadence: "monthly", target: "1", only_scans_in_window: "on" })).success).toBe(false);
  });
});

describe("questStatus", () => {
  const now = new Date("2027-01-15T12:00:00Z");
  it("labels quests", () => {
    expect(questStatus({ published: false, starts_at: null, ends_at: null }, now)).toBe("draft");
    expect(questStatus({ published: true, starts_at: "2027-02-01T00:00:00Z", ends_at: null }, now)).toBe("scheduled");
    expect(questStatus({ published: true, starts_at: null, ends_at: "2027-01-01T00:00:00Z" }, now)).toBe("ended");
    expect(questStatus({ published: true, starts_at: null, ends_at: null }, now)).toBe("live");
  });
  it("slugifies", () => expect(slugify("Conquer Café & Bar!")).toBe("conquer-cafe-and-bar"));
});
