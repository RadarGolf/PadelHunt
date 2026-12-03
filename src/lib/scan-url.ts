import { publicEnv } from "@/lib/env";

/** The address printed on a partner club's QR stand. */
export function scanUrl(slug: string, code: string): string {
  return new URL(
    `/s/${encodeURIComponent(slug)}/${encodeURIComponent(code)}`,
    publicEnv.NEXT_PUBLIC_SITE_URL,
  ).toString();
}

const KNOWN_HOSTS = ["padelhunt.co.uk", "www.padelhunt.co.uk", "padel-hunt.vercel.app"];

/**
 * The in-app path for a scanned QR code, or null if it isn't a PadelHunt club stand.
 * Only our own addresses are followed, so a QR code can't send players to another site.
 */
export function clubPathFromQr(text: string, currentOrigin: string): string | null {
  let url: URL;
  try {
    url = new URL(text.trim());
  } catch {
    return null;
  }
  const hosts = new Set([
    ...KNOWN_HOSTS,
    new URL(currentOrigin).host,
    new URL(publicEnv.NEXT_PUBLIC_SITE_URL).host,
  ]);
  if (!/^https?:$/.test(url.protocol) || !hosts.has(url.host)) return null;
  const m = url.pathname.match(/^\/s\/([A-Za-z0-9-]+)\/([A-Za-z0-9-]+)\/?$/);
  return m ? `/s/${m[1]}/${m[2]}` : null;
}
