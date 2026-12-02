"use server";

import { z } from "zod";
import type { ScanResult } from "@/lib/scan-result";
import { createClient } from "@/lib/supabase/server";

const input = z.object({
  slug: z.string().regex(/^[a-z0-9-]{1,120}$/),
  code: z.string().regex(/^[A-Za-z0-9_-]{12,64}$/),
  lat: z.number().min(-90).max(90).nullable(),
  lng: z.number().min(-180).max(180).nullable(),
  accuracy: z.number().min(0).max(100_000).nullable(),
});

export async function recordScan(raw: z.input<typeof input>): Promise<ScanResult> {
  const parsed = input.safeParse(raw);
  if (!parsed.success) return { result: "invalid_code" };
  const { slug, code, lat, lng, accuracy } = parsed.data;
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("record_scan", {
    club_slug: slug,
    scan_code: code,
    lat: lat ?? undefined,
    lng: lng ?? undefined,
    accuracy_m: accuracy ?? undefined,
  });
  if (error) {
    return { result: "error", message: error.code === "28000" ? "Sign in to collect clubs." : "Couldn't record the scan. Try again." };
  }
  return data as unknown as ScanResult;
}
