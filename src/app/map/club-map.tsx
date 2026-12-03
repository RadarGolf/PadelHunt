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
import type { Facility, FacilityCategory, MapPin } from "@/lib/data/types";
import { MetalPin, type Tier } from "@/components/game";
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
/** Pin colours: grey for clubs that aren't scannable yet, orange for partner (active) clubs, gold with Double XP on. */
const COLOURS = { active: "#ff5f1f", double: "#f2be2a", inactive: "#94a3b8" };
type PinKind = keyof typeof COLOURS;
/** From this zoom in, clusters are gone and each club shows as a map pin marker. */
const MARKER_ZOOM = 11;

function pinKind(p: MapPin): PinKind {
  return p.doubleXp ? "double" : p.partner ? "active" : "inactive";
}

/**
 * Draws a map pin for MapLibre: a ball in the pin colour on a curved pointer. Twice size for sharp screens.
 * The Double XP pin is polished gold, shaded like the gold badge pins.
 */
function pinImage(colour: string, metal = false) {
  const k = 2;
  const w = 30 * k,
    h = 46 * k;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const c = canvas.getContext("2d")!;
  const navy = "#0e1530";
  const cx = w / 2,
    r = 12 * k,
    cy = r + 2 * k;
  const tipY = h - 4 * k;
  const ball = () => {
    c.beginPath();
    c.arc(cx, cy, r, 0, Math.PI * 2);
  };
  // A triangle with inward-curving sides, sitting just under the ball and pointing at the club.
  const pointer = () => {
    const top = cy + r + 1.5 * k,
      half = 8 * k;
    c.beginPath();
    c.moveTo(cx - half, top);
    c.quadraticCurveTo(cx, top - 2 * k, cx + half, top);
    c.quadraticCurveTo(cx + 1.5 * k, top + 3 * k, cx, tipY);
    c.quadraticCurveTo(cx - 1.5 * k, top + 3 * k, cx - half, top);
    c.closePath();
  };
  // Chunky drop shadow, like the rest of the app.
  c.save();
  c.translate(0, 2 * k);
  c.fillStyle = "rgba(7,10,26,0.8)";
  ball();
  c.fill();
  c.restore();
  c.lineWidth = 1.5 * k;
  c.lineJoin = "round";
  c.strokeStyle = navy;
  c.fillStyle = colour;
  if (metal) {
    const sheen = c.createLinearGradient(cx - 8 * k, 0, cx + 8 * k, 0);
    sheen.addColorStop(0, "#a87708");
    sheen.addColorStop(0.45, "#ffe27a");
    sheen.addColorStop(1, "#8a5a06");
    c.fillStyle = sheen;
  }
  pointer();
  c.fill();
  c.stroke();
  if (metal) {
    const gold = c.createRadialGradient(cx - r * 0.35, cy - r * 0.45, 1, cx, cy, r);
    gold.addColorStop(0, "#fff8d0");
    gold.addColorStop(0.3, "#ffd84a");
    gold.addColorStop(0.7, "#e0a417");
    gold.addColorStop(1, "#8a5a06");
    c.fillStyle = gold;
  }
  ball();
  c.fill();
  c.stroke();
  // Ball seams: two curves bowing in from either side.
  c.save();
  ball();
  c.clip();
  c.lineWidth = 2 * k;
  c.strokeStyle = "rgba(244,239,225,0.9)";
  c.beginPath();
  c.arc(cx - r * 1.55, cy, r * 1.1, -0.75, 0.75);
  c.stroke();
  c.beginPath();
  c.arc(cx + r * 1.55, cy, r * 1.1, Math.PI - 0.75, Math.PI + 0.75);
  c.stroke();
  c.restore();
  // Soft highlight so it reads as a ball, not a dot.
  const shine = c.createRadialGradient(cx - r * 0.4, cy - r * 0.45, 1, cx - r * 0.4, cy - r * 0.45, r * 0.9);
  shine.addColorStop(0, `rgba(255,255,255,${metal ? 0.75 : 0.35})`);
  shine.addColorStop(1, "rgba(255,255,255,0)");
  ball();
  c.fillStyle = shine;
  c.fill();
  ball();
  c.lineWidth = 1.5 * k;
  c.strokeStyle = navy;
  c.stroke();
  if (metal) {
    // A bright rim catching the light, like a polished badge.
    c.beginPath();
    c.arc(cx, cy, r - 2 * k, Math.PI * 1.05, Math.PI * 1.6);
    c.lineWidth = 1.2 * k;
    c.lineCap = "round";
    c.strokeStyle = "rgba(255,255,240,0.9)";
    c.stroke();
  }
  return { image: c.getImageData(0, 0, w, h), pixelRatio: k };
}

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
        kind: pinKind(p),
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
  const [tiers, setTiers] = useState<Record<number, Tier>>({});
  const [listOpen, setListOpen] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [selected, setSelected] = useState<number | null>(null);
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
        setTiers(state.tiers);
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
    // Phones pinch to zoom; wider screens get + and - buttons.
    if (window.matchMedia("(min-width: 768px)").matches)
      map.addControl(new NavigationControl({ showCompass: false }), "bottom-left");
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
          "circle-stroke-color": COLOURS.active,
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
        maxzoom: MARKER_ZOOM,
        paint: {
          "circle-color": [
            "match",
            ["get", "kind"],
            "active",
            COLOURS.active,
            "double",
            COLOURS.double,
            COLOURS.inactive,
          ],
          "circle-radius": ["interpolate", ["linear"], ["zoom"], 5, 5, 12, 9],
          "circle-stroke-color": "#0e1530",
          "circle-stroke-width": 2,
          "circle-opacity": ["case", ["get", "approximate"], 0.75, 1],
        },
      });
      // Zoomed in: proper map pins, with Double XP and partner clubs drawn on top.
      for (const kind of Object.keys(COLOURS) as PinKind[]) {
        if (!map.hasImage(`pin-${kind}`)) {
          const { image, pixelRatio } = pinImage(COLOURS[kind], kind === "double");
          map.addImage(`pin-${kind}`, image, { pixelRatio });
        }
      }
      map.addLayer({
        id: "markers",
        type: "symbol",
        source: "clubs",
        filter: ["!", ["has", "point_count"]],
        minzoom: MARKER_ZOOM,
        layout: {
          "icon-image": ["concat", "pin-", ["get", "kind"]],
          "icon-anchor": "bottom",
          "icon-allow-overlap": true,
          "icon-size": ["interpolate", ["linear"], ["zoom"], MARKER_ZOOM, 0.95, 15, 1.3],
          "symbol-sort-key": ["match", ["get", "kind"], "double", 3, "active", 2, 1],
        },
        paint: { "icon-opacity": ["case", ["get", "approximate"], 0.8, 1] },
      });

      map.on("click", "clusters", async (e: MapLayerMouseEvent) => {
        const feature = e.features?.[0];
        const source = map.getSource<GeoJSONSource>("clubs");
        if (!feature || !source) return;
        const zoom = await source.getClusterExpansionZoom(feature.properties.cluster_id);
        map.easeTo({ center: (feature.geometry as GeoJSON.Point).coordinates as [number, number], zoom });
      });
      for (const layer of ["pins", "markers"]) {
        map.on("click", layer, (e: MapLayerMouseEvent) => {
          const id = e.features?.[0]?.id;
          if (id == null) return;
          setSelected(Number(id));
          setListOpen(false);
          setFiltersOpen(false);
        });
      }
      // Tapping empty map closes the club card.
      map.on("click", (e) => {
        if (!map.queryRenderedFeatures(e.point, { layers: ["pins", "markers", "clusters"] }).length)
          setSelected(null);
      });
      for (const layer of ["clusters", "pins", "markers"]) {
        map.on("mouseenter", layer, () => (map.getCanvas().style.cursor = "pointer"));
        map.on("mouseleave", layer, () => (map.getCanvas().style.cursor = ""));
      }
      // Hovering a pin (mouse only) shows the club's name and town.
      const hover = new Popup({
        closeButton: false,
        closeOnClick: false,
        className: "club-hover",
        maxWidth: "260px",
      });
      for (const layer of ["pins", "markers"]) {
        map.on("mousemove", layer, (e: MapLayerMouseEvent) => {
          const f = e.features?.[0];
          if (!f) return;
          const box = document.createElement("div");
          const name = document.createElement("strong");
          name.textContent = String(f.properties.name);
          box.append(name);
          if (f.properties.town) {
            const town = document.createElement("span");
            town.textContent = String(f.properties.town);
            box.append(town);
          }
          hover
            .setLngLat((f.geometry as GeoJSON.Point).coordinates as [number, number])
            .setOffset(layer === "markers" ? [0, -44] : [0, -10])
            .setDOMContent(box)
            .addTo(map);
        });
        map.on("mouseleave", layer, () => hover.remove());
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

  const active = filters.chips.length + (filters.query ? 1 : 0) + (filters.minCourts > COURTS_MIN ? 1 : 0);
  const club = selected != null ? (results.find((p) => p.id === selected) ?? null) : null;
  const sheet =
    "absolute z-30 flex flex-col border-2 border-ink-700 bg-ink-900/97 shadow-[0_-6px_0_var(--color-ink-990)] backdrop-blur transition-transform duration-300 ease-out";
  const pill =
    "flex-none rounded-full border-2 border-ink-700 bg-ink-900/95 shadow-[0_4px_0_var(--color-ink-990)] backdrop-blur";

  return (
    <div className="relative min-h-0 flex-1 overflow-hidden">
      {/* MapLibre's CSS forces position: relative on the map element, so size it from a wrapper. */}
      <div className="absolute inset-0">
        <div ref={container} className="h-full w-full" data-testid="map" />
      </div>

      {/* Floating search and quick controls */}
      <div className="pointer-events-none absolute inset-x-0 top-0 z-20 flex flex-col gap-2 p-3 md:right-auto md:w-[30rem]">
        <form
          onSubmit={searchPlace}
          className={`pointer-events-auto flex items-center gap-1 p-1 pl-4 ${pill}`}
        >
          <svg
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.4"
            aria-hidden
            className="flex-none text-cream/60"
          >
            <circle cx="11" cy="11" r="7" />
            <path d="M20 20l-4-4" />
          </svg>
          <label htmlFor="place" className="sr-only">
            Postcode or town
          </label>
          <input
            id="place"
            value={place}
            onChange={(e) => setPlace(e.target.value)}
            placeholder="Postcode or town"
            className="min-w-0 flex-1 bg-transparent px-2 py-2 outline-none placeholder:text-cream/50"
          />
          <button
            disabled={searching}
            className="rounded-full bg-brand-400 btn-chunky px-4 py-2 font-display text-sm text-ink-950"
          >
            {searching ? "…" : "GO"}
          </button>
        </form>
        {/* Phones swipe the chips sideways; wider screens wrap them so none are cut off. */}
        <div className="pointer-events-auto -mx-3 flex gap-2 overflow-x-auto px-3 pb-1.5 [scrollbar-width:none] md:mx-0 md:flex-wrap md:overflow-visible md:px-0">
          <button
            type="button"
            onClick={() => {
              setFiltersOpen(true);
              setListOpen(false);
              setSelected(null);
            }}
            aria-expanded={filtersOpen}
            aria-controls="map-filters"
            className={`flex items-center gap-1 px-2.5 py-1 text-xs font-bold ${pill}`}
          >
            <svg
              width="13"
              height="13"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.6"
              aria-hidden
            >
              <path d="M4 6h16M7 12h10M10 18h4" />
            </svg>
            Filters
            {active > 0 && (
              <span className="grid h-4 min-w-4 place-items-center rounded-full bg-brand-400 px-1 font-mono text-[10px] text-ink-950">
                {active}
              </span>
            )}
          </button>
          <button type="button" onClick={nearMe} className={`px-2.5 py-1 text-xs font-bold ${pill}`}>
            Near me
          </button>
          {available
            .filter((f) => f.group === "type" || f.group === "game")
            .map((f) => {
              const on = filters.chips.includes(f.id);
              return (
                <button
                  key={f.id}
                  type="button"
                  aria-pressed={on}
                  onClick={() => toggleChip(f.id)}
                  className={`px-2.5 py-1 text-xs font-bold ${pill} ${on ? "!border-brand-400 !bg-brand-400 text-ink-950" : ""}`}
                >
                  {f.label}
                </button>
              );
            })}
        </div>
        {filters.origin && (
          <div
            className={`pointer-events-auto flex items-center gap-2 self-start py-1 pl-3 pr-1 text-sm ${pill}`}
          >
            <label htmlFor="radius" className="sr-only">
              Distance
            </label>
            <select
              id="radius"
              value={filters.radiusMiles ?? ""}
              onChange={(e) =>
                setFilters((f) => ({ ...f, radiusMiles: e.target.value ? Number(e.target.value) : null }))
              }
              className="bg-transparent py-1 font-bold outline-none"
            >
              {DISTANCE_OPTIONS_MILES.map((m) => (
                <option key={m} value={m} className="bg-ink-900">
                  Within {m} miles
                </option>
              ))}
              <option value="" className="bg-ink-900">
                Any distance
              </option>
            </select>
            <span className="text-cream/60">of {filters.origin.label}</span>
            <button
              type="button"
              onClick={() => setFilters((f) => ({ ...f, origin: null, radiusMiles: null }))}
              aria-label={`Clear ${filters.origin.label}`}
              className="grid h-7 w-7 place-items-center rounded-full bg-ink-700"
            >
              ×
            </button>
          </div>
        )}
        {message && (
          <p
            role="status"
            className="pointer-events-auto self-start rounded-full bg-red-950/90 px-3 py-1.5 text-sm text-red-200"
          >
            {message}
          </p>
        )}
      </div>

      {/* Filters sheet: from the bottom on phones, a side panel on wider screens */}
      <section
        id="map-filters"
        aria-label="Search and filters"
        inert={!filtersOpen}
        className={`${sheet} inset-x-0 bottom-0 max-h-[80%] rounded-t-3xl border-b-0 md:inset-y-3 md:left-3 md:right-auto md:max-h-none md:w-96 md:rounded-3xl md:border-b-2 ${
          filtersOpen
            ? "translate-y-0 md:translate-x-0"
            : "pointer-events-none translate-y-full md:translate-x-[-110%] md:translate-y-0"
        }`}
      >
        <header className="flex items-center justify-between gap-3 px-5 pb-2 pt-4">
          <h2 className="text-xl">Filters</h2>
          <button
            type="button"
            onClick={() => setFiltersOpen(false)}
            aria-label="Close filters"
            className="grid h-10 w-10 place-items-center rounded-full bg-ink-700 text-xl"
          >
            ×
          </button>
        </header>
        <div className="flex flex-1 flex-col gap-5 overflow-y-auto px-5 pb-4">
          <div>
            <label htmlFor="name-filter" className="sr-only">
              Filter by club name
            </label>
            <input
              id="name-filter"
              value={filters.query}
              onChange={(e) => setFilters((f) => ({ ...f, query: e.target.value }))}
              placeholder="Filter by club name"
              className="w-full rounded-full border-2 border-ink-700 bg-ink-950 px-4 py-2 text-sm"
            />
          </div>
          <div className="flex flex-wrap gap-3 text-xs text-cream/70">
            <Legend colour={COLOURS.active} label="Partner (scannable)" />
            <Legend colour={COLOURS.double} label="Double XP on" />
            <Legend colour={COLOURS.inactive} label="Not scannable yet" />
          </div>
          {groups.map(({ g, items }) => (
            <fieldset key={g}>
              <legend className="mb-2 font-display text-xs tracking-wider text-cream/60">
                {GROUP_LABELS[g].toUpperCase()}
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
                      className={`rounded-full border-2 px-3 py-1 text-sm ${
                        on
                          ? "border-brand-400 bg-brand-400 text-ink-950"
                          : "border-ink-700 text-cream/85 hover:border-cream/40"
                      }`}
                    >
                      {f.label}{" "}
                      <span className={on ? "text-ink-950/60" : "text-cream/40"}>{counts[f.id]}</span>
                    </button>
                  );
                })}
              </div>
            </fieldset>
          ))}
        </div>
        {/* Phones: room for the raised Scan button below. */}
        <footer className="flex items-center gap-3 border-t-2 border-ink-700 px-5 pb-11 pt-3 md:pb-3">
          {active > 0 && (
            <button
              type="button"
              onClick={() => setFilters((f) => ({ ...f, chips: [], query: "", minCourts: COURTS_MIN }))}
              className="text-sm text-cream/70 underline"
            >
              Reset
            </button>
          )}
          <button
            type="button"
            onClick={() => setFiltersOpen(false)}
            className="ml-auto rounded-full bg-brand-400 btn-chunky px-5 py-2.5 font-display text-sm text-ink-950"
          >
            SHOW <span data-testid="result-count">{results.length}</span> CLUBS
          </button>
        </footer>
      </section>

      {/* Club card for a tapped pin */}
      {club && (
        <ClubCard
          club={club}
          tier={tiers[club.id]}
          facilities={facilities}
          onClose={() => setSelected(null)}
        />
      )}

      {/* Club list: a pull-up sheet on phones, a side panel on wider screens */}
      {!club && (
        <section
          id="club-list"
          aria-label="Clubs in this area"
          className={`${sheet} inset-x-0 bottom-0 rounded-t-3xl border-b-0 md:bottom-3 md:left-auto md:right-3 md:w-[26rem] md:rounded-3xl md:border-b-2 ${
            listOpen ? "h-[70%] md:top-3 md:h-auto" : ""
          } ${filtersOpen ? "pointer-events-none opacity-0 md:pointer-events-auto md:opacity-100" : ""}`}
        >
          <button
            type="button"
            onClick={() => setListOpen((o) => !o)}
            aria-expanded={listOpen}
            aria-controls="club-list-items"
            className={`flex w-full flex-col items-center gap-1 px-5 pt-2 ${listOpen ? "pb-3" : "pb-10 md:pb-3"}`}
          >
            <span aria-hidden className="h-1.5 w-10 rounded-full bg-cream/25" />
            <span className="flex w-full items-baseline justify-between gap-3">
              <span className="font-display text-lg">
                {listed.length} {listed.length === 1 ? "CLUB" : "CLUBS"}
              </span>
              <span className="text-xs text-cream/60">
                {filters.origin ? `nearest to ${filters.origin.label}` : "in this part of the map"}
              </span>
            </span>
            <span className="sr-only">{listOpen ? "Hide the list" : "Show the list"}</span>
          </button>
          {listOpen && (
            <>
              <ul
                id="club-list-items"
                className={`flex-1 divide-y divide-cream/5 overflow-y-auto px-4 ${listed.length > listLimit ? "" : "pb-10 md:pb-0"}`}
                data-testid="club-list"
              >
                {listed.slice(0, listLimit).map((p) => (
                  <li key={p.id}>
                    <button
                      type="button"
                      onClick={() => {
                        mapRef.current?.flyTo({ center: [p.lng, p.lat], zoom: 13 });
                        setSelected(p.id);
                        setListOpen(false);
                      }}
                      className="flex w-full items-center gap-3 py-3 text-left"
                    >
                      <MetalPin
                        name={p.name}
                        look={tiers[p.id] ?? (p.collected ? "bronze" : "locked")}
                        size="sm"
                      />
                      <span className="flex min-w-0 flex-col">
                        <span className="truncate font-bold">{p.name}</span>
                        <span className="truncate text-xs text-cream/55">
                          {[
                            p.town,
                            p.distance != null ? formatMiles(p.distance) : null,
                            p.totalCourts ? `${p.totalCourts} courts` : null,
                          ]
                            .filter(Boolean)
                            .join(" · ")}
                        </span>
                        <ClubTags p={p} tier={tiers[p.id]} />
                      </span>
                    </button>
                  </li>
                ))}
                {listed.length === 0 && (
                  <li className="py-6 text-sm text-cream/60">
                    No clubs here. Zoom out or change the filters.
                  </li>
                )}
              </ul>
              {listed.length > listLimit && (
                <button
                  type="button"
                  onClick={() => setListLimit((n) => n + 40)}
                  className="border-t border-cream/10 pb-11 pt-3 text-sm text-brand-300 md:pb-3"
                >
                  Show more ({listed.length - listLimit} left)
                </button>
              )}
            </>
          )}
        </section>
      )}
    </div>
  );
}

