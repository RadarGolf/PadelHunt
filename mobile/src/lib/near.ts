import { useMemo } from "react";
import { useUserId } from "./auth";
import { getPins, getProfile, useLoad, type Pin } from "./data";
import { searchPlaces, type PlaceRow } from "./places";
import UK_PLACES from "./uk-places.json";
import { metres, miles, sharedPins, sharePins, useFix } from "./where";

export const TEN_MILES = 16_093;

/** Where to look for clubs: where the player is now, or their home town when the phone won't say. */
export function useNear() {
  const fix = useFix();
  const uid = useUserId();
  const profile = useLoad(() => (uid ? getProfile(uid) : Promise.resolve(null)), [uid]);
  const town = profile.data?.homeArea?.name ?? null;
  const at = useMemo(() => {
    if (fix) return { lat: fix.lat, lng: fix.lng };
    const home = town ? searchPlaces(town, UK_PLACES as PlaceRow[], 1)[0] : undefined;
    return home ? { lat: home.lat, lng: home.lng } : null;
  }, [fix, town]);
  return { at, town, homeClub: profile.data ? profile.data.homeClub : undefined, here: !!fix, ready: !!fix || !profile.loading };
}

/** The clubs list, loaded once and shared with the map and the Scan button. */
export async function clubPins(): Promise<Pin[]> {
  const have = sharedPins();
  if (have.length) return have;
  const p = await getPins();
  sharePins(p);
  return p;
}

/** A club's cover photo, when it has one. */
export const photoOf = (pins: Pin[] | null | undefined, slug: string) => pins?.find((p) => p.slug === slug)?.photos[0]?.uri ?? null;

/** "Leeds, 1.8 miles", with the distance only when we know where the player is. */
export function whereLine(club: { town: string | null; lat: number; lng: number }, near: { at: { lat: number; lng: number } | null; here: boolean }): string {
  const far = near.here && near.at ? miles(metres(near.at, club)).replace(/ mi$/, " miles") : null;
  return [club.town, far].filter(Boolean).join(", ") || "UK";
}
