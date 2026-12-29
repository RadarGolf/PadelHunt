import { describe, expect, it } from "vitest";
import { describeRule, parseRuleForm, ruleClubFacts, ruleNeeds, ruleUnit } from "../quest-rules";

function form(fields: Record<string, string | string[]>) {
  const f = new FormData();
  for (const [k, v] of Object.entries(fields)) for (const x of Array.isArray(v) ? v : [v]) f.append(k, x);
  return f;
}
const rule = (fields: Record<string, string | string[]>) => {
  const r = parseRuleForm(form(fields));
  if (!r.ok) throw new Error(r.error);
  return r.rule;
};

describe("parseRuleForm", () => {
  it("defaults to counting clubs", () => expect(rule({})).toEqual({ count: "clubs" }));

  it("builds Night Owl", () =>
    expect(rule({ from_time: "20:00", to_time: "05:00" })).toEqual({
      count: "clubs",
      scan: { from_time: "20:00", to_time: "05:00" },
    }));

  it("builds Lunch Break Legend with weekdays", () =>
    expect(rule({ from_time: "12:00", to_time: "14:00", weekdays: ["5", "1", "2", "3", "4"] }).scan).toEqual({
      from_time: "12:00",
      to_time: "14:00",
      weekdays: [1, 2, 3, 4, 5],
    }));

  it("drops all seven weekdays (same as every day)", () =>
    expect(rule({ weekdays: ["1", "2", "3", "4", "5", "6", "7"] })).toEqual({ count: "clubs" }));

  it("builds Pick 'n' Mix groups", () =>
    expect(rule({ count: "groups", groups: "indoor\noutdoor\nsingles\nfarm\nrestaurant, cafe" }).groups).toEqual([
      ["indoor"],
      ["outdoor"],
      ["singles"],
      ["farm"],
      ["restaurant", "cafe"],
    ]));

  it("builds County Champion", () =>
    expect(rule({ goal: "all", min_all: "2", home: "county", badge: "gold" })).toEqual({
      count: "clubs",
      goal: "all",
      min_all: 2,
      club: { home: "county", badge: "gold" },
    }));

  it("builds streaks and meet-ups", () => {
    expect(rule({ count: "streak", streak_unit: "week", streak_same_club: "on" })).toEqual({
      count: "streak",
      streak_unit: "week",
      streak_same_club: true,
    });
    expect(rule({ count: "meetups", meet_friends: "3" })).toEqual({ count: "meetups", meet_friends: 3 });
  });

  it("keeps club type ticks", () =>
    expect(rule({ tags_any: ["bar", "cafe"], tags_none: ["outdoor"] }).club).toEqual({
      tags_any: ["bar", "cafe"],
      tags_none: ["outdoor"],
    }));

  it("explains mistakes", () => {
    const bad = (fields: Record<string, string | string[]>) => {
      const r = parseRuleForm(form(fields));
      return r.ok ? null : r.error;
    };
    expect(bad({ from_time: "20:00" })).toMatch(/both times/);
    expect(bad({ count: "visits", goal: "all", home: "club" })).toMatch(/different clubs/);
    expect(bad({ goal: "all" })).toMatch(/club filter/);
    expect(bad({ count: "groups" })).toMatch(/at least one group/);
    expect(bad({ count: "streak", per: "day" })).toMatch(/works with/);
    expect(bad({ min_miles_from_home: "50", max_miles_from_home: "10" })).toMatch(/less than/);
    expect(bad({ tags_any: ["Bad Tag!"] })).toMatch(/isn't a club type/);
    expect(bad({ min_courts: "0" })).toMatch(/from 1 to 100/);
  });
});

describe("club event quests", () => {
  const form = (event: string) => {
    const f = new FormData();
    f.set("count", "visits");
    f.set("event", event);
    return parseRuleForm(f);
  };
  it("keeps the kind of event, and leaves it out when any scan will do", () => {
    expect(form("americano")).toEqual({ ok: true, rule: { count: "visits", scan: { event: "americano" } } });
    expect(form("")).toEqual({ ok: true, rule: { count: "visits" } });
    expect(form("disco").ok).toBe(false);
  });
  it("describes it", () => {
    expect(describeRule({ count: "visits", scan: { event: "americano" } })).toContain("at an Americano");
    expect(describeRule({ count: "visits", scan: { event: "any" } })).toContain("at a club event");
  });
});

describe("rule helpers", () => {
  it("names the unit for players", () => {
    expect(ruleUnit({ count: "counties" })).toBe("counties");
    expect(ruleUnit({ count: "streak", streak_unit: "week" })).toBe("weeks in a row");
    expect(ruleUnit({ count: "visits" }, 1)).toBe("visit");
    expect(ruleUnit(null)).toBe("clubs");
  });
  it("says what a home quest needs", () => {
    expect(ruleNeeds({ club: { home: "club" } })).toBe("home_club");
    expect(ruleNeeds({ club: { min_miles_from_home: 100 } })).toBe("home_club");
    expect(ruleNeeds({ club: { home: "county" } })).toBe("home_town");
    expect(ruleNeeds({ count: "meetups" })).toBe("friends");
    expect(ruleNeeds({ count: "clubs" })).toBeNull();
  });
  it("describes rules for admins and flags club facts staff must fill in", () => {
    expect(describeRule({ count: "clubs", per: "day", club: { tags_any: ["indoor", "outdoor"] } })).toBe(
      "Different clubs · in one day · Indoor courts or Outdoor courts",
    );
    expect(ruleClubFacts({ count: "groups", groups: [["west-coast"], ["east-coast"]] })).toEqual(["coast side"]);
    expect(ruleClubFacts({ club: { max_coast_miles: 5 } })).toEqual(["miles from the coast"]);
  });
});

describe("match quests", () => {
  const form = (o: Record<string, string>) => {
    const f = new FormData();
    for (const [k, v] of Object.entries(o)) f.set(k, v);
    return f;
  };
  it("keeps the kind of match and leaves out club and time filters", () => {
    expect(parseRuleForm(form({ count: "match_wins", match: "rival", min_courts: "4" }))).toEqual({ ok: true, rule: { count: "match_wins", match: "rival" } });
    expect(parseRuleForm(form({ count: "matches", match: "" }))).toEqual({ ok: true, rule: { count: "matches" } });
  });
  it("won't look for a Rival inside your own Crew", () => {
    expect(parseRuleForm(form({ count: "match_same_rival", match: "crew" })).ok).toBe(false);
  });
  it("counts in matches and wins", () => {
    expect([ruleUnit({ count: "matches" }, 1), ruleUnit({ count: "match_wins" }, 3)]).toEqual(["match", "wins"]);
  });
});
