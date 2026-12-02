import "server-only";

/** Facts postcodes.io returns for a full UK postcode (ONS data, free, no key). */
export type PostcodeInfo = {
  postcode: string;
  lat: number;
  lng: number;
  county: string | null;
  district: string | null;
  region: string | null;
  country: string | null;
};

const API = "https://api.postcodes.io";

/** Looks up to 100 postcodes per request. Unknown postcodes are left out of the result. */
export async function lookupPostcodes(postcodes: string[], fetchImpl: typeof fetch = fetch) {
  const out = new Map<string, PostcodeInfo>();
  const unique = [...new Set(postcodes.map((p) => p.trim().toUpperCase()).filter(Boolean))];
  for (let i = 0; i < unique.length; i += 100) {
    const batch = unique.slice(i, i + 100);
    const res = await fetchImpl(`${API}/postcodes`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ postcodes: batch }),
    });
    if (!res.ok) throw new Error(`postcodes.io returned ${res.status}`);
    const body = (await res.json()) as {
      result: { query: string; result: Record<string, unknown> | null }[];
    };
    for (const { query, result } of body.result) {
      if (!result || result.latitude == null) continue;
      out.set(query.toUpperCase(), {
        postcode: String(result.postcode),
        lat: Number(result.latitude),
        lng: Number(result.longitude),
        county: (result.admin_county as string) ?? null,
        district: (result.admin_district as string) ?? null,
        region: (result.region as string) ?? null,
        country: (result.country as string) ?? null,
      });
    }
  }
  return out;
}

/**
 * The county a club counts towards for county quests. Two-tier areas have an
 * admin_county; unitary authorities and metropolitan boroughs don't, so we use
 * the district (e.g. "Manchester", "Brighton and Hove").
 */
export function countyName(info: PostcodeInfo): string | null {
  return info.county ?? info.district;
}
