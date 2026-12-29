/**
 * Quest rules: what counts towards a quest. Stored as JSON in quests.rule and worked out by the
 * database (quest_progress_for). The Quest Builder edits them with plain form fields.
 */

export const COUNTS = {
  clubs: "Different clubs",
  visits: "Visits (scans on different days)",
  days: "Different days with a scan",
  counties: "Different counties",
  groups: "Types of club, from the groups below",
  streak: "A streak of back-to-back days, weeks or months",
  complete_areas: "Counties or towns where every partner club is collected",
  meetups: "Meet-ups: scans where friends scanned the same club",
  invites: "Friends invited who then scan a club",
  swaps: "Home club swaps with a friend in the same month",
  together: "Crew mates at one club on one day",
  matches: "Crew Matches played",
  match_wins: "Crew Matches won",
  match_clubs: "Different clubs played a Crew Match at",
  match_same_rival: "Wins against the same Rival",
} as const;
export type Count = keyof typeof COUNTS;

/** Counted from confirmed Crew Matches, not scans, so club and time filters don't apply. */
export const MATCH_COUNTS: readonly Count[] = ["matches", "match_wins", "match_clubs", "match_same_rival"];
export const MATCH_KINDS = { "": "Any Crew Match", crew: "Inside their own Crew", rival: "Against a Rival", league: "In a City League" } as const;

/** What a Crew Quest can count: anything that makes sense for a whole crew's scans. */
export const CREW_COUNTS: readonly Count[] = ["clubs", "visits", "days", "counties", "groups", "streak", "together"];

/** Club filters that depend on one player (their home, friends or badges), so a crew can't use them. */
const PLAYER_CLUB_FILTERS = [
  "home",
  "min_miles_from_home",
  "max_miles_from_home",
  "badge",
  "friend_scanned",
  "first_scanners",
] as const;

/** Why a rule can't be used for this kind of quest, or null when it can. The database checks the same. */
export function audienceProblem(rule: QuestRule, audience: "player" | "crew"): string | null {
  const count = rule.count ?? "clubs";
  if (audience === "player")
    return count === "together" ? "“Crew mates at one club” only works for Crew Quests." : null;
  if (!CREW_COUNTS.includes(count)) return `A Crew Quest can't count “${COUNTS[count]}”.`;
  if (PLAYER_CLUB_FILTERS.some((k) => rule.club?.[k] !== undefined))
    return "Crew Quests can't use home, distance from home, club badge, friends or “among the first” filters.";
  return null;
}

export const PERIODS = {
  "": "Any time",
  day: "In one day",
  weekend: "In one weekend (Saturday and Sunday)",
  week: "In one week (Monday to Sunday)",
  month: "In one calendar month",
} as const;

export const STREAK_UNITS = { day: "days", week: "weeks", month: "months" } as const;

export const HOMES = {
  "": "Anywhere",
  area: "In the player's home town or city",
  county: "In the player's home county",
  neighbours: "In counties that border the player's county",
  club: "The player's home club",
  friend_home_club: "A friend's home club",
} as const;

export const BADGES = { "": "Any visit", bronze: "Bronze (first visit)", silver: "Silver", gold: "Gold" } as const;
export const FRIEND_SCANNED = {
  "": "Doesn't matter",
  any: "A friend has scanned it too",
  before: "A friend scanned it first",
} as const;

/** Scans made at a club's own event. These match the kinds clubs pick on their dashboard. */
export const SCAN_EVENTS = {
  "": "Any scan",
  any: "Any club event",
  americano: "An Americano",
  social: "A social",
  women: "A women's session",
  beginners: "A beginners' session",
  coaching: "Coaching",
  tournament: "A tournament",
  open_day: "An open day",
} as const;

export const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] as const;
export const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
] as const;

/** Tags every club can have besides its facilities (worked out from its details). */
export const DERIVED_TAGS: Record<string, string> = {
  indoor: "Indoor courts",
  outdoor: "Outdoor courts",
  england: "England",
  scotland: "Scotland",
  wales: "Wales",
  "northern-ireland": "Northern Ireland",
  "west-coast": "West coast",
  "east-coast": "East coast",
  "inside-m25": "Inside the M25",
  island: "On an island",
  partner: "Partner club",
};

