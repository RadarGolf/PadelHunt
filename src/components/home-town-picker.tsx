"use client";

import { searchHomeClubs, searchHomeTowns, type HomeTown } from "@/app/welcome/actions";
import { SearchPicker, type PickerOption } from "./search-picker";

const townOption = (t: HomeTown): PickerOption => ({
  id: t.id,
  name: t.name,
  note: t.kind === "county" ? "county" : (t.parent ?? "town or city"),
});

/** Ready-made towns, cities and counties. Submits `home_area_id`. */
export function HomeTownPicker({ initial, disabled }: { initial: HomeTown | null; disabled?: boolean }) {
  return (
    <SearchPicker
      label="Home town or city"
      name="home_area_id"
      placeholder="Start typing, e.g. Manchester"
      initial={initial ? townOption(initial) : null}
      search={async (q) => (await searchHomeTowns(q)).map(townOption)}
      disabled={disabled}
    />
  );
}

/** Any listed club. Submits `home_club_id` (empty to clear). */
export function HomeClubPicker({ initial }: { initial: PickerOption | null }) {
  return (
    <SearchPicker
      label="Home club (optional)"
      name="home_club_id"
      placeholder="The club you play at most"
      initial={initial}
      search={searchHomeClubs}
      clearable
    />
  );
}
