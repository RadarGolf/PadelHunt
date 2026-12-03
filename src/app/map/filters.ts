import { distanceMetres, METRES_PER_MILE, type LatLng } from "@/lib/geo";
import type { FacilityCategory, MapPin } from "@/lib/data/types";

/**
 * Map filters. Each chip on the map is one entry here, so adding, renaming or
 * removing a filter is a one-line change. Facility chips are generated from the
 * facilities table (edited in /admin), so clubs' own filters need no code at all.
 */
export type FilterGroup = "type" | "game" | FacilityCategory | "players";

export type ChipFilter = {
  id: string;
  label: string;
  group: FilterGroup;
  test: (pin: MapPin) => boolean;
};

export const BASE_FILTERS: ChipFilter[] = [
  { id: "partner", label: "Partner clubs (scannable)", group: "type", test: (p) => p.partner },
  { id: "chappers-tour", label: "Chappers Tour clubs", group: "type", test: (p) => p.chappersTour },
  { id: "chappers-rated", label: "Chappers Rated", group: "players", test: (p) => p.chappersRating != null },
  { id: "players-4", label: "Players rate 4+", group: "players", test: (p) => (p.playerScore ?? 0) >= 4 },
];

/** Game chips. "Collected" ones only appear for signed-in players. */
export const GAME_FILTERS: ChipFilter[] = [
  { id: "in-quest", label: "In a live quest", group: "game", test: (p) => p.inQuest },
  { id: "has-perk", label: "Has a club perk", group: "game", test: (p) => p.hasPerk },
];

export const COLLECTION_FILTERS: ChipFilter[] = [
  { id: "not-collected", label: "Not collected yet", group: "game", test: (p) => !p.collected },
  { id: "collected", label: "Collected", group: "game", test: (p) => p.collected },
];

export const FACILITY_PREFIX = "facility:";

export function facilityFilter(slug: string, label: string, category: FacilityCategory): ChipFilter {
  return {
    id: `${FACILITY_PREFIX}${slug}`,
    label,
    group: category,
    test: (p) => p.facilities.includes(slug),
  };
}

/** Courts slider: 1 means "any"; 12 means "12 or more". */
export const COURTS_MIN = 1;
export const COURTS_MAX = 12;

export const DISTANCE_OPTIONS_MILES = [5, 10, 25, 50] as const;

export type FilterState = {
  chips: string[];
  query: string;
  origin: (LatLng & { label: string }) | null;
  radiusMiles: number | null;
  /** Minimum number of courts. COURTS_MIN (1) switches the filter off. */
  minCourts: number;
};

export const EMPTY_FILTERS: FilterState = {
  chips: [],
  query: "",
  origin: null,
  radiusMiles: null,
  minCourts: COURTS_MIN,
};

export type PinResult = MapPin & { distance: number | null };

/** Applies every active filter. Chips combine with AND (each one narrows the map). */
export function applyFilters(pins: MapPin[], state: FilterState, available: ChipFilter[]): PinResult[] {
  const active = available.filter((f) => state.chips.includes(f.id));
  const q = state.query.trim().toLowerCase();
  const out: PinResult[] = [];
  for (const pin of pins) {
    if (!active.every((f) => f.test(pin))) continue;
    if (state.minCourts > COURTS_MIN && (pin.totalCourts ?? 0) < state.minCourts) continue;
    if (q && !pin.name.toLowerCase().includes(q) && !(pin.town ?? "").toLowerCase().includes(q)) continue;
    let distance: number | null = null;
    if (state.origin) {
      distance = distanceMetres(state.origin, pin);
      if (state.radiusMiles && distance > state.radiusMiles * METRES_PER_MILE) continue;
    }
    out.push({ ...pin, distance });
  }
  if (state.origin) out.sort((a, b) => a.distance! - b.distance!);
  return out;
}

/** How many pins each chip would leave if it were added to the current filters. */
export function chipCounts(
  pins: MapPin[],
  state: FilterState,
  available: ChipFilter[],
): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const f of available) {
    const chips = state.chips.includes(f.id) ? state.chips : [...state.chips, f.id];
    counts[f.id] = applyFilters(pins, { ...state, chips }, available).length;
  }
  return counts;
}

export type Bounds = { west: number; south: number; east: number; north: number };

/** The list view: clubs inside the visible map area, nearest first when a place is set, else partners first. */
export function pinsInView(results: PinResult[], bounds: Bounds | null): PinResult[] {
  const inside = bounds
    ? results.filter(
        (p) => p.lng >= bounds.west && p.lng <= bounds.east && p.lat >= bounds.south && p.lat <= bounds.north,
      )
    : results;
  if (inside.some((p) => p.distance != null)) return inside;
  return [...inside].sort(
    (a, b) =>
      Number(b.partner) - Number(a.partner) ||
      (b.playerScore ?? 0) - (a.playerScore ?? 0) ||
      a.name.localeCompare(b.name),
  );
}