export type QuestRule = {
  count?: Count;
  /** Match counts only: which kind of match. */
  match?: Exclude<keyof typeof MATCH_KINDS, "">;
  goal?: "target" | "all";
  min_all?: number;
  per?: "day" | "weekend" | "week" | "month";
  streak_unit?: "day" | "week" | "month";
  streak_same_club?: boolean;
  area_kind?: "county" | "city";
  groups?: string[][];
  meet_minutes?: number;
  meet_friends?: number;
  club?: {
    tags_any?: string[];
    tags_all?: string[];
    tags_none?: string[];
    area_id?: number;
    home?: Exclude<keyof typeof HOMES, "">;
    quest_list?: boolean;
    min_courts?: number;
    max_coast_miles?: number;
    min_miles_from_home?: number;
    max_miles_from_home?: number;
    badge?: "bronze" | "silver" | "gold";
    friend_scanned?: "any" | "before";
    first_scanners?: number;
  };
  scan?: {
    from_time?: string;
    to_time?: string;
    weekdays?: number[];
    month?: number;
    from_day?: number;
    to_day?: number;
    new_club_only?: boolean;
    joined_within_days?: number;
    event?: Exclude<keyof typeof SCAN_EVENTS, "">;
  };
};

const TAG = /^[a-z0-9-]{1,40}$/;
const TIME = /^([01][0-9]|2[0-3]):[0-5][0-9]$/;

type Result = { ok: true; rule: QuestRule } | { ok: false; error: string };