const FACT_ORDER: FacilityCategory[] = ["courts", "format", "venue", "facility", "coaching"];

/** The quick look at a club: the facts a player needs before deciding to go. */
function ClubCard({
  club,
  tier,
  facilities,
  onClose,
}: {
  club: PinResult;
  tier?: Tier;
  facilities: Facility[];
  onClose: () => void;
}) {
  const facts = facilities
    .filter((f) => club.facilities.includes(f.slug))
    .sort((a, b) => FACT_ORDER.indexOf(a.category) - FACT_ORDER.indexOf(b.category));
  const shown = facts.slice(0, 9);
  const stat = "flex flex-col items-center rounded-2xl bg-ink-950/60 px-2 py-2 text-center";
  return (
    <section
      aria-label={club.name}
      className="absolute inset-x-3 bottom-12 z-30 flex max-h-[62%] flex-col gap-3 overflow-y-auto rounded-3xl border-2 border-ink-700 bg-ink-900 p-4 shadow-[0_6px_0_var(--color-ink-990)] md:bottom-3 md:left-auto md:max-h-[calc(100%-1.5rem)] md:w-96"
    >
      <div className="flex items-start gap-3">
        <MetalPin name={club.name} look={tier ?? (club.collected ? "bronze" : "locked")} />
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <h2 className="text-lg leading-tight">{club.name}</h2>
          <p className="text-sm text-cream/65">
            {[
              club.town,
              club.distance != null ? formatMiles(club.distance) : null,
              club.approximate ? "approximate location" : null,
            ]
              .filter(Boolean)
              .join(" · ")}
          </p>
          <ClubTags p={club} tier={tier} />
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="grid h-9 w-9 flex-none place-items-center rounded-full bg-ink-700 text-lg"
        >
          ×
        </button>
      </div>

      <dl className="grid grid-cols-3 gap-2" data-testid="club-stats">
        <div className={stat}>
          <dt className="order-2 text-[11px] text-cream/55">Courts</dt>
          <dd className="font-display text-lg">{club.totalCourts ?? "?"}</dd>
        </div>
        <div className={stat}>
          <dt className="order-2 text-[11px] text-cream/55">
            {club.reviewCount
              ? `${club.reviewCount} player ${club.reviewCount === 1 ? "review" : "reviews"}`
              : "Players"}
          </dt>
          <dd className="font-display text-lg">
            {club.playerScore != null ? `★ ${club.playerScore.toFixed(1)}` : "New"}
          </dd>
        </div>
        <div className={stat}>
          <dt className="order-2 text-[11px] text-cream/55">Scan in</dt>
          <dd className={`font-display text-lg ${club.partner ? "text-brand-400" : "text-cream/40"}`}>
            {club.doubleXp ? "2× XP" : club.partner ? "Yes" : "Not yet"}
          </dd>
        </div>
      </dl>

      {facts.length > 0 ? (
        <ul className="flex flex-wrap gap-1.5 text-xs" aria-label="What the club has">
          {shown.map((f) => (
            <li key={f.slug} className="rounded-full border border-ink-700 bg-ink-950/50 px-2.5 py-1">
              {f.label}
            </li>
          ))}
          {facts.length > shown.length && (
            <li className="px-1 py-1 text-cream/55">+{facts.length - shown.length} more</li>
          )}
        </ul>
      ) : (
        <p className="text-xs text-cream/55">
          {club.partner
            ? "This club hasn't added its facilities yet."
            : "No details yet. Know this club? Tell them to claim it on PadelHunt."}
        </p>
      )}

      <div className="grid grid-cols-2 gap-2">
        <Link
          href={`/clubs/${club.slug}`}
          className="rounded-full bg-brand-400 btn-chunky py-2.5 text-center font-display text-sm text-ink-950"
        >
          VIEW CLUB
        </Link>
        <a
          href={`https://www.google.com/maps/dir/?api=1&destination=${club.lat},${club.lng}`}
          target="_blank"
          rel="noopener"
          className="rounded-full border-2 border-ink-700 py-2.5 text-center font-display text-sm"
        >
          DIRECTIONS
        </a>
      </div>
    </section>
  );
}

