import { describe, expect, it, vi } from "vitest";
import { countyName, lookupPostcodes } from "@/lib/postcodes";

describe("lookupPostcodes", () => {
  it("batches requests and keeps only known postcodes", async () => {
    const fetchImpl = vi.fn(async (_url: string, init?: RequestInit) => {
      const { postcodes } = JSON.parse(String(init!.body)) as { postcodes: string[] };
      return new Response(
        JSON.stringify({
          result: postcodes.map((q) => ({
            query: q,
            result:
              q === "BAD 1AA"
                ? null
                : {
                    postcode: q,
                    latitude: 53.47,
                    longitude: -2.2,
                    admin_county: null,
                    admin_district: "Manchester",
                    region: "North West",
                    country: "England",
                  },
          })),
        }),
      );
    });
    const list = Array.from({ length: 150 }, (_, i) => `M${i} 1AA`).concat("BAD 1AA");
    const out = await lookupPostcodes(list, fetchImpl as unknown as typeof fetch);
    expect(fetchImpl).toHaveBeenCalledTimes(2);
    expect(out.size).toBe(150);
    expect(countyName(out.get("M1 1AA")!)).toBe("Manchester");
  });
});
