import { useMemo } from "react";
import { useUserId } from "./auth";
import { getPins, getProfile, useLoad, type Pin } from "./data";
import { searchPlaces, type PlaceRow } from "./places";
import UK_PLACES from "./uk-places.json";
import { sharedPins, sharePins, useFix } from "./where";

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
  return { at, town, here: !!fix, ready: !!fix || !profile.loading };
}

/** The clubs list, loaded once and shared with the map and the Scan button. */
export async function clubPins(): Promise<Pin[]> {
  const have = sharedPins();
  if (have.length) return have;
  const p = await getPins();
  sharePins(p);
  return p;
}
