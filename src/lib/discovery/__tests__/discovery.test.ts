import { describe, expect, it, vi } from "vitest";
import { discoverGoogle, gridRects, postcodeFromAddress, splitRect } from "../google";
import { matchExisting, mergeVenues, needsReview, similarNames } from "../merge";
import { parseOverpass } from "../osm";
import type { FoundVenue, Rect } from "../types";

const venue = (o: Partial<FoundVenue>): FoundVenue => ({
  source: "google",
  sourceId: "g1",
  name: "Carbon Padel Club",
  lat: 53.4689,
  lng: -2.2051,
  ...o,
});

describe("google discovery", () => {
  it("reads postcodes from addresses", () => {
    expect(postcodeFromAddress("Unit 9, Vaughan St, Manchester M12 5BT, UK")).toBe("M12 5BT");
    expect(postcodeFromAddress("Somewhere, UK")).toBeUndefined();
  });

  it("splits a busy area into quarters and keeps searching", async () => {
    // The first (whole-area) search returns 3 full pages; every quarter returns 1 venue.
    let first = true;
    const fetchImpl = vi.fn(async (_u: string, init?: RequestInit) => {
      const body = JSON.parse(String(init!.body));
      const r = body.locationRestriction.rectangle;
      const page = (n: number, token?: string) =>
        new Response(
          JSON.stringify({
            places: Array.from({ length: n }, (_, i) => ({
              id: `${r.low.latitude}:${r.low.longitude}:${r.high.latitude}:${body.pageToken ?? 0}:${i}`,
              displayName: { text: `Padel ${i}` },
              location: { latitude: r.low.latitude, longitude: r.low.longitude },
            })),
            nextPageToken: token,
          }),
        );
      if (first) {
        if (!body.pageToken) return page(20, "p2");
        if (body.pageToken === "p2") return page(20, "p3");
        first = false;
        return page(20);
      }
      return page(1);
    });
    const rect: Rect = { south: 50, west: -1, north: 51, east: 0 };
    const res = await discoverGoogle("key", rect, { fetchImpl: fetchImpl as unknown as typeof fetch });
    expect(res.calls).toBe(3 + 4);
    expect(res.venues).toHaveLength(60 + 4);
  });

  it("covers the UK with a grid", () => {
    const tiles = gridRects({ south: 50, west: -2, north: 52, east: 0 }, 1);
    expect(tiles).toHaveLength(4);
    expect(splitRect(tiles[0])).toHaveLength(4);
  });
});

describe("osm", () => {
  it("keeps named venues and reads address tags", () => {
    const out = parseOverpass({
      elements: [
        {
          type: "way",
          id: 1,
          center: { lat: 51.5, lon: -0.1 },
          tags: { name: "Padel Social", "addr:postcode": "e1 6an", sport: "padel" },
        },
        { type: "way", id: 2, center: { lat: 51.5, lon: -0.1 }, tags: { sport: "padel" } },
      ],
    });
    expect(out).toEqual([
      expect.objectContaining({ sourceId: "way/1", name: "Padel Social", postcode: "E1 6AN", source: "osm" }),
    ]);
  });
});

describe("merging", () => {
  it("treats close venues with similar names as one club", () => {
    const merged = mergeVenues([
      venue({}),
      venue({
        source: "osm",
        sourceId: "way/9",
        name: "The Carbon Padel Club",
        lat: 53.4692,
        lng: -2.2049,
        postcode: "M12 5BT",
      }),
    ]);
    expect(merged).toHaveLength(1);
    expect(merged[0]).toMatchObject({ googlePlaceId: "g1", osmId: "way/9", postcode: "M12 5BT" });
  });

  it("keeps neighbouring but different clubs apart", () => {
    const merged = mergeVenues([
      venue({}),
      venue({ sourceId: "g2", name: "Powerleague Nicholls", lat: 53.4699 }),
    ]);
    expect(merged).toHaveLength(2);
  });

  it("drops permanently closed venues", () => {
    expect(mergeVenues([venue({ closed: true })])).toHaveLength(0);
  });

  it("flags Google results without padel in the name for review", () => {
    const [shop] = mergeVenues([venue({ name: "Sweatshop Manchester" })]);
    expect(needsReview(shop)).toBe(true);
    const [club] = mergeVenues([venue({})]);
    expect(needsReview(club)).toBe(false);
  });

  it("compares names ignoring filler words", () => {
    expect(similarNames("Pure Padel Manchester", "Pure Padel Club Manchester")).toBe(true);
    expect(similarNames("Pure Padel Manchester", "Rocket Padel Manchester")).toBe(true); // shares "manchester"
    expect(similarNames("Pure Padel", "Rocket Padel")).toBe(false);
  });

  it("matches a tour club with an approximate pin a few km away by name", () => {
    const [v] = mergeVenues([venue({})]);
    const existing = [
      {
        slug: "the-carbon-padel-club",
        name: "The Carbon Padel Club",
        town: "Manchester",
        lat: 53.47,
        lng: -2.23,
        approximate: true,
      },
      {
        slug: "other",
        name: "Other Padel",
        town: "Manchester",
        lat: 53.4719,
        lng: -2.2051,
        approximate: false,
      },
    ];
    expect(matchExisting(v, existing)?.slug).toBe("the-carbon-padel-club");
  });

  it("does not match different clubs that only share a town name", () => {
    const [v] = mergeVenues([venue({ name: "Brand New Padel Leeds", lat: 53.79, lng: -1.55 })]);
    const existing = [
      { slug: "pukka", name: "Pukka Padel Leeds", town: "Leeds", lat: 53.8, lng: -1.54, approximate: true },
    ];
    expect(matchExisting(v, existing)).toBeUndefined();
  });
});