/** Builds a rule from the Quest Builder's form fields. Empty fields are left out. */
export function parseRuleForm(form: FormData): Result {
  const s = (k: string) => String(form.get(k) ?? "").trim();
  const on = (k: string) => form.get(k) === "on";
  const errors: string[] = [];
  const num = (k: string, label: string, min: number, max: number, integer = true) => {
    const v = s(k);
    if (!v) return undefined;
    const n = Number(v);
    if (!Number.isFinite(n) || n < min || n > max || (integer && !Number.isInteger(n))) {
      errors.push(`${label} must be ${integer ? "a whole number " : ""}from ${min} to ${max}.`);
      return undefined;
    }
    return n;
  };
  const tags = (k: string) => {
    const list = [...new Set(form.getAll(k).map((v) => String(v).trim()))].filter(Boolean);
    const bad = list.find((t) => !TAG.test(t));
    if (bad) errors.push(`“${bad}” isn't a club type.`);
    return list.length ? list : undefined;
  };

  const count = (s("count") || "clubs") as Count;
  if (!(count in COUNTS)) return { ok: false, error: "Pick what counts." };
  const rule: QuestRule = { count };
  if (MATCH_COUNTS.includes(count)) {
    const kind = s("match");
    if (!kind) return { ok: true, rule };
    if (!(kind in MATCH_KINDS)) return { ok: false, error: "Pick a kind of match." };
    if (count === "match_same_rival" && kind === "crew") return { ok: false, error: "A Rival is another Crew, so pick Rival or League matches." };
    return { ok: true, rule: { count, match: kind as QuestRule["match"] } };
  }

  if (s("goal") === "all") {
    if (count !== "clubs") errors.push("“Every matching club” only works when counting different clubs.");
    rule.goal = "all";
  }
  const minAll = num("min_all", "The fewest clubs", 1, 1000);
  if (minAll && (rule.goal === "all" || count === "complete_areas")) rule.min_all = minAll;

  const per = s("per");
  if (per) {
    if (!(per in PERIODS)) errors.push("Pick a time period.");
    else if (!["clubs", "visits", "days", "counties", "groups"].includes(count))
      errors.push("“In one day/weekend/week/month” works with clubs, visits, days, counties or club types.");
    else rule.per = per as QuestRule["per"];
  }

  if (count === "streak") {
    const unit = s("streak_unit") || "day";
    if (!(unit in STREAK_UNITS)) errors.push("Pick days, weeks or months for the streak.");
    else rule.streak_unit = unit as QuestRule["streak_unit"];
    if (on("streak_same_club")) rule.streak_same_club = true;
  }
  if (count === "complete_areas") rule.area_kind = s("area_kind") === "city" ? "city" : "county";
  if (count === "meetups") {
    rule.meet_friends = num("meet_friends", "Friends needed", 1, 20) ?? 1;
    const minutes = num("meet_minutes", "Minutes apart", 1, 1440);
    if (minutes) rule.meet_minutes = minutes;
  }
  if (count === "groups") {
    const groups = s("groups")
      .split(/\n+/)
      .map((line) =>
        [
          ...new Set(
            line
              .split(/,|\bor\b/)
              .map((t) => t.trim().toLowerCase())
              .filter(Boolean),
          ),
        ],
      )
      .filter((g) => g.length);
    if (!groups.length) errors.push("Add at least one group of club types, one per line.");
    const bad = groups.flat().find((t) => !TAG.test(t));
    if (bad) errors.push(`“${bad}” isn't a club type.`);
    rule.groups = groups;
  }

  const club: NonNullable<QuestRule["club"]> = {};
  const tagsAny = tags("tags_any");
  if (tagsAny) club.tags_any = tagsAny;
  const tagsAll = tags("tags_all");
  if (tagsAll) club.tags_all = tagsAll;
  const tagsNone = tags("tags_none");
  if (tagsNone) club.tags_none = tagsNone;
  const area = num("area_id", "Area", 1, Number.MAX_SAFE_INTEGER);
  if (area) club.area_id = area;
  const home = s("home");
  if (home) {
    if (!(home in HOMES)) errors.push("Pick where the clubs are.");
    else club.home = home as NonNullable<QuestRule["club"]>["home"];
  }
  if (on("quest_list")) club.quest_list = true;
  const minCourts = num("min_courts", "Fewest courts", 1, 100);
  if (minCourts) club.min_courts = minCourts;
  const coast = num("max_coast_miles", "Miles from the coast", 0, 200, false);
  if (coast !== undefined) club.max_coast_miles = coast;
  const minMiles = num("min_miles_from_home", "Miles from home (at least)", 1, 1000, false);
  if (minMiles) club.min_miles_from_home = minMiles;
  const maxMiles = num("max_miles_from_home", "Miles from home (at most)", 1, 1000, false);
  if (maxMiles) club.max_miles_from_home = maxMiles;
  if (minMiles && maxMiles && minMiles >= maxMiles)
    errors.push("“At least” miles from home must be less than “at most”.");
  const badge = s("badge");
  if (badge) {
    if (!(badge in BADGES)) errors.push("Pick a badge tier.");
    else club.badge = badge as NonNullable<QuestRule["club"]>["badge"];
  }
  const friend = s("friend_scanned");
  if (friend) {
    if (!(friend in FRIEND_SCANNED)) errors.push("Pick a friends option.");
    else club.friend_scanned = friend as NonNullable<QuestRule["club"]>["friend_scanned"];
  }
  const first = num("first_scanners", "First players", 1, 1000);
  if (first) club.first_scanners = first;
  if (Object.keys(club).length) rule.club = club;

  const scan: NonNullable<QuestRule["scan"]> = {};
  const from = s("from_time");
  const to = s("to_time");
  if (from || to) {
    if (!TIME.test(from) || !TIME.test(to)) errors.push("Give both times, like 20:00 and 05:00.");
    else if (from === to) errors.push("The start and end times must be different.");
    else Object.assign(scan, { from_time: from, to_time: to });
  }
  const days = [...new Set(form.getAll("weekdays").map(Number))].filter((d) => d >= 1 && d <= 7).sort();
  if (days.length && days.length < 7) scan.weekdays = days;
  const month = num("month", "Month", 1, 12);
  if (month) scan.month = month;
  const fromDay = num("from_day", "From day", 1, 31);
  const toDay = num("to_day", "To day", 1, 31);
  if (fromDay && toDay && fromDay > toDay) errors.push("The first day of the month must come before the last.");
  if (fromDay) scan.from_day = fromDay;
  if (toDay) scan.to_day = toDay;
  if (on("new_club_only")) scan.new_club_only = true;
  const joined = num("joined_within_days", "Days after joining", 1, 365);
  if (joined) scan.joined_within_days = joined;
  const event = s("event");
  if (event) {
    if (!(event in SCAN_EVENTS)) errors.push("Pick a kind of club event.");
    else scan.event = event as NonNullable<QuestRule["scan"]>["event"];
  }
  if (Object.keys(scan).length) rule.scan = scan;

  if (rule.goal === "all" && !rule.club)
    errors.push("“Every matching club” needs at least one club filter, or it would mean every club in the UK.");
  if (count === "complete_areas" && rule.per) delete rule.per;

  return errors.length ? { ok: false, error: errors[0] } : { ok: true, rule };
}

/** What the progress bar counts, for players: "3 of 5 clubs". */
export function ruleUnit(rule: QuestRule | null | undefined, n = 2): string {
  const plural = (one: string, many: string) => (n === 1 ? one : many);
  switch (rule?.count ?? "clubs") {
    case "visits":
      return plural("visit", "visits");
    case "days":
      return plural("day", "days");
    case "counties":
      return plural("county", "counties");
    case "groups":
      return plural("type", "types");
    case "streak": {
      const unit = rule?.streak_unit ?? "day";
      return `${plural(unit, STREAK_UNITS[unit])} in a row`;
    }
    case "complete_areas":
      return rule?.area_kind === "city"
        ? plural("town swept", "towns swept")
        : plural("county swept", "counties swept");
    case "meetups":
      return plural("meet-up", "meet-ups");
    case "invites":
      return plural("friend", "friends");
    case "swaps":
      return plural("swap", "swaps");
    case "together":
      return plural("hunter together", "hunters together");
    case "matches":
      return plural("match", "matches");
    case "match_wins":
    case "match_same_rival":
      return plural("win", "wins");
    default:
      return plural("club", "clubs");
  }
}