function ClubTags({ p, tier }: { p: PinResult; tier?: Tier }) {
  return (
    <span className="mt-1 flex flex-wrap gap-1 text-[11px]">
      {p.doubleXp && (
        <span className="rounded-full bg-[#f2be2a]/20 px-2 py-0.5 font-bold text-[#f2be2a]">Double XP</span>
      )}
      {p.partner && <span className="rounded-full bg-brand-400/15 px-2 py-0.5 text-brand-300">Partner</span>}
      {p.chappersTour && <span className="rounded-full bg-ball/15 px-2 py-0.5 text-ball">Chappers Tour</span>}
      {p.collected && (
        <span className="rounded-full bg-cream/10 px-2 py-0.5 capitalize">
          ✓ {tier ? `${tier} pin` : "Collected"}
        </span>
      )}
      {p.inQuest && (
        <span className="rounded-full bg-court/25 px-2 py-0.5 text-[#9dbcff]">In a live quest</span>
      )}
      {p.hasPerk && <span className="rounded-full bg-cream/10 px-2 py-0.5">Club perk</span>}
      {p.hasBooking && <span className="rounded-full bg-cream/10 px-2 py-0.5">Book online</span>}
      {p.playerScore != null && (
        <span className="rounded-full bg-cream/10 px-2 py-0.5">
          ★ {p.playerScore.toFixed(1)} <span className="text-cream/50">({p.reviewCount})</span>
        </span>
      )}
    </span>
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
