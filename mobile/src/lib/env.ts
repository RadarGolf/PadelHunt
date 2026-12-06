/**
 * Public settings baked into the app at build time (EXPO_PUBLIC_* only).
 * The Supabase publishable key is meant to be public: row level security protects the data.
 */
const strip = (s: string | undefined) => (s ?? "").trim().replace(/\/+$/, "");

/** Reduce an address to its origin, so "x.supabase.co/rest/v1/" still works. */
export function originOf(raw: string | undefined): string {
  const s = (raw ?? "").trim();
  if (!s) return "";
  const withScheme = /^https?:\/\//i.test(s) ? s : `https://${s}`;
  const m = /^(https?:\/\/[^/?#]+)/i.exec(withScheme);
  return m ? m[1] : "";
}

export const env = {
  supabaseUrl: originOf(process.env.EXPO_PUBLIC_SUPABASE_URL),
  supabaseKey: (process.env.EXPO_PUBLIC_SUPABASE_KEY ?? "").trim(),
  siteUrl: strip(process.env.EXPO_PUBLIC_SITE_URL) || "https://padel-hunt.vercel.app",
};

export const configured = Boolean(env.supabaseUrl && env.supabaseKey);
