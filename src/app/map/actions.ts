"use server";

import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { normalisePostcode } from "@/lib/geo";

export type GeocodeResult =
  { ok: true; lat: number; lng: number; label: string } | { ok: false; message: string };

const POSTCODES_API = "https://api.postcodes.io";

/** Turns a UK postcode or town name into a map point, using postcodes.io (free, no key). */
export async function geocodePlace(input: string): Promise<GeocodeResult> {
  const text = z.string().trim().min(2).max(80).safeParse(input);
  if (!text.success) return { ok: false, message: "Type a postcode or town." };

  try {
    const postcode = normalisePostcode(text.data);
    if (postcode) {
      const path = postcode.includes(" ") ? "postcodes" : "outcodes";
      const res = await fetch(`${POSTCODES_API}/${path}/${encodeURIComponent(postcode)}`, {
        next: { revalidate: 86_400 },
      });
      if (res.ok) {
        const { result } = await res.json();
        if (result?.latitude != null) {
          return { ok: true, lat: result.latitude, lng: result.longitude, label: postcode };
        }
      }
    }
    const res = await fetch(`${POSTCODES_API}/places?limit=1&q=${encodeURIComponent(text.data)}`, {
      next: { revalidate: 86_400 },
    });
    if (res.ok) {
      const { result } = await res.json();
      const place = result?.[0];
      if (place) return { ok: true, lat: place.latitude, lng: place.longitude, label: place.name_1 };
    }
    return { ok: false, message: `We couldn't find "${text.data}".` };
  } catch {
    return { ok: false, message: "Location search is unavailable right now." };
  }
}

/** The signed-in player's collected club ids, or null when signed out. */
export async function getMyCollectedClubIds(): Promise<number[] | null> {
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  if (!claims?.claims?.sub) return null;
  const { data } = await supabase.from("my_collection").select("club_id");
  return (data ?? []).flatMap((r) => (r.club_id != null ? [r.club_id] : []));
}
