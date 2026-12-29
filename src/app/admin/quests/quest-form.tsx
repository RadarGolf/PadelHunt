"use client";

import { useState } from "react";
import { ActionForm } from "@/components/action-form";
import { COIN_STYLES, QUEST_AUDIENCES, QUEST_CADENCES } from "@/lib/quest-form";
import {
  BADGES,
  COUNTS,
  CREW_COUNTS,
  FRIEND_SCANNED,
  HOMES,
  MATCH_COUNTS,
  MATCH_KINDS,
  MONTHS,
  PERIODS,
  STREAK_UNITS,
  SCAN_EVENTS,
  WEEKDAYS,
  type Count,
  type QuestRule,
} from "@/lib/quest-rules";
import { saveQuest } from "./actions";

const input = "rounded-md border border-cream/20 bg-cream/5 px-3 py-2 text-sm";
const select = `${input} bg-ink-900`;
const box = "flex flex-col gap-4 rounded-lg border border-cream/10 p-4";
const legend = "px-1 text-base font-semibold";
const hint = "text-xs text-cream/50";

export type QuestFormValues = {
  id?: number;
  title: string;
  slug: string;
  description: string;
  category: string;
  audience: keyof typeof QUEST_AUDIENCES;
  coin_style: keyof typeof COIN_STYLES;
  cadence: keyof typeof QUEST_CADENCES;
  target: number;
  tier_targets: number[] | null;
  starts: string;
  ends: string;
  only_scans_in_window: boolean;
  published: boolean;
  pro_only: boolean;
  badge_id: string;
  reward_id: string;
  sort_order: number;
  xp: string;
  coins: string;
  clubs: string;
  featured_by: string;
  featured_colour: string;
  rule: QuestRule;
};

type Option = { id: number; label: string };
export type TagOption = { slug: string; label: string; group: string };

function Field({ label, children, note }: { label: string; children: React.ReactNode; note?: string }) {
  return (
    <label className="flex flex-col gap-1 text-sm">
      {label}
      {children}
      {note && <span className={hint}>{note}</span>}
    </label>
  );
}

const n = (v: number | undefined) => (v === undefined ? "" : String(v));

