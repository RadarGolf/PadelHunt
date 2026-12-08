import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { clubsInPlace, placeHint, searchClubs, searchPlaces, type PlaceRow } from "../places.ts";

const ROWS: PlaceRow[] = JSON.parse(readFileSync(new URL("../uk-places.json", import.meta.url), "utf8"));
const york = searchPlaces("york", ROWS)[0];

test("typing a town finds the place, biggest first", () => {
  assert.equal(york.name, "York");
  assert.deepEqual(searchPlaces("Lond", ROWS).map((p) => p.name)[0], "London");
  assert.equal(searchPlaces("st albans", ROWS)[0]?.name, "St Albans");
  assert.equal(searchPlaces("St. Albans", ROWS)[0]?.name, "St Albans");
  assert.deepEqual(searchPlaces("y", ROWS), []);
});

test("two places with the same name can be told apart", () => {
  const hints = searchPlaces("newport", ROWS, 8)
    .filter((p) => p.name === "Newport")
    .map(placeHint);
  assert.ok(hints.length >= 2);
  assert.equal(new Set(hints).size, hints.length);
});

const club = (id: number, name: string, lat: number, lng: number, partner = false, town: string | null = null) => ({
  id,
  name,
  town,
  lat,
  lng,
  partner,
});

test("a place lists every club nearby, not just ones named after it", () => {
  const clubs = [
    club(1, "David Lloyd York", 53.94, -1.11, false, "York"),
    club(2, "Pure Padel York", 53.97, -1.05),
    club(3, "Rackets Club", 53.99, -1.12), // no York in the name or town
    club(4, "Leeds Padel", 53.8, -1.55), // 35 km away
  ];
  const { results } = clubsInPlace(york, clubs);
  assert.deepEqual(results.map((r) => r.club.id).sort(), [1, 2, 3]);
});

test("partners come first, busiest first, then the rest by distance", () => {
  const clubs = [
    club(1, "Near", 53.958, -1.08),
    club(2, "Quiet partner", 53.99, -1.1, true),
    club(3, "Busy partner", 54.0, -1.12, true),
    club(4, "Further", 53.92, -1.0),
  ];
  const { results } = clubsInPlace(york, clubs, new Map([[2, 3], [3, 40], [1, 99]]));
  assert.deepEqual(results.map((r) => r.club.name), ["Busy partner", "Quiet partner", "Near", "Further"]);
  assert.equal(results[2].scans, 0, "scans only count for partners");
});

test("a small town with few clubs looks a little further out", () => {
  const harrogate = searchPlaces("harrogate", ROWS)[0];
  const clubs = [club(1, "Out of town", 54.08, -1.6)]; // ~11 km out, past the 10 km a small town gets
  const r = clubsInPlace(harrogate, clubs);
  assert.equal(r.results.length, 1);
  assert.equal(r.reachKm, 20);
});

test("club search still finds clubs by name", () => {
  const clubs = [club(1, "House of Padel", 51.5, -0.1), club(2, "Padel Social", 52, -1)];
  assert.deepEqual(searchClubs("house", clubs).map((c) => c.id), [1]);
});
