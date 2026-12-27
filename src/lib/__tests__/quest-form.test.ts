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
  it("builds a monthly hunt from a club list", () => {
    const r = parseQuestForm(
      form({ title: "January Hunt", count: "clubs", quest_list: "on", cadence: "monthly", target: "3", starts: "2027-01-01", ends: "2027-01-31", only_scans_in_window: "on", clubs: "a-club b-club", published: "on", coins: "25" }),
    );
    if (!r.success) throw new Error(r.error);
    expect(r.data.quest).toMatchObject({ slug: "january-hunt", starts_at: "2027-01-01T00:00:00.000Z", ends_at: "2027-02-01T00:00:00.000Z", published: true, coins: 25 });
    expect(r.data.quest.rule).toEqual({ count: "clubs", club: { quest_list: true } });
    expect(r.data.clubSlugs).toEqual(["a-club", "b-club"]);
  });
  it("needs clubs for a list quest and a start date for window-only hunts", () => {
    expect(parseQuestForm(form({ title: "Leeds", quest_list: "on", cadence: "permanent", target: "5" })).success).toBe(false);
    expect(parseQuestForm(form({ title: "Hunt", cadence: "monthly", target: "1", only_scans_in_window: "on" })).success).toBe(false);
  });
  it("keeps a poster colour only for featured quests", () => {
    const base = { title: "Winter Five", count: "clubs", cadence: "permanent", target: "5", featured_colour: "#167B77" };
    const plain = parseQuestForm(form(base));
    const featured = parseQuestForm(form({ ...base, featured_by: " Volley " }));
    if (!plain.success || !featured.success) throw new Error("should parse");
    expect(plain.data.quest).toMatchObject({ featured_by: null, featured_colour: null });
    expect(featured.data.quest).toMatchObject({ featured_by: "Volley", featured_colour: "#167B77" });
    expect(parseQuestForm(form({ ...base, featured_by: "Volley", featured_colour: "teal" })).success).toBe(false);
  });
  it("builds Crew Quests on glass, without steps", () => {
    const base = { title: "All In", audience: "crew", count: "together", cadence: "permanent", target: "4" };
    const r = parseQuestForm(form({ ...base, tiered: "on", tier_bronze: "2", tier_silver: "3" }));
    if (!r.success) throw new Error(r.error);
    expect(r.data.quest).toMatchObject({ audience: "crew", coin_style: "glass", tier_targets: null, target: 4 });
    const trophy = parseQuestForm(form({ ...base, coin_style: "trophy" }));
    if (!trophy.success) throw new Error(trophy.error);
    expect(trophy.data.quest.coin_style).toBe("trophy");
    expect(parseQuestForm(form({ ...base, target: "1" })).success).toBe(false);
  });
  it("keeps player rules out of Crew Quests and crew rules out of player quests", () => {
    const base = { title: "All In", cadence: "permanent", target: "4" };
    expect(parseQuestForm(form({ ...base, audience: "crew", count: "swaps" })).success).toBe(false);
    expect(parseQuestForm(form({ ...base, audience: "crew", count: "clubs", home: "club" })).success).toBe(false);
    expect(parseQuestForm(form({ ...base, count: "together" })).success).toBe(false);
    const plain = parseQuestForm(form({ ...base, count: "clubs" }));
    if (!plain.success) throw new Error(plain.error);
    expect(plain.data.quest).toMatchObject({ audience: "player", coin_style: "metal" });
  });
  it("reports rule mistakes", () => {
    const r = parseQuestForm(form({ title: "Night Owl", cadence: "permanent", target: "2", from_time: "20:00" }));
    expect(r.success).toBe(false);
    if (!r.success) expect(r.error).toMatch(/both times/);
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
