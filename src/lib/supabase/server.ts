import "server-only";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { io } from "next/cache";
import type { Database } from "@/lib/database.types";
import { publicEnv } from "@/lib/env";

/** Supabase client acting as the signed-in visitor (row level security applies). */
export async function createClient() {
  const cookieStore = await cookies();
  // The auth client reads the clock while loading the session; keep that out of the static shell.
  await io();
  return createServerClient<Database>(
    publicEnv.NEXT_PUBLIC_SUPABASE_URL,
    publicEnv.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    {
      cookies: {
        getAll: () => cookieStore.getAll(),
        setAll: (toSet) => {
          try {
            toSet.forEach(({ name, value, options }) => cookieStore.set(name, value, options));
          } catch {
            // Called from a Server Component: the proxy refreshes the session instead.
          }
        },
      },
    },
  );
}
