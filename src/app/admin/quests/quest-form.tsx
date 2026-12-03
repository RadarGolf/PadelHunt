"use client";

import { useState } from "react";
import { ActionForm } from "@/components/action-form";
import { QUEST_CADENCES, QUEST_KINDS } from "@/lib/quest-form";
import { saveQuest } from "./actions";

const input = "rounded-md border border-white/20 bg-white/5 px-3 py-2 text-sm";
const select = `${input} bg-neutral-900`;

export type QuestFormValues = {
  id?: number;
  title: string;
  slug: string;
  description: string;
  kind: keyof typeof QUEST_KINDS;
  cadence: keyof typeof QUEST_CADENCES;
  area_id: string;
  target: number;
  starts: string;
  ends: string;
  only_scans_in_window: boolean;
  published: boolean;
  pro_only: boolean;
  badge_id: string;
  reward_id: string;
  sort_order: number;
  xp: string;
  clubs: string;
};

type Option = { id: number; label: string };

export function QuestForm({
  values,
  areas,
  badges,
  rewards,
}: {
  values: QuestFormValues;
  areas: { id: number; name: string; kind: string }[];
  badges: Option[];
  rewards: Option[];
}) {
  const [kind, setKind] = useState(values.kind);
  const [cadence, setCadence] = useState(values.cadence);
  return (
    <ActionForm
      action={saveQuest}
      submit={values.id ? "Save quest" : "Create quest"}
      className="flex max-w-2xl flex-col gap-4"
    >
      {values.id && <input type="hidden" name="id" value={values.id} />}
      <label className="flex flex-col gap-1 text-sm">
        Title
        <input
          name="title"
          required
          maxLength={80}
          defaultValue={values.title}
          className={input}
          placeholder="January Hunt: North West"
        />
      </label>
      <label className="flex flex-col gap-1 text-sm">
        Description (players see this)
        <textarea
          name="description"
          rows={3}
          maxLength={1000}
          defaultValue={values.description}
          className={input}
        />
      </label>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="flex flex-col gap-1 text-sm">
          Type
          <select
            name="kind"
            value={kind}
            onChange={(e) => setKind(e.target.value as typeof kind)}
            className={select}
          >
            {Object.entries(QUEST_KINDS).map(([k, l]) => (
              <option key={k} value={k}>
                {l}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-sm">
          When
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
        </label>
      </div>
      {kind === "area" && (
        <label className="flex flex-col gap-1 text-sm">
          Area
          <select name="area_id" required defaultValue={values.area_id} className={select}>
            <option value="">Pick a city, county or region</option>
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
        </label>
      )}
      {kind === "clubs" && (
        <label className="flex flex-col gap-1 text-sm">
          Clubs in this quest
          <textarea
            name="clubs"
            rows={6}
            defaultValue={values.clubs}
            className={`${input} font-mono`}
            placeholder={"One per line: the club's page address or its slug\nrocket-padel-manchester"}
          />
          <span className="text-xs text-white/50">
            Only partner clubs can be scanned, so check they&apos;re partners.
          </span>
        </label>
      )}
      <div className="grid gap-3 sm:grid-cols-3">
        <label className="flex flex-col gap-1 text-sm">
          {kind === "counties" ? "Counties to reach" : "Clubs to collect"}
          <input
            name="target"
            type="number"
            min={1}
            max={1000}
            required
            defaultValue={values.target}
            className={input}
          />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          Starts (optional)
          <input name="starts" type="date" defaultValue={values.starts} className={input} />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          Ends (optional, inclusive)
          <input name="ends" type="date" defaultValue={values.ends} className={input} />
        </label>
      </div>
      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          name="only_scans_in_window"
          defaultChecked={values.only_scans_in_window || (!values.id && cadence === "monthly")}
        />
        Only scans during the hunt count (clubs collected before it starts don&apos;t)
      </label>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="flex flex-col gap-1 text-sm">
          Badge for finishing
          <select name="badge_id" defaultValue={values.badge_id} className={select}>
            <option value="">No badge</option>
            {badges.map((b) => (
              <option key={b.id} value={b.id}>
                {b.label}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-sm">
          Reward for finishing
          <select name="reward_id" defaultValue={values.reward_id} className={select}>
            <option value="">No reward</option>
            {rewards.map((r) => (
              <option key={r.id} value={r.id}>
                {r.label}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-sm">
          XP for finishing
          <input
            name="xp"
            type="number"
            min={0}
            max={100000}
            defaultValue={values.xp}
            placeholder="Default: set in Settings"
            className={input}
          />
          <span className="text-xs text-white/50">
            Empty uses xp.quest_default, or no XP when the quest gives a discount.
          </span>
        </label>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="flex flex-col gap-1 text-sm">
          Web address name
          <input
            name="slug"
            defaultValue={values.slug}
            placeholder="Made from the title if empty"
            className={input}
          />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          Order in lists (lower first)
          <input
            name="sort_order"
            type="number"
            min={0}
            max={10000}
            defaultValue={values.sort_order}
            className={input}
          />
        </label>
      </div>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" name="pro_only" defaultChecked={values.pro_only} /> Hunter Pro only (stays
        hidden until Hunter Pro launches)
      </label>
      <label className="flex items-center gap-2 text-sm font-semibold">
        <input type="checkbox" name="published" defaultChecked={values.published} /> Published (players see it
        from the start date)
      </label>
    </ActionForm>
  );
}
