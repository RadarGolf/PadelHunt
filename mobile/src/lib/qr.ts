/** Hosts whose /s/<slug>/<code> links are PadelHunt club stands. Anything else is ignored. */
export const STAND_HOSTS = ["padelhunt.co.uk", "www.padelhunt.co.uk", "padel-hunt.vercel.app"];

export type StandCode = { slug: string; code: string };

/**
 * Reads a scanned QR code. Only our own stand links count, so a QR code can't send players to
 * another site. Also accepts the app's own padelhunt://s/<slug>/<code> links.
 */
export function parseStandQr(text: string, extraHosts: string[] = []): StandCode | null {
  const raw = text.trim();
  let path: string;
  const app = /^padelhunt:\/\/(?:\/)?(.*)$/i.exec(raw);
  if (app) {
    path = "/" + app[1];
  } else {
    let url: URL;
    try {
      url = new URL(raw);
    } catch {
      return null;
    }
    const hosts = new Set([...STAND_HOSTS, ...extraHosts]);
    if (!/^https?:$/.test(url.protocol) || !hosts.has(url.host)) return null;
    path = url.pathname;
  }
  const m = /^\/s\/([a-z0-9-]{1,120})\/([A-Za-z0-9_-]{12,64})\/?$/.exec(path.split(/[?#]/)[0]);
  return m ? { slug: m[1], code: m[2] } : null;
}
