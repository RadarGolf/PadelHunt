import { test } from "node:test";
import assert from "node:assert/strict";
import { cityCounts, visibleCities } from "../cities.ts";

// What a portrait phone actually reports for the starting UK view.
const UK = { latitude: 54.3, longitude: -2.5, latitudeDelta: 9.5, longitudeDelta: 7 };

test("labels the big cities when zoomed out, without overlaps", () => {
  const names = visibleCities(UK, 411, 850).map((c) => c.name);
  for (const n of ["London", "Birmingham", "Manchester", "Glasgow", "Edinburgh", "Newcastle", "Cardiff", "Leeds"])
    assert.ok(names.includes(n), n);
  assert.ok(!names.includes("Stoke-on-Trent")); // too close to Manchester/Birmingham at this zoom
});

test("no city labels once zoomed in", () => {
  assert.deepEqual(visibleCities({ latitude: 51.5, longitude: -0.1, latitudeDelta: 0.5, longitudeDelta: 0.5 }), []);
});

test("counts each club towards its nearest city", () => {
  const counts = cityCounts([
    { lat: 51.52, lng: -0.1 }, // London
    { lat: 51.45, lng: -0.2 }, // London
    { lat: 53.47, lng: -2.25 }, // Manchester
    { lat: 58.5, lng: -3.5 }, // far north, no city nearby
  ]);
  assert.equal(counts.get("London"), 2);
  assert.equal(counts.get("Manchester"), 1);
  assert.equal([...counts.values()].reduce((a, b) => a + b, 0), 3);
});
