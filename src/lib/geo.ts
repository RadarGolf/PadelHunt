export type LatLng = { lat: number; lng: number };

const EARTH_RADIUS_M = 6_371_000;
export const METRES_PER_MILE = 1609.344;

/** Great-circle distance in metres. */
export function distanceMetres(a: LatLng, b: LatLng): number {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.sqrt(h));
}

export function formatMiles(metres: number): string {
  const miles = metres / METRES_PER_MILE;
  return miles < 10 ? `${miles.toFixed(1)} mi` : `${Math.round(miles)} mi`;
}

const POSTCODE_RE = /^([A-Z]{1,2}\d[A-Z\d]?)\s*(\d[A-Z]{2})?$/i;

/** Normalises a full UK postcode or outcode ("m125bt" -> "M12 5BT"), or returns null. */
export function normalisePostcode(input: string): string | null {
  const m = input.trim().toUpperCase().match(POSTCODE_RE);
  if (!m) return null;
  return m[2] ? `${m[1]} ${m[2]}` : m[1];
}
