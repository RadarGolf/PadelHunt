import { router } from "expo-router";
import { getCollection, recordScan } from "./data";
import type { ScanResult } from "./scan-result";
import { savedSession, supabase } from "./supabase";
import { preciseFix } from "./where";

/** Hand-off between the scanner and the reveal screen (results are too rich for route params). */
export type Reveal = { slug: string; result: ScanResult; at: number; /** Visits here so far, this one included. Known when going back to a club. */ visits: number | null };
let current: Reveal | null = null;
let pending: { slug: string; code: string } | null = null;

export const takeReveal = () => current;

/** A stand scanned while signed out: kept so sign-in can finish it. */
export const pendingScan = () => pending;
export const clearPendingScan = () => {
  pending = null;
};

/** A scan that won nothing. The scanner explains it in place, so it keeps the result when `stay` is set. */
export const isWin = (r: ScanResult) => r.result === "collected" || r.result === "visited";

const soon = <T,>(p: Promise<T>, ms: number) => Promise.race([p.catch(() => null), new Promise<null>((ok) => setTimeout(() => ok(null), ms))]);

export async function collect(slug: string, code: string, stay = false): Promise<ScanResult | null> {
  const { data } = await supabase.auth.getSession();
  // With no signal the sign-in can't refresh, but the player still has one: let the scan say what's wrong.
  if (!data.session && !(await savedSession())) {
    pending = { slug, code };
    router.replace({ pathname: "/sign-in", params: { reason: "scan" } });
    return null;
  }
  const where = await preciseFix();
  const result = await recordScan(slug, code, where);
  if (stay && !isWin(result)) return result;
  // Going back to a club shows how many visits that makes, so ask before the page opens.
  const visits = result.result === "visited" ? ((await soon(getCollection(), 1500))?.find((c) => c.slug === slug)?.visits ?? null) : null;
  current = { slug, result, at: Date.now(), visits };
  router.replace("/reveal");
  return null;
}