/** Why a home quest hasn't started, so the card can tell the player what to do. */
export function ruleNeeds(rule: QuestRule | null | undefined): "home_club" | "home_town" | "friends" | null {
  const home = rule?.club?.home;
  if (home === "club" || rule?.club?.min_miles_from_home || rule?.club?.max_miles_from_home || rule?.count === "swaps")
    return "home_club";
  if (home === "area" || home === "county" || home === "neighbours") return "home_town";
  if (home === "friend_home_club" || rule?.club?.friend_scanned || rule?.count === "meetups") return "friends";
  return null;
}

const list = (tags: string[], label: (t: string) => string, joiner: string) => tags.map(label).join(joiner);

/** One line for admins: "Different clubs · indoor or outdoor · in one day". */
export function describeRule(rule: QuestRule, tagLabel: (t: string) => string = (t) => DERIVED_TAGS[t] ?? t): string {
  const parts: string[] = [COUNTS[rule.count ?? "clubs"]];
  if (rule.match) parts.push(MATCH_KINDS[rule.match].toLowerCase());
  if (rule.goal === "all") parts.push("every matching partner club");
  if (rule.per) parts.push(PERIODS[rule.per].toLowerCase());
  if (rule.count === "streak") parts.push(`${STREAK_UNITS[rule.streak_unit ?? "day"]}${rule.streak_same_club ? ", same club" : ""}`);
  if (rule.groups?.length) parts.push(rule.groups.map((g) => list(g, tagLabel, " or ")).join(" + "));
  const c = rule.club;
  if (c?.tags_any) parts.push(list(c.tags_any, tagLabel, " or "));
  if (c?.tags_all) parts.push(list(c.tags_all, tagLabel, " and "));
  if (c?.tags_none) parts.push(`not ${list(c.tags_none, tagLabel, " or ")}`);
  if (c?.area_id) parts.push("in one area");
  if (c?.home) parts.push(HOMES[c.home].toLowerCase());
  if (c?.quest_list) parts.push("clubs on the list");
  if (c?.min_courts) parts.push(`${c.min_courts}+ courts`);
  if (c?.max_coast_miles !== undefined) parts.push(`within ${c.max_coast_miles} miles of the coast`);
  if (c?.min_miles_from_home) parts.push(`${c.min_miles_from_home}+ miles from home`);
  if (c?.max_miles_from_home) parts.push(`within ${c.max_miles_from_home} miles of home`);
  if (c?.badge) parts.push(`${c.badge} badge`);
  if (c?.friend_scanned) parts.push(FRIEND_SCANNED[c.friend_scanned].toLowerCase());
  if (c?.first_scanners) parts.push(`among the first ${c.first_scanners} to scan`);
  const s = rule.scan;
  if (s?.from_time) parts.push(`${s.from_time}–${s.to_time}`);
  if (s?.weekdays) parts.push(s.weekdays.map((d) => WEEKDAYS[d - 1]).join(", "));
  if (s?.month) parts.push(MONTHS[s.month - 1]);
  if (s?.from_day || s?.to_day) parts.push(`days ${s.from_day ?? 1}–${s.to_day ?? 31}`);
  if (s?.event) parts.push(s.event === "any" ? "at a club event" : `at ${SCAN_EVENTS[s.event].replace(/^[A-Z]n? /, (w) => w.toLowerCase()).replace(/^Coaching/, "coaching")}`);
  if (s?.new_club_only) parts.push("new clubs only");
  if (s?.joined_within_days) parts.push(`within ${s.joined_within_days} days of the club joining`);
  return parts.join(" · ");
}

/** True when the rule depends on club facts that only staff fill in, so admins know to check data. */
export function ruleClubFacts(rule: QuestRule): string[] {
  const facts = new Set<string>();
  const all = [
    ...(rule.club?.tags_any ?? []),
    ...(rule.club?.tags_all ?? []),
    ...(rule.groups ?? []).flat(),
  ];
  for (const t of all) {
    if (t === "west-coast" || t === "east-coast") facts.add("coast side");
    if (t === "inside-m25") facts.add("inside the M25");
    if (t === "island") facts.add("island");
  }
  if (rule.club?.max_coast_miles !== undefined) facts.add("miles from the coast");
  if (rule.club?.home === "neighbours") facts.add("county neighbours");
  return [...facts];
}
