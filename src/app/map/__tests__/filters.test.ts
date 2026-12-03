import { describe, expect, it } from "vitest";
import type { MapPin } from "@/lib/data/types";
import {
  applyFilters,
  BASE_FILTERS,
  chipCounts,
  EMPTY_FILTERS,
  facilityFilter,
  pinsInView,
} from "../filters";

const pin = (over: Partial<MapPin>): MapPin => ({
  id: 1,
  slug: "a",
  name: "A",
  town: "Manchester",
  lat: 53.48,
  lng: -2.24,
  status: "unclaimed",
  partner: false,
  chappersTour: false,
  chappersRating: null,
  approximate: false,
  hasBooking: false,
  totalCourts: null,
  facilities: [],
  areas: [],
  hasPerk: false,
  inQuest: false,
  playerScore: null,
  reviewCount: 0,
  doubleXp: false,
  collected: false,
  ...over,
});

const pins = [
  pin({ id: 1, name: "Carbon", partner: true, totalCourts: 11, facilities: ["indoor", "gym"] }),
  pin({ id: 2, name: "Pure", chappersTour: true, totalCourts: 6, facilities: ["indoor"] }),
  pin({ id: 3, name: "Leeds Padel", town: "Leeds", lat: 53.8, lng: -1.55, facilities: ["outdoor"] }),
];
const available = [
  ...BASE_FILTERS,
  facilityFilter("indoor", "Indoor", "courts"),
  facilityFilter("gym", "Gym", "facility"),
];

describe("applyFilters", () => {
  it("shows everything with no filters", () => {
    expect(applyFilters(pins, EMPTY_FILTERS, available)).toHaveLength(3);
  });
  it("combines chips with AND", () => {
    const r = applyFilters(pins, { ...EMPTY_FILTERS, chips: ["facility:indoor", "facility:gym"] }, available);
    expect(r.map((p) => p.name)).toEqual(["Carbon"]);
  });
  it("courts slider hides clubs below the minimum and clubs with unknown courts", () => {
    const r = applyFilters(pins, { ...EMPTY_FILTERS, minCourts: 8 }, available);
    expect(r.map((p) => p.name)).toEqual(["Carbon"]);
  });
  it("courts slider at 1 means any, including unknown", () => {
    expect(applyFilters(pins, { ...EMPTY_FILTERS, minCourts: 1 }, available)).toHaveLength(3);
  });
  it("matches name or town text", () => {
    expect(applyFilters(pins, { ...EMPTY_FILTERS, query: "leeds" }, available)).toHaveLength(1);
  });
  it("sorts by distance and applies the radius", () => {
    const state = { ...EMPTY_FILTERS, origin: { lat: 53.8, lng: -1.55, label: "Leeds" }, radiusMiles: 10 };
    const r = applyFilters(pins, state, available);
    expect(r.map((p) => p.name)).toEqual(["Leeds Padel"]);
    expect(r[0].distance).toBeLessThan(100);
  });
});

describe("chipCounts", () => {
  it("counts what each chip would leave", () => {
    const c = chipCounts(pins, EMPTY_FILTERS, available);
    expect(c["partner"]).toBe(1);
    expect(c["chappers-tour"]).toBe(1);
    expect(c["facility:indoor"]).toBe(2);
  });
});

describe("pinsInView", () => {
  const results = applyFilters(
    [...pins, pin({ id: 4, name: "Altrincham", playerScore: 4.6 })],
    EMPTY_FILTERS,
    available,
  );
  it("keeps clubs inside the map view, partners and top-rated first", () => {
    const manchester = { west: -2.5, south: 53.3, east: -2.0, north: 53.6 };
    expect(pinsInView(results, manchester).map((p) => p.name)).toEqual(["Carbon", "Altrincham", "Pure"]);
    expect(pinsInView(results, null)).toHaveLength(4);
  });
  it("keeps distance order when a place is set", () => {
    const near = applyFilters(
      pins,
      { ...EMPTY_FILTERS, origin: { lat: 53.8, lng: -1.55, label: "Leeds" } },
      available,
    );
    expect(pinsInView(near, null)[0].name).toBe("Leeds Padel");
  });
  it("filters on player ratings", () => {
    const rated = applyFilters(
      [pin({ id: 9, playerScore: 4.2 }), pin({ id: 8, playerScore: 3.9 })],
      { ...EMPTY_FILTERS, chips: ["players-4"] },
      BASE_FILTERS,
    );
    expect(rated.map((p) => p.id)).toEqual([9]);
  });
});
