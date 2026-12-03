"use client";

import "maplibre-gl/dist/maplibre-gl.css";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import {
  GeoJSONSource,
  getVersion,
  Map as MapLibre,
  NavigationControl,
  Popup,
  setWorkerUrl,
  type MapLayerMouseEvent,
} from "maplibre-gl";
import type { Facility, MapPin } from "@/lib/data/types";
import { formatMiles } from "@/lib/geo";
import { geocodePlace, getMyMapState } from "./actions";
import {
  applyFilters,
  BASE_FILTERS,
  COLLECTION_FILTERS,
  GAME_FILTERS,
  chipCounts,
  DISTANCE_OPTIONS_MILES,
  EMPTY_FILTERS,
  facilityFilter,
  COURTS_MAX,
  COURTS_MIN,
  pinsInView,
  type Bounds,
  type FilterGroup,
  type FilterState,
  type PinResult,
} from "./filters";

const UK_CENTRE: [number, number] = [-2.5, 53.5];
const COLOURS = { partner: "#ff5f1f", tour: "#ddf247", club: "#94a3b8" };

const GROUP_LABELS: Record<FilterGroup, string> = {
  type: "Club type",
  game: "Game",
  courts: "Courts",
  format: "Court type",
  venue: "Venue",
  facility: "Facilities",
  coaching: "Coaching",
  players: "From players",
};

function toGeoJSON(pins: PinResult[]): GeoJSON.FeatureCollection<GeoJSON.Point> {
  return {
    type: "FeatureCollection",
    features: pins.map((p) => ({
      type: "Feature",
      id: p.id,
      geometry: { type: "Point", coordinates: [p.lng, p.lat] },
      properties: {
        slug: p.slug,
        name: p.name,
        town: p.town ?? "",
        kind: p.partner ? "partner" : p.chappersTour ? "tour" : "club",
        approximate: p.approximate,
      },
    })),
  };
}

