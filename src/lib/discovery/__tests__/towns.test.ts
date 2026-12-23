import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import {
  addressLinks,
  cityFor,
  countyOf,
  findPostcodes,
  lookupPostcodes,
  pageText,
  townBeforePostcode,
  type Place,
  type PostcodeFacts,
} from "../towns";

const places = JSON.parse(readFileSync("mobile/src/lib/uk-places.json", "utf8")) as Place[];
const at = (o: Partial<PostcodeFacts> & { lat: number; lng: number }): PostcodeFacts => ({
  postcode: "AA1 1AA",
  county: null,
  district: null,
  region: null,
  country: "England",
  ...o,
});

describe("reading a club website", () => {
  it("finds postcodes in text and structured data, most mentioned first", () => {
    const html = `<html><script>var x="ZZ9 9ZZ"</script><footer>Unit 2<br>Bradford BD4 7SL</footer>
      <p>Find us at BD4 7SL</p><script type="application/ld+json">{"postalCode":"LS1 4AP"}</script></html>`;
    expect(findPostcodes(pageText(html))).toEqual(["BD4 7SL", "LS1 4AP"]);
  });

  it("reads postcodes written without a space", () => {
    expect(findPostcodes("Falmouth TR114JB")).toEqual(["TR11 4JB"]);
  });

  it("follows only same-site contact and location links", () => {
    const html = `<a href="/contact-us">Contact</a><a href="https://www.club.co.uk/find-us">Find us</a>
      <a href="https://facebook.com/contact">Contact</a><a href="/courts">Courts</a><a href="#about">About</a>`;
    expect(addressLinks(html, "https://club.co.uk/")).toEqual([
      "https://club.co.uk/contact-us",
      "https://www.club.co.uk/find-us",
    ]);
  });

  it("takes the town named next to the postcode", () => {
    const text = pageText("<p>Cricket Club, Trescobeas Rd, Falmouth TR11 4JB</p>");
    expect(townBeforePostcode(text, "TR11 4JB", places, { lat: 50.16, lng: -5.09 })).toBe("Falmouth");
    expect(
      townBeforePostcode("Plaza, Sutton Coldfield, B72 1AA", "B72 1AA", places, { lat: 52.56, lng: -1.82 }),
    ).toBe("Sutton Coldfield");
  });
});

describe("which city a club counts towards", () => {
  it("splits London into five by postcode", () => {
    const london = (postcode: string) =>
      cityFor(at({ postcode, lat: 51.5, lng: -0.1, region: "London" }), null, places);
    expect(london("SW15 1AA")).toBe("South London");
    expect(london("EC1A 1BB")).toBe("Central London");
    expect(london("N1 9GU")).toBe("North London");
    expect(london("E14 5AB")).toBe("East London");
    expect(london("W4 2AA")).toBe("West London");
    expect(london("HA9 0WS")).toBe("West London");
    expect(london("BR1 1AA")).toBe("South London");
  });

  it("uses the city the council area is named after", () => {
    expect(cityFor(at({ lat: 53.83, lng: -1.77, district: "Bradford" }), "Shipley", places)).toBe("Bradford");
    expect(
      cityFor(
        at({ lat: 55.96, lng: -3.29, district: "City of Edinburgh", country: "Scotland" }),
        null,
        places,
      ),
    ).toBe("Edinburgh");
    expect(cityFor(at({ lat: 54.95, lng: -1.6, district: "Gateshead" }), "Gateshead", places)).toBe(
      "Gateshead",
    );
  });

  it("falls back to a big city close by, else the club's own town", () => {
    expect(cityFor(at({ lat: 50.83, lng: -0.17, district: "Brighton and Hove" }), "Hove", places)).toBe(
      "Brighton",
    );
    expect(cityFor(at({ lat: 53.33, lng: -2.23, district: "Cheshire East" }), "Wilmslow", places)).toBe(
      "Wilmslow",
    );
  });
});

describe("which county a club counts towards", () => {
  it("uses traditional counties, not council areas", () => {
    expect(countyOf(at({ lat: 51.46, lng: -0.22, region: "London", district: "Wandsworth" }))).toBe(
      "Greater London",
    );
    expect(countyOf(at({ lat: 53.8, lng: -1.75, district: "Bradford" }))).toBe("West Yorkshire");
    expect(countyOf(at({ lat: 51.45, lng: -0.97, district: "Reading" }))).toBe("Berkshire");
    expect(countyOf(at({ lat: 51.7, lng: 0.47, county: "Essex", district: "Chelmsford" }))).toBe("Essex");
    expect(countyOf(at({ lat: 51.48, lng: -3.18, district: "Cardiff", country: "Wales" }))).toBe(
      "South Glamorgan",
    );
    expect(countyOf(at({ lat: 55.86, lng: -4.25, district: "Glasgow City", country: "Scotland" }))).toBe(
      "Lanarkshire",
    );
    expect(countyOf(at({ lat: 54.6, lng: -5.93, district: "Belfast", country: "Northern Ireland" }))).toBe(
      "County Antrim",
    );
  });
});

describe("postcode lookups", () => {
  it("keeps the ONS facts and drops unknown postcodes", async () => {
    const fetchImpl = vi.fn(async () =>
      Response.json({
        result: [
          {
            query: "BD4 7SL",
            result: {
              postcode: "BD4 7SL",
              latitude: 53.78,
              longitude: -1.73,
              admin_county: null,
              admin_district: "Bradford",
              region: "Yorkshire and The Humber",
              country: "England",
            },
          },
          { query: "ZZ9 9ZZ", result: null },
        ],
      }),
    );
    const out = await lookupPostcodes(["BD4 7SL", "ZZ9 9ZZ"], fetchImpl as unknown as typeof fetch);
    expect([...out.keys()]).toEqual(["BD4 7SL"]);
    expect(out.get("BD4 7SL")?.district).toBe("Bradford");
  });
});
