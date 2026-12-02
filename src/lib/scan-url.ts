import { publicEnv } from "@/lib/env";

/** The address printed on a partner club's QR stand. */
export function scanUrl(slug: string, code: string): string {
  return new URL(`/s/${encodeURIComponent(slug)}/${encodeURIComponent(code)}`, publicEnv.NEXT_PUBLIC_SITE_URL).toString();
}