export function QuestForm({
  values,
  areas,
  badges,
  rewards,
  tags,
  categories,
}: {
  values: QuestFormValues;
  areas: { id: number; name: string; kind: string }[];
  badges: Option[];
  rewards: Option[];
  tags: TagOption[];
  categories: string[];
}) {
  const r = values.rule;
  const c = r.club ?? {};
  const s = r.scan ?? {};
  const [count, setCount] = useState<Count>(r.count ?? "clubs");
  const [cadence, setCadence] = useState(values.cadence);
  const [all, setAll] = useState(r.goal === "all");
  const [steps, setTiered] = useState(Boolean(values.tier_targets));
  const [audience, setAudience] = useState(values.audience);
  const [coinStyle, setCoinStyle] = useState(values.coin_style);
  const crew = audience === "crew";
  const byMatch = MATCH_COUNTS.includes(count);
  const tiered = steps && !crew;
  const [list, setList] = useState(Boolean(c.quest_list));
  const periodOk = ["clubs", "visits", "days", "counties", "groups"].includes(count);
  const tagGroups = [...new Set(tags.map((t) => t.group))];

  /** Crew Quests start on glass, and drop a count that only makes sense for one player. */
  function pickAudience(next: typeof audience) {
    setAudience(next);
    setCoinStyle(next === "crew" ? "glass" : "metal");
    if (next === "crew" ? !CREW_COUNTS.includes(count) : count === "together") setCount("clubs");
  }

  return (
    <ActionForm
      action={saveQuest}
      submit={values.id ? "Save quest" : "Create quest"}
      className="flex max-w-3xl flex-col gap-5"
    >
      {values.id && <input type="hidden" name="id" value={values.id} />}

      <fieldset className={box}>
        <legend className={legend}>Details</legend>
        <Field label="Title">
          <input name="title" required maxLength={80} defaultValue={values.title} className={input} />
        </Field>
        <Field label="Description (players see this)">
          <textarea name="description" rows={2} maxLength={1000} defaultValue={values.description} className={input} />
        </Field>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Group" note="Quests are listed under these headings.">
            <input name="category" list="quest-categories" maxLength={40} defaultValue={values.category} className={input} />
            <datalist id="quest-categories">
              {categories.map((g) => (
                <option key={g} value={g} />
              ))}
            </datalist>
          </Field>
          <Field label="When">
            <select
              name="cadence"
              value={cadence}
              onChange={(e) => setCadence(e.target.value as typeof cadence)}
              className={select}
            >
              {Object.entries(QUEST_CADENCES).map(([k, l]) => (
                <option key={k} value={k}>
                  {l}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Starts (optional)">
            <input name="starts" type="date" defaultValue={values.starts} className={input} />
          </Field>
          <Field label="Ends (optional, inclusive)">
            <input name="ends" type="date" defaultValue={values.ends} className={input} />
          </Field>
        </div>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            name="only_scans_in_window"
            defaultChecked={values.only_scans_in_window || (!values.id && cadence === "monthly")}
          />
          Only scans between the start and end dates count
        </label>
      </fieldset>

      <fieldset className={box}>
        <legend className={legend}>What counts</legend>
        <Field
          label="Who does it"
          note={
            crew
              ? "Every crew member's scans add up. When it's finished, the members who scanned at least once for it get the coin, XP and coins."
              : undefined
          }
        >
          <select
            name="audience"
            value={audience}
            onChange={(e) => pickAudience(e.target.value as typeof audience)}
            className={select}
          >
            {Object.entries(QUEST_AUDIENCES).map(([k, l]) => (
              <option key={k} value={k}>
                {l}
              </option>
            ))}
          </select>
        </Field>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Count">
            <select name="count" value={count} onChange={(e) => setCount(e.target.value as Count)} className={select}>
              {Object.entries(COUNTS)
                .filter(([k]) => (crew ? CREW_COUNTS.includes(k as Count) : k !== "together"))
                .map(([k, l]) => (
                  <option key={k} value={k}>
                    {l}
                  </option>
                ))}
            </select>
          </Field>
          {!all && (
            <Field label={tiered ? "How many for Gold (finishes the quest)" : "How many to finish"}>
              <input name="target" type="number" min={1} max={1000} required defaultValue={values.target} className={input} />
            </Field>
          )}
        </div>
        {!all && !crew && (
          <div className="flex flex-col gap-2">
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" name="tiered" checked={tiered} onChange={(e) => setTiered(e.target.checked)} />
              Bronze, Silver and Gold steps. The pin upgrades at each step and the XP and coins are split across them.
            </label>
            {tiered && (
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="How many for Bronze">
                  <input name="tier_bronze" type="number" min={1} max={999} required defaultValue={values.tier_targets?.[0] ?? ""} className={input} />
                </Field>
                <Field label="How many for Silver">
                  <input name="tier_silver" type="number" min={2} max={999} required defaultValue={values.tier_targets?.[1] ?? ""} className={input} />
                </Field>
              </div>
            )}
          </div>
        )}
        {count === "clubs" && (
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" name="goal" value="all" checked={all} onChange={(e) => setAll(e.target.checked)} />
            Every matching partner club, instead of a number (for example every club in their county)
          </label>
        )}
        {(all || count === "complete_areas") && (
          <Field
            label="Only when there are at least this many clubs"
            note="Stops a quest being finished with one scan where there's only one partner club."
          >
            <input name="min_all" type="number" min={1} max={1000} defaultValue={n(r.min_all) || "2"} className={`${input} w-32`} />
          </Field>
        )}
        {periodOk && (
          <Field label="Time period" note="For example 3 different clubs in one day.">
            <select name="per" defaultValue={r.per ?? ""} className={select}>
              {Object.entries(PERIODS).map(([k, l]) => (
                <option key={k} value={k}>
                  {l}
                </option>
              ))}
            </select>
          </Field>
        )}
        {byMatch && (
          <Field label="Which matches" note="Only matches with a confirmed score count, from the start date on.">
            <select name="match" defaultValue={r.match ?? ""} className={select}>
              {Object.entries(MATCH_KINDS).map(([k, l]) => (
                <option key={k} value={k}>
                  {l}
                </option>
              ))}
            </select>
          </Field>
        )}
        {count === "streak" && (
          <div className="flex flex-wrap items-end gap-4">
            <Field label="Streak of">
              <select name="streak_unit" defaultValue={r.streak_unit ?? "day"} className={select}>
                {Object.entries(STREAK_UNITS).map(([k, l]) => (
                  <option key={k} value={k}>
                    {l}
                  </option>
                ))}
              </select>
            </Field>
            <label className="flex items-center gap-2 pb-2 text-sm">
              <input type="checkbox" name="streak_same_club" defaultChecked={r.streak_same_club} /> All at the same club
            </label>
          </div>
        )}
        {count === "complete_areas" && (
          <Field label="Areas">
            <select name="area_kind" defaultValue={r.area_kind ?? "county"} className={select}>
              <option value="county">Counties</option>
              <option value="city">Towns and cities</option>
            </select>
          </Field>
        )}
        {count === "meetups" && (
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Friends needed at the club">
              <input name="meet_friends" type="number" min={1} max={20} defaultValue={n(r.meet_friends) || "1"} className={input} />
            </Field>
            <Field label="Within this many minutes" note="Leave empty for the same day.">
              <input name="meet_minutes" type="number" min={1} max={1440} defaultValue={n(r.meet_minutes)} className={input} />
            </Field>
          </div>
        )}
        {count === "groups" && (
          <Field
            label="Groups of club types, one per line"
            note="A club with any type on a line ticks that line off. Use the type names from the list below, e.g. “restaurant, cafe”."
          >
            <textarea
              name="groups"
              rows={5}
              defaultValue={(r.groups ?? []).map((g) => g.join(", ")).join("\n")}
              className={`${input} font-mono`}
            />
          </Field>
        )}
      </fieldset>

      {!byMatch && (
        <>
      <fieldset className={box}>
        <legend className={legend}>Which clubs count</legend>
        <details open={Boolean(c.tags_any || c.tags_all || c.tags_none)}>
          <summary className="cursor-pointer text-sm">Club types ({tags.length})</summary>
          <p className={`${hint} mt-2`}>
            Any: the club has at least one ticked. Must: it has all of them. Not: it has none of them.
          </p>
          <div className="mt-2 flex flex-col gap-3">
            {tagGroups.map((g) => (
              <table key={g} className="w-full text-sm">
                <thead>
                  <tr className="text-left text-xs text-cream/50">
                    <th className="font-normal">{g}</th>
                    <th className="w-12 font-normal">Any</th>
                    <th className="w-12 font-normal">Must</th>
                    <th className="w-12 font-normal">Not</th>
                  </tr>
                </thead>
                <tbody>
                  {tags
                    .filter((t) => t.group === g)
                    .map((t) => (
                      <tr key={t.slug} className="border-t border-cream/5">
                        <td className="py-1">
                          {t.label} <span className="text-xs text-cream/40">{t.slug}</span>
                        </td>
                        {(["tags_any", "tags_all", "tags_none"] as const).map((k) => (
                          <td key={k}>
                            <input
                              type="checkbox"
                              name={k}
                              value={t.slug}
                              defaultChecked={c[k]?.includes(t.slug)}
                              aria-label={`${t.label}: ${k === "tags_any" ? "any" : k === "tags_all" ? "must" : "not"}`}
                            />
                          </td>
                        ))}
                      </tr>
                    ))}
                </tbody>
              </table>
            ))}
          </div>
        </details>
        <div className="grid gap-3 sm:grid-cols-2">
          {!crew && (
            <Field label="Where">
              <select name="home" defaultValue={c.home ?? ""} className={select}>
                {Object.entries(HOMES).map(([k, l]) => (
                  <option key={k} value={k}>
                    {l}
                  </option>
                ))}
              </select>
            </Field>
          )}
          <Field label="In this area">
            <select name="area_id" defaultValue={n(c.area_id)} className={select}>
              <option value="">Any area</option>
              {["city", "county", "region"].map((k) => (
                <optgroup key={k} label={k === "city" ? "Cities" : k === "county" ? "Counties" : "Regions"}>
                  {areas
                    .filter((a) => a.kind === k)
                    .map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name}
                      </option>
                    ))}
                </optgroup>
              ))}
            </select>
          </Field>
          <Field label="At least this many courts">
            <input name="min_courts" type="number" min={1} max={100} defaultValue={n(c.min_courts)} className={input} />
          </Field>
          <Field label="Within this many miles of the coast">
            <input
              name="max_coast_miles"
              type="number"
              min={0}
              max={200}
              step="0.1"
              defaultValue={n(c.max_coast_miles)}
              className={input}
            />
          </Field>
          {!crew && (
            <>
              <Field label="At least this many miles from home" note="Home is the player's home club, or else their home town.">
                <input name="min_miles_from_home" type="number" min={1} max={1000} defaultValue={n(c.min_miles_from_home)} className={input} />
              </Field>
              <Field label="At most this many miles from home">
                <input name="max_miles_from_home" type="number" min={1} max={1000} defaultValue={n(c.max_miles_from_home)} className={input} />
              </Field>
              <Field label="Club badge the player needs there" note="Visit numbers are set in Settings (club_badge.*).">
                <select name="badge" defaultValue={c.badge ?? ""} className={select}>
                  {Object.entries(BADGES).map(([k, l]) => (
                    <option key={k} value={k}>
                      {l}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Friends">
                <select name="friend_scanned" defaultValue={c.friend_scanned ?? ""} className={select}>
                  {Object.entries(FRIEND_SCANNED).map(([k, l]) => (
                    <option key={k} value={k}>
                      {l}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Player is among the first … to scan the club" note="1 means the very first.">
                <input name="first_scanners" type="number" min={1} max={1000} defaultValue={n(c.first_scanners)} className={input} />
              </Field>
            </>
          )}
        </div>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="quest_list" checked={list} onChange={(e) => setList(e.target.checked)} />
          Only clubs on a list
        </label>
        {list && (
          <Field label="Clubs on the list" note="Only partner clubs can be scanned, so check they're partners.">
            <textarea
              name="clubs"
              rows={6}
              defaultValue={values.clubs}
              className={`${input} font-mono`}
              placeholder={"One per line: the club's page address or its slug\nrocket-padel-manchester"}
            />
          </Field>
        )}
      </fieldset>

      <fieldset className={box}>
        <legend className={legend}>When scans count</legend>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="From (UK time)">
            <input name="from_time" type="time" defaultValue={s.from_time ?? ""} className={input} />
          </Field>
          <Field label="Until" note="Can run past midnight, e.g. 20:00 to 05:00.">
            <input name="to_time" type="time" defaultValue={s.to_time ?? ""} className={input} />
          </Field>
        </div>
        <div className="flex flex-col gap-1 text-sm">
          Days of the week <span className={hint}>None ticked means every day.</span>
          <div className="flex flex-wrap gap-3">
            {WEEKDAYS.map((d, i) => (
              <label key={d} className="flex items-center gap-1">
                <input type="checkbox" name="weekdays" value={i + 1} defaultChecked={s.weekdays?.includes(i + 1)} /> {d}
              </label>
            ))}
          </div>
        </div>
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="Only in">
            <select name="month" defaultValue={n(s.month)} className={select}>
              <option value="">Any month</option>
              {MONTHS.map((m, i) => (
                <option key={m} value={i + 1}>
                  {m}
                </option>
              ))}
            </select>
          </Field>
          <Field label="From day of month">
            <input name="from_day" type="number" min={1} max={31} defaultValue={n(s.from_day)} className={input} />
          </Field>
          <Field label="To day of month">
            <input name="to_day" type="number" min={1} max={31} defaultValue={n(s.to_day)} className={input} />
          </Field>
        </div>
        <Field label="At a club event" note="Only counts players who signed up or said they'd booked, then scanned in while it was on.">
          <select name="event" defaultValue={s.event ?? ""} className={input}>
            {Object.entries(SCAN_EVENTS).map(([k, l]) => (
              <option key={k} value={k}>
                {l}
              </option>
            ))}
          </select>
        </Field>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="new_club_only" defaultChecked={s.new_club_only} /> Only the first scan at each club
          (clubs new to the player)
        </label>
        <Field label="Only within this many days of the club joining PadelHunt">
          <input
            name="joined_within_days"
            type="number"
            min={1}
            max={365}
            defaultValue={n(s.joined_within_days)}
            className={`${input} w-32`}
          />
        </Field>
      </fieldset>
        </>
      )}

      <fieldset className={box}>
        <legend className={legend}>Rewards</legend>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Coin style" note="How the quest's coin is drawn in the app.">
            <select
              name="coin_style"
              value={coinStyle}
              onChange={(e) => setCoinStyle(e.target.value as typeof coinStyle)}
              className={select}
            >
              {Object.entries(COIN_STYLES).map(([k, l]) => (
                <option key={k} value={k}>
                  {l}
                </option>
              ))}
            </select>
          </Field>
          <Field label="XP" note="Empty uses xp.quest_default, or no XP when the quest gives a discount.">
            <input name="xp" type="number" min={0} max={100000} defaultValue={values.xp} placeholder="Default" className={input} />
          </Field>
          <Field label="Coins">
            <input name="coins" type="number" min={0} max={100000} defaultValue={values.coins} placeholder="0" className={input} />
          </Field>
          <Field label="Discount code">
            <select name="reward_id" defaultValue={values.reward_id} className={select}>
              <option value="">No discount</option>
              {rewards.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.label}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Badge">
            <select name="badge_id" defaultValue={values.badge_id} className={select}>
              <option value="">No badge</option>
              {badges.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.label}
                </option>
              ))}
            </select>
          </Field>
        </div>
      </fieldset>

      <fieldset className={box}>
        <legend className={legend}>Featured poster</legend>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Featured by (optional)" note="A brand or influencer. The quest then gets its own poster in the app, near the top of Quests.">
            <input name="featured_by" maxLength={40} defaultValue={values.featured_by} className={input} />
          </Field>
          <Field label="Poster colour" note="The brand's main colour. The app darkens it where needed so white text stays readable.">
            <input name="featured_colour" type="color" defaultValue={values.featured_colour} className="h-10 w-20" />
          </Field>
        </div>
      </fieldset>

      <fieldset className={box}>
        <legend className={legend}>Publishing</legend>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Web address name">
            <input name="slug" defaultValue={values.slug} placeholder="Made from the title if empty" className={input} />
          </Field>
          <Field label="Order in lists (lower first)">
            <input name="sort_order" type="number" min={0} max={10000} defaultValue={values.sort_order} className={input} />
          </Field>
        </div>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="pro_only" defaultChecked={values.pro_only} /> Hunter Pro only (stays hidden until
          Hunter Pro launches)
        </label>
        <label className="flex items-center gap-2 text-sm font-semibold">
          <input type="checkbox" name="published" defaultChecked={values.published} /> Published (players see it from the
          start date)
        </label>
      </fieldset>
    </ActionForm>
  );
}
