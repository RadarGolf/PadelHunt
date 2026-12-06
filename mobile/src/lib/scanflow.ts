import { router } from "expo-router";
import { recordScan } from "./data";
import type { ScanResult } from "./scan-result";
import { supabase } from "./supabase";
import { preciseFix } from "./where";

/** Hand-off between the scanner and the reveal screen (results are too rich for route params). */
export type Reveal = { slug: string; result: ScanResult; at: number };
let current: Reveal | null = null;
let pending: { slug: string; code: string } | null = null;

export const takeReveal = () => current;

/** A stand scanned while signed out: kept so sign-in can finish it. */
export const pendingScan = () => pending;
export const clearPendingScan = () => {
  pending = null;
};

export async function collect(slug: string, code: string) {
  const { data } = await supabase.auth.getSession();
  if (!data.session) {
    pending = { slug, code };
    router.replace({ pathname: "/sign-in", params: { reason: "scan" } });
    return;
  }
  const where = await preciseFix();
  const result = await recordScan(slug, code, where);
  current = { slug, result, at: Date.now() };
  router.replace("/reveal");
}