describe("review rules", () => {
  it("keeps UK addresses only", async () => {
    const { isUkAddress } = await import("../google");
    expect(isUkAddress("1 Road, Belfast BT1 1AA, UK")).toBe(true);
    expect(isUkAddress("Leixlip, Co. Kildare, Ireland")).toBe(false);
    expect(isUkAddress("Ancroft St, Glasgow G20 7HH")).toBe(true);
    expect(isUkAddress("Some Road, Lisburn, Northern Ireland")).toBe(true);
  });
  it("sends coaches and companies to review", () => {
    for (const name of [
      "Myles Huart | Padel Coach",
      "Padel Proof Agency",
      "Carbon Padel Ltd",
      "Padel Holidays",
    ]) {
      const [v] = mergeVenues([venue({ name })]);
      expect(needsReview(v)).toBe(true);
    }
    const [club] = mergeVenues([venue({ name: "Padel District - Waltham Abbey" })]);
    expect(needsReview(club)).toBe(false);
  });
});

describe("tour club matching", () => {
  it.each([
    ["Driffield Padel Court", "Driffield Padel Court", "Driffield"],
    ["The Padel Hub RG1 Reading", "PADELHUB Reading", "Reading"],
    ["Wetherby Padel Club", "Wetherby Padel Club", "Wetherby"],
  ])("matches %s to %s", async (tour, google, town) => {
    const { nameMatchScore } = await import("../merge");
    expect(nameMatchScore(tour, google, town)).toBeGreaterThan(0);
  });
  it("prefers the exact name over a longer one nearby", () => {
    const [v] = mergeVenues([venue({ name: "The Padel Club Wilmslow", lat: 53.33, lng: -2.23 })]);
    const existing = [
      {
        slug: "wilmslow",
        name: "The Padel Club Wilmslow",
        town: "Wilmslow",
        lat: 53.32,
        lng: -2.23,
        approximate: true,
      },
    ];
    expect(matchExisting(v, existing)?.slug).toBe("wilmslow");
    const [handforth] = mergeVenues([
      venue({ name: "The Padel Club Handforth Dean", lat: 53.34, lng: -2.21 }),
    ]);
    expect(matchExisting(handforth, existing)).toBeUndefined();
  });
  it("sends installers and manufacturers to review", () => {
    const [v] = mergeVenues([venue({ name: "Padel Installation UK" })]);
    expect(needsReview(v)).toBe(true);
  });
});

describe("shops and brands", () => {
  it("rejects places Google files only as shops or trade businesses", async () => {
    const { importStatus } = await import("../merge");
    for (const types of [
      ["sporting_goods_store", "sportswear_store", "clothing_store", "store"],
      ["wholesaler", "service"],
      ["general_contractor", "service"],
      ["travel_agency", "service"],
    ]) {
      const [v] = mergeVenues([venue({ name: "Nossa Padel", types })]);
      expect(importStatus(v)).toBe("rejected");
    }
  });
  it("keeps clubs that also sell kit or coffee", async () => {
    const { importStatus } = await import("../merge");
    const [v] = mergeVenues([
      venue({
        name: "Rocket Padel",
        types: ["sporting_goods_store", "sports_club", "sports_activity_location", "store"],
      }),
    ]);
    expect(importStatus(v)).toBe("unclaimed");
    const [plain] = mergeVenues([
      venue({ name: "Square One Padel", types: ["point_of_interest", "establishment"] }),
    ]);
    expect(importStatus(plain)).toBe("unclaimed");
  });
  it("sends racket stringers and shops by name to review", () => {
    for (const name of ["Padel Restringing Leeds", "Padel Rackets Direct", "Sports Direct Padel"]) {
      const [v] = mergeVenues([venue({ name })]);
      expect(needsReview(v)).toBe(true);
    }
  });
});
