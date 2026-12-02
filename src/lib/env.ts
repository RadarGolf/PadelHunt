import { z } from "zod";

// Accept addresses however they were copied: "https://x.supabase.co/rest/v1/" works the same as "https://x.supabase.co".
const origin = z
  .string()
  .trim()
  .transform((s) => (/^https?:\/\//i.test(s) ? s : `https://${s}`))
  .pipe(z.url())
  .transform((s) => new URL(s).origin);

const publicSchema = z.object({
  NEXT_PUBLIC_SITE_URL: origin,
  NEXT_PUBLIC_SUPABASE_URL: origin,
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: z.string().trim().min(10),
  // Any MapLibre/Mapbox-compatible style. Default: OpenFreeMap dark (free, no key).
  NEXT_PUBLIC_MAP_STYLE_URL: z.url().default("https://tiles.openfreemap.org/styles/dark"),
  // Social sign-in buttons to show, e.g. "google,apple". Only list providers switched on in Supabase.
  NEXT_PUBLIC_AUTH_PROVIDERS: z
    .string()
    .default("")
    .transform((s) => s.split(",").map((p) => p.trim().toLowerCase()).filter((p) => p === "google" || p === "apple")),
});

// NEXT_PUBLIC_* values must be referenced literally so Next.js can inline them.
export const publicEnv = publicSchema.parse({
  NEXT_PUBLIC_SITE_URL: process.env.NEXT_PUBLIC_SITE_URL,
  NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  NEXT_PUBLIC_MAP_STYLE_URL: process.env.NEXT_PUBLIC_MAP_STYLE_URL || undefined,
  NEXT_PUBLIC_AUTH_PROVIDERS: process.env.NEXT_PUBLIC_AUTH_PROVIDERS || undefined,
});
