/** A padel venue found by an outside source, before it is merged into our clubs table. */
export type FoundVenue = {
  source: "google" | "osm";
  /** Google place id or OSM element id like "way/123". */
  sourceId: string;
  name: string;
  lat: number;
  lng: number;
  address?: string;
  postcode?: string;
  website?: string;
  closed?: boolean;
  /** Google's business types (e.g. sporting_goods_store). Used to sort venues at import, never stored. */
  types?: string[];
};

export type Rect = { south: number; west: number; north: number; east: number };

/** Great Britain and Northern Ireland, generously. */
export const UK_RECT: Rect = { south: 49.8, west: -8.7, north: 60.9, east: 1.9 };
