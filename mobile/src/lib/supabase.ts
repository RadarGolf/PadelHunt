import "react-native-url-polyfill/auto";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { createClient, type Session } from "@supabase/supabase-js";
import { AppState, Platform } from "react-native";
import type { Database } from "./database.types";
import { env } from "./env";

const PROJECT_URL = env.supabaseUrl || "https://not-configured.supabase.co";
/** Where the sign-in is kept on the phone. This is the client's own default name, so existing sign-ins carry on. */
const SIGN_IN_KEY = `sb-${new URL(PROJECT_URL).hostname.split(".")[0]}-auth-token`;

export const supabase = createClient<Database>(
  PROJECT_URL,
  env.supabaseKey || "not-configured",
  {
    auth: {
      storage: AsyncStorage,
      storageKey: SIGN_IN_KEY,
      autoRefreshToken: true,
      persistSession: true,
      detectSessionInUrl: false,
    },
  },
);

/**
 * The sign-in saved on this phone, even when it's due a refresh and there's no signal to do it with.
 * It's removed when a player signs out or the server says it's no longer good, so if it's here, they're signed in.
 */
export async function savedSession(): Promise<Session | null> {
  try {
    const raw = await AsyncStorage.getItem(SIGN_IN_KEY);
    const session = raw ? (JSON.parse(raw) as Session) : null;
    return session?.user?.id && session.refresh_token ? session : null;
  } catch {
    return null;
  }
}

// Only refresh tokens while the app is in the foreground.
if (Platform.OS !== "web") {
  AppState.addEventListener("change", (state) => {
    if (state === "active") supabase.auth.startAutoRefresh();
    else supabase.auth.stopAutoRefresh();
  });
}
