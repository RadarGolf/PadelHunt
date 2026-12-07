/** Major UK cities, biggest first, so a zoomed-out map has places to aim for. Order = priority when labels collide. */
export type City = { name: string; lat: number; lng: number };

export const CITIES: City[] = [
  { name: "London", lat: 51.507, lng: -0.128 },
  { name: "Birmingham", lat: 52.486, lng: -1.89 },
  { name: "Manchester", lat: 53.48, lng: -2.242 },
  { name: "Glasgow", lat: 55.864, lng: -4.252 },
  { name: "Edinburgh", lat: 55.953, lng: -3.188 },
  { name: "Cardiff", lat: 51.481, lng: -3.179 },
  { name: "Belfast", lat: 54.597, lng: -5.93 },
  { name: "Leeds", lat: 53.8, lng: -1.549 },
  { name: "Newcastle", lat: 54.978, lng: -1.618 },
  { name: "Bristol", lat: 51.455, lng: -2.588 },
  { name: "Liverpool", lat: 53.408, lng: -2.991 },
  { name: "Sheffield", lat: 53.381, lng: -1.47 },
  { name: "Southampton", lat: 50.91, lng: -1.404 },
  { name: "Nottingham", lat: 52.954, lng: -1.158 },
  { name: "Norwich", lat: 52.63, lng: 1.297 },
  { name: "Plymouth", lat: 50.376, lng: -4.143 },
  { name: "Aberdeen", lat: 57.149, lng: -2.094 },
  { name: "Brighton", lat: 50.823, lng: -0.137 },
  { name: "Leicester", lat: 52.637, lng: -1.14 },
  { name: "Exeter", lat: 50.718, lng: -3.534 },
  { name: "Cambridge", lat: 52.205, lng: 0.122 },
  { name: "Oxford", lat: 51.752, lng: -1.258 },
  { name: "Hull", lat: 53.746, lng: -0.337 },
  { name: "York", lat: 53.96, lng: -1.087 },
  { name: "Swansea", lat: 51.621, lng: -3.944 },
  { name: "Dundee", lat: 56.462, lng: -2.971 },
  { name: "Inverness", lat: 57.478, lng: -4.224 },
  { name: "Carlisle", lat: 54.892, lng: -2.933 },
  { name: "Ipswich", lat: 52.056, lng: 1.148 },
  { name: "Coventry", lat: 52.406, lng: -1.512 },
  { name: "Stoke-on-Trent", lat: 53.003, lng: -2.18 },
  { name: "Derby", lat: 52.922, lng: -1.477 },
  { name: "Reading", lat: 51.454, lng: -0.978 },
  { name: "Milton Keynes", lat: 52.041, lng: -0.76 },
  { name: "Bournemouth", lat: 50.72, lng: -1.88 },
  { name: "Preston", lat: 53.763, lng: -2.703 },
  { name: "Middlesbrough", lat: 54.574, lng: -1.235 },
  { name: "Canterbury", lat: 51.28, lng: 1.08 },
  { name: "Gloucester", lat: 51.864, lng: -2.238 },
  { name: "Lincoln", lat: 53.23, lng: -0.54 },
];

type Region = { latitude: number; longitude: number; latitudeDelta: number; longitudeDelta: number };
type Point = { lat: number; lng: number };

/** City labels show from this zoom outwards (map spans more than this many degrees of latitude). */
export const CITY_ZOOM = 2;
/** A club counts towards its nearest city if it is within this many km. */
const NEAR_KM = 40;

function km(a: Point, b: Point) {
  const r = Math.PI / 180;
  const x = (b.lng - a.lng) * r * Math.cos(((a.lat + b.lat) / 2) * r);
  const y = (b.lat - a.lat) * r;
  return Math.sqrt(x * x + y * y) * 6371;
}

/** How many clubs sit around each city (each club counts once, towards its nearest city). */
export function cityCounts(pins: Point[]): Map<string, number> {
  const out = new Map<string, number>();
  for (const p of pins) {
    let best: City | null = null;
    let bestKm = NEAR_KM;
    for (const c of CITIES) {
      const d = km(p, c);
      if (d < bestKm) {
        best = c;
        bestKm = d;
      }
    }
    if (best) out.set(best.name, (out.get(best.name) ?? 0) + 1);
  }
  return out;
}

/** Rough on-screen size of a label in points: name in 12pt caps, count pill underneath. */
const labelW = (c: City) => Math.max(64, c.name.length * 8.5 + 12);
const LABEL_H = 38;

export type CityLabel = City & { above: boolean };

/**
 * Cities to label in this view (w x h = map size in points). Bigger cities win when labels
 * would overlap, so zooming in reveals more of them. A label that would collide below its
 * city tries sitting above it instead (so Edinburgh and Glasgow both fit).
 */
export function visibleCities(r: Region, w = 400, h = 850): CityLabel[] {
  if (r.latitudeDelta <= CITY_ZOOM) return [];
  const pxLat = h / r.latitudeDelta;
  const pxLng = w / r.longitudeDelta;
  // Screen box of a label: centred on the city across, hanging below it (or sitting above it).
  const box = (c: City, above: boolean) => {
    const x = (c.lng - r.longitude) * pxLng;
    const y = (r.latitude - c.lat) * pxLat + (above ? -LABEL_H : 0);
    const half = labelW(c) / 2;
    return { l: x - half, r: x + half, t: y, b: y + LABEL_H };
  };
  const shown: { c: City; above: boolean; b: ReturnType<typeof box> }[] = [];
  for (const c of CITIES) {
    for (const above of [false, true]) {
      const b = box(c, above);
      const inside = b.l > -w / 2 + 4 && b.r < w / 2 - 4 && b.t > -h / 2 && b.b < h / 2;
      const hits = shown.some((o) => b.l < o.b.r + 6 && b.r > o.b.l - 6 && b.t < o.b.b && b.b > o.b.t);
      if (inside && !hits) {
        shown.push({ c, above, b });
        break;
      }
    }
  }
  return shown.map(({ c, above }) => ({ ...c, above }));
}