export function ClubMap({
  pins: allPins,
  facilities,
  styleUrl,
}: {
  pins: MapPin[];
  facilities: Facility[];
  styleUrl: string;
}) {
  const container = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapLibre | null>(null);
  const [ready, setReady] = useState(false);
  const [filters, setFilters] = useState<FilterState>(EMPTY_FILTERS);
  const [place, setPlace] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [searching, startSearch] = useTransition();

  const [collected, setCollected] = useState<Set<number> | null>(null);
  const [listOpen, setListOpen] = useState(false);
  const [listLimit, setListLimit] = useState(40);
  const [bounds, setBounds] = useState<Bounds | null>(null);

  // Signed-in players get their collection merged into the (cached, shared) pins,
  // and start with the filters from their sign-up answers (unless they've already picked some).
  useEffect(() => {
    let live = true;
    getMyMapState()
      .then((state) => {
        if (!live || !state) return;
        setCollected(new Set(state.collected));
        setFilters((f) =>
          f.chips.length || f.radiusMiles != null
            ? f
            : {
                ...f,
                chips: state.chips.filter((c) => facilities.some((x) => `facility:${x.slug}` === c)),
                radiusMiles: state.radiusMiles,
              },
        );
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [facilities]);

  const pins = useMemo(
    () => (collected ? allPins.map((p) => ({ ...p, collected: collected.has(p.id) })) : allPins),
    [allPins, collected],
  );
  const available = useMemo(
    () => [
      ...BASE_FILTERS,
      ...GAME_FILTERS,
      ...(collected ? COLLECTION_FILTERS : []),
      ...facilities.map((f) => facilityFilter(f.slug, f.label, f.category)),
    ],
    [facilities, collected],
  );
  const results = useMemo(() => applyFilters(pins, filters, available), [pins, filters, available]);
  const counts = useMemo(() => chipCounts(pins, filters, available), [pins, filters, available]);
  const listed = useMemo(() => pinsInView(results, bounds), [results, bounds]);

  // Create the map once.
  useEffect(() => {
    if (!container.current) return;
    setWorkerUrl(`/maplibre/worker-${getVersion()}.mjs`);
    const map = new MapLibre({
      container: container.current,
      style: styleUrl,
      center: UK_CENTRE,
      zoom: 5.2,
      minZoom: 4,
      maxBounds: [
        [-14, 48.5],
        [5, 61.5],
      ],
      attributionControl: { compact: true },
    });
    map.addControl(new NavigationControl({ showCompass: false }), "bottom-right");
    mapRef.current = map;
    const el = container.current;
    el.dataset.state = "loading";
    map.on("error", (e) => {
      el.dataset.state = `error: ${e.error?.message ?? "unknown"}`;
    });

    map.on("load", () => {
      map.addSource("clubs", {
        type: "geojson",
        data: toGeoJSON([]),
        cluster: true,
        clusterRadius: 40,
        clusterMaxZoom: 11,
      });
      map.addLayer({
        id: "clusters",
        type: "circle",
        source: "clubs",
        filter: ["has", "point_count"],
        paint: {
          "circle-color": "#0e1530",
          "circle-stroke-color": COLOURS.partner,
          "circle-stroke-width": 2,
          "circle-radius": ["step", ["get", "point_count"], 16, 10, 20, 50, 26],
        },
      });
      map.addLayer({
        id: "cluster-count",
        type: "symbol",
        source: "clubs",
        filter: ["has", "point_count"],
        layout: {
          "text-field": "{point_count_abbreviated}",
          "text-size": 13,
          "text-font": ["Noto Sans Bold"],
        },
        paint: { "text-color": "#ffffff" },
      });
      map.addLayer({
        id: "pins",
        type: "circle",
        source: "clubs",
        filter: ["!", ["has", "point_count"]],
        paint: {
          "circle-color": [
            "match",
            ["get", "kind"],
            "partner",
            COLOURS.partner,
            "tour",
            COLOURS.tour,
            COLOURS.club,
          ],
          "circle-radius": ["interpolate", ["linear"], ["zoom"], 5, 5, 12, 9],
          "circle-stroke-color": "#0e1530",
          "circle-stroke-width": 2,
          "circle-opacity": ["case", ["get", "approximate"], 0.75, 1],
        },
      });

      map.on("click", "clusters", async (e: MapLayerMouseEvent) => {
        const feature = e.features?.[0];
        const source = map.getSource<GeoJSONSource>("clubs");
        if (!feature || !source) return;
        const zoom = await source.getClusterExpansionZoom(feature.properties.cluster_id);
        map.easeTo({ center: (feature.geometry as GeoJSON.Point).coordinates as [number, number], zoom });
      });
      map.on("click", "pins", (e: MapLayerMouseEvent) => {
        const feature = e.features?.[0];
        if (!feature) return;
        const { slug, name, town, approximate } = feature.properties as Record<string, string | boolean>;
        const el = document.createElement("div");
        const title = document.createElement("a");
        title.href = `/clubs/${slug}`;
        title.textContent = String(name);
        title.className = "block font-semibold text-ink-950 underline";
        const sub = document.createElement("p");
        sub.textContent = `${town}${approximate ? " · approximate location" : ""}`;
        sub.className = "text-xs text-neutral-600";
        el.append(title, sub);
        new Popup({ offset: 10 })
          .setLngLat((feature.geometry as GeoJSON.Point).coordinates as [number, number])
          .setDOMContent(el)
          .addTo(map);
      });
      for (const layer of ["clusters", "pins"]) {
        map.on("mouseenter", layer, () => (map.getCanvas().style.cursor = "pointer"));
        map.on("mouseleave", layer, () => (map.getCanvas().style.cursor = ""));
      }
      const syncBounds = () => {
        const b = map.getBounds();
        setBounds({ west: b.getWest(), south: b.getSouth(), east: b.getEast(), north: b.getNorth() });
        setListLimit(40);
      };
      map.on("moveend", syncBounds);
      syncBounds();
      el.dataset.state = "ready";
      setReady(true);
    });

    return () => {
      map.remove();
      mapRef.current = null;
    };
  }, [styleUrl]);

  // Push filtered pins to the map.
  useEffect(() => {
    if (!ready) return;
    mapRef.current?.getSource<GeoJSONSource>("clubs")?.setData(toGeoJSON(results));
  }, [ready, results]);

  function flyTo(lat: number, lng: number, label: string) {
    setFilters((f) => ({ ...f, origin: { lat, lng, label }, radiusMiles: f.radiusMiles ?? 25 }));
    mapRef.current?.flyTo({ center: [lng, lat], zoom: 10 });
  }

  function searchPlace(e: React.FormEvent) {
    e.preventDefault();
    setMessage(null);
    startSearch(async () => {
      const res = await geocodePlace(place);
      if (res.ok) flyTo(res.lat, res.lng, res.label);
      else setMessage(res.message);
    });
  }

  function nearMe() {
    setMessage(null);
    if (!navigator.geolocation) return setMessage("Your browser can't share your location.");
    navigator.geolocation.getCurrentPosition(
      (pos) => flyTo(pos.coords.latitude, pos.coords.longitude, "your location"),
      () => setMessage("Allow location access to find clubs near you."),
      { enableHighAccuracy: false, timeout: 10_000 },
    );
  }

  function toggleChip(id: string) {
    setFilters((f) => ({
      ...f,
      chips: f.chips.includes(id) ? f.chips.filter((c) => c !== id) : [...f.chips, id],
    }));
  }

  const groups = (Object.keys(GROUP_LABELS) as FilterGroup[])
    .map((g) => ({ g, items: available.filter((f) => f.group === g) }))
    .filter((x) => x.items.length > 0);

  return (
    <div className="flex min-h-0 flex-1 flex-col md:flex-row">
      <aside
        aria-label="Search and filters"
        className="order-2 flex max-h-[45vh] flex-col gap-4 overflow-y-auto border-cream/10 bg-ink-950 p-4 md:order-1 md:max-h-none md:w-96 md:border-r"
      >
        <form onSubmit={searchPlace} className="flex gap-2">
          <label htmlFor="place" className="sr-only">
            Postcode or town
          </label>
          <input
            id="place"
            value={place}
            onChange={(e) => setPlace(e.target.value)}
            placeholder="Postcode or town"
            className="min-w-0 flex-1 rounded-md border border-cream/20 bg-cream/5 px-3 py-2"
          />
          <button disabled={searching} className="rounded-md bg-brand-400 btn-chunky px-3 py-2 font-semibold text-ink-950">
            {searching ? "…" : "Go"}
          </button>
        </form>
        <div className="flex flex-wrap items-center gap-2">
          <button onClick={nearMe} className="rounded-md border border-cream/20 px-3 py-1.5 text-sm">
            Near me
          </button>
          {filters.origin && (
            <>
              <label htmlFor="radius" className="sr-only">
                Distance
              </label>
              <select
                id="radius"
                value={filters.radiusMiles ?? ""}
                onChange={(e) =>
                  setFilters((f) => ({ ...f, radiusMiles: e.target.value ? Number(e.target.value) : null }))
                }
                className="rounded-md border border-cream/20 bg-ink-900 px-2 py-1.5 text-sm"
              >
                {DISTANCE_OPTIONS_MILES.map((m) => (
                  <option key={m} value={m}>
                    Within {m} miles
                  </option>
                ))}
                <option value="">Any distance</option>
              </select>
              <button
                onClick={() => setFilters((f) => ({ ...f, origin: null, radiusMiles: null }))}
                className="text-sm text-cream/60 underline"
              >
                Clear {filters.origin.label}
              </button>
            </>
          )}
        </div>
        {message && (
          <p role="status" className="text-sm text-red-300">
            {message}
          </p>
        )}

        <div>
          <label htmlFor="name-filter" className="sr-only">
            Filter by club name
          </label>
          <input
            id="name-filter"
            value={filters.query}
            onChange={(e) => setFilters((f) => ({ ...f, query: e.target.value }))}
            placeholder="Filter by club name"
            className="w-full rounded-md border border-cream/10 bg-cream/5 px-3 py-1.5 text-sm"
          />
        </div>

        {groups.map(({ g, items }) => (
          <fieldset key={g}>
            <legend className="mb-2 text-xs font-semibold uppercase tracking-wider text-cream/50">
              {GROUP_LABELS[g]}
            </legend>
            {g === "courts" && (
              <div className="mb-3">
                <label htmlFor="min-courts" className="flex justify-between text-sm">
                  <span>Number of courts</span>
                  <span className="text-cream/60" data-testid="courts-value">
                    {filters.minCourts <= COURTS_MIN
                      ? "Any"
                      : filters.minCourts >= COURTS_MAX
                        ? `${COURTS_MAX}+`
                        : `${filters.minCourts}+`}
                  </span>
                </label>
                <input
                  id="min-courts"
                  type="range"
                  min={COURTS_MIN}
                  max={COURTS_MAX}
                  step={1}
                  value={filters.minCourts}
                  onChange={(e) => setFilters((f) => ({ ...f, minCourts: Number(e.target.value) }))}
                  className="w-full accent-brand-400"
                />
              </div>
            )}
            <div className="flex flex-wrap gap-2">
              {items.map((f) => {
                const on = filters.chips.includes(f.id);
                return (
                  <button
                    key={f.id}
                    type="button"
                    aria-pressed={on}
                    onClick={() => toggleChip(f.id)}
                    className={`rounded-full border px-3 py-1 text-sm ${
                      on
                        ? "border-brand-400 bg-brand-400 btn-chunky text-ink-950"
                        : "border-cream/15 text-cream/80 hover:border-cream/40"
                    }`}
                  >
                    {f.label} <span className={on ? "text-ink-950/60" : "text-cream/40"}>{counts[f.id]}</span>
                  </button>
                );
              })}
            </div>
          </fieldset>
        ))}

        <div className="flex items-center justify-between border-t border-cream/10 pt-3 text-sm">
          <span>
            <strong data-testid="result-count">{results.length}</strong> clubs
          </span>
          {(filters.chips.length > 0 || filters.query || filters.minCourts > COURTS_MIN) && (
            <button
              onClick={() => setFilters((f) => ({ ...f, chips: [], query: "", minCourts: COURTS_MIN }))}
              className="text-cream/60 underline"
            >
              Reset filters
            </button>
          )}
        </div>
        <button
          type="button"
          onClick={() => setListOpen(true)}
          className="rounded-md border border-cream/20 px-3 py-2 text-sm hover:border-cream/50"
        >
          List the {listed.length} {listed.length === 1 ? "club" : "clubs"} in this area
        </button>
      </aside>
      <div className="relative order-1 min-h-[55vh] flex-1 overflow-hidden md:order-2 md:min-h-0">
        {/* MapLibre's CSS forces position: relative on the map element, so size it from a wrapper. */}
        <div className="absolute inset-0">
          <div ref={container} className="h-full w-full" data-testid="map" />
        </div>
        <div className="pointer-events-none absolute left-3 top-3 flex gap-3 rounded-md bg-black/70 px-3 py-2 text-xs">
          <Legend colour={COLOURS.partner} label="Partner" />
          <Legend colour={COLOURS.tour} label="Chappers Tour" />
          <Legend colour={COLOURS.club} label="Club" />
        </div>
        <button
          type="button"
          onClick={() => setListOpen((o) => !o)}
          aria-expanded={listOpen}
          aria-controls="club-list"
          className="absolute right-3 top-3 z-20 rounded-full bg-brand-400 btn-chunky px-4 py-2 text-sm font-semibold text-ink-950 shadow-lg"
        >
          {listOpen ? "Show map" : `List (${listed.length})`}
        </button>
        <section
          id="club-list"
          aria-label="Clubs in this area"
          inert={!listOpen}
          className={`absolute inset-0 z-10 flex flex-col bg-ink-950/95 backdrop-blur transition-transform duration-300 ease-out md:left-auto md:w-[26rem] md:border-l md:border-cream/10 md:shadow-2xl ${
            listOpen ? "translate-x-0" : "pointer-events-none translate-x-full"
          }`}
        >
          <header className="flex items-baseline justify-between gap-3 border-b border-cream/10 px-4 pb-3 pt-4 pr-36">
            <h2 className="font-bold">
              {listed.length} {listed.length === 1 ? "club" : "clubs"}
              <span className="block text-xs font-normal text-cream/50">
                {filters.origin ? `nearest to ${filters.origin.label}` : "in this part of the map"}
              </span>
            </h2>
          </header>
          <ul className="flex-1 divide-y divide-cream/5 overflow-y-auto px-4" data-testid="club-list">
            {listed.slice(0, listLimit).map((p) => (
              <li key={p.id} className="flex items-start justify-between gap-3 py-3">
                <button
                  type="button"
                  onClick={() => {
                    mapRef.current?.flyTo({ center: [p.lng, p.lat], zoom: 13 });
                    if (window.matchMedia("(max-width: 767px)").matches) setListOpen(false);
                  }}
                  className="min-w-0 text-left"
                >
                  <span className="block truncate font-medium">{p.name}</span>
                  <span className="block text-xs text-cream/50">
                    {[
                      p.town,
                      p.distance != null ? formatMiles(p.distance) : null,
                      p.totalCourts ? `${p.totalCourts} courts` : null,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </span>
                  <span className="mt-1 flex flex-wrap gap-1 text-[11px]">
                    {p.partner && (
                      <span className="rounded-full bg-brand-400/15 px-2 py-0.5 text-brand-300">Partner</span>
                    )}
                    {p.chappersTour && (
                      <span className="rounded-full bg-yellow-400/15 px-2 py-0.5 text-yellow-300">
                        Chappers Tour
                      </span>
                    )}
                    {p.collected && <span className="rounded-full bg-cream/10 px-2 py-0.5">✓ Collected</span>}
                    {p.playerScore != null && (
                      <span className="rounded-full bg-cream/10 px-2 py-0.5">
                        ★ {p.playerScore.toFixed(1)} <span className="text-cream/50">({p.reviewCount})</span>
                      </span>
                    )}
                  </span>
                </button>
                <Link href={`/clubs/${p.slug}`} className="shrink-0 pt-0.5 text-sm text-brand-300">
                  View
                </Link>
              </li>
            ))}
            {listed.length === 0 && (
              <li className="py-6 text-sm text-cream/60">No clubs here. Zoom out or change the filters.</li>
            )}
          </ul>
          {listed.length > listLimit && (
            <button
              type="button"
              onClick={() => setListLimit((n) => n + 40)}
              className="border-t border-cream/10 py-3 text-sm text-brand-300"
            >
              Show more ({listed.length - listLimit} left)
            </button>
          )}
        </section>
      </div>
    </div>
  );
}

function Legend({ colour, label }: { colour: string; label: string }) {
  return (
    <span className="flex items-center gap-1.5">
      <span className="inline-block h-2.5 w-2.5 rounded-full" style={{ background: colour }} />
      {label}
    </span>
  );
}
