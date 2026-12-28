import { router } from "expo-router";
import { getCollection, recordScan } from "./data";
import { keepScan } from "./saved-scans";
import { goodFix, nameFromSlug } from "./saved-words";
import { eventOf, type ScanResult } from "./scan-result";
import { savedSession, supabase } from "./supabase";
import { preciseFix, sharedPins } from "./where";

/** Hand-off between the scanner and the reveal screen (results are too rich for route params). */
export type Reveal = { slug: string; result: ScanResult; at: number; /** Visits here so far, this one included. Known when going back to a club. */ visits: number | null };
let current: Reveal | null = null;
let pending: { slug: string; code: string } | null = null;

export const takeReveal = () => current;

/** Hands the reveal a scan that was sent later than it was made. */
export const showReveal = (slug: string, result: ScanResult) => {
  current = { slug, result, at: Date.now(), visits: null };
};

/** A stand scanned while signed out: kept so sign-in can finish it. */
export const pendingScan = () => pending;
export const clearPendingScan = () => {
  pending = null;
};

/** Did it win something, or get them in to an event? When not, the scanner explains it in place, so it keeps the result when `stay` is set. */
export const isWin = (r: ScanResult) => r.result === "collected" || r.result === "visited" || !!eventOf(r);

const soon = <T,>(p: Promise<T>, ms: number) => Promise.race([p.catch(() => null), new Promise<null>((ok) => setTimeout(() => ok(null), ms))]);

export async function collect(slug: string, code: string, stay = false): Promise<ScanResult | null> {
  // With no signal the sign-in can't refresh, but the player still has one, so the scan can be kept for later.
  const me = await savedSession();
  if (!me && !(await supabase.auth.getSession()).data.session) {
    pending = { slug, code };
    router.replace({ pathname: "/sign-in", params: { reason: "scan" } });
    return null;
  }
  const where = await preciseFix();
  const at = Date.now();
  let result = await recordScan(slug, code, where);
  if (result.result === "error" && result.offline && me) {
    const club = sharedPins().find((p) => p.slug === slug)?.name ?? nameFromSlug(slug);
    const keep = goodFix(where, at);
    if (keep) await keepScan({ uid: me.user.id, slug, code, club, lat: where.lat, lng: where.lng, accuracy: where.accuracy, at });
    result = { result: keep ? "saved" : "not_saved", club };
  }
  if (stay && !isWin(result)) return result;
  // Going back to a club shows how many visits that makes, so ask before the page opens.
  const visits = result.result === "visited" ? ((await soon(getCollection(), 1500))?.find((c) => c.slug === slug)?.visits ?? null) : null;
  current = { slug, result, at: Date.now(), visits };
  router.replace("/reveal");
  return null;
}
