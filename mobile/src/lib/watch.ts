/**
 * Crash reports and where people get stuck, through PostHog's EU servers. It stays off unless this build has a
 * PostHog key and the player has said yes. It never gets a name, username, email, place or club: only which kind
 * of screen was open, and what broke.
 */
import type { PostHog } from "posthog-react-native";
import { env } from "./env";
import { loadPrefs, setPrefs } from "./prefs";

let client: PostHog | null = null;

/** Whether this build can send anything at all. */
export const canWatch = !!env.posthogKey;

export async function startWatching() {
  if (!canWatch || client || !(await loadPrefs()).crashes) return;
  const { PostHog: Client } = await import("posthog-react-native");
  client = new Client(env.posthogKey, {
    host: "https://eu.i.posthog.com",
    personProfiles: "never",
    disableGeoip: true,
    preloadFeatureFlags: false,
    disableSurveys: true,
    setDefaultPersonProperties: false,
    enableSessionReplay: false,
    errorTracking: { autocapture: { uncaughtExceptions: true, unhandledRejections: true, console: false } },
  });
  await client.optIn();
}

/** Yes or no, from the question on Home or the switch in Settings. */
export async function setWatching(on: boolean) {
  await setPrefs({ crashes: on });
  if (on) return startWatching();
  const was = client;
  client = null;
  await was?.optOut();
  was?.reset();
}

/** Which kind of screen is open: "club/[slug]", never which club. */
export const sawScreen = (segments: string[]) => void client?.screen(segments.join("/") || "start").catch(() => {});
