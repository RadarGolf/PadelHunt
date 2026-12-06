/**
 * Public settings baked into the app at build time (EXPO_PUBLIC_* only).
 * The Supabase publishable key is meant to be public: row level security protects the data.
 */
const strip = (s: string | undefined) => (s ?? "").trim().replace(/\/+$/, "");

export const env = {
  supabaseUrl: strip(process.env.EXPO_PUBLIC_SUPABASE_URL),
  supabaseKey: (process.env.EXPO_PUBLIC_SUPABASE_KEY ?? "").trim(),
  siteUrl: strip(process.env.EXPO_PUBLIC_SITE_URL) || "https://padel-hunt.vercel.app",
};

export const configured = Boolean(env.supabaseUrl && env.supabaseKey);
