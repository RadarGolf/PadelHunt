import Constants from "expo-constants";
import * as Device from "expo-device";
import { router } from "expo-router";
import { Platform } from "react-native";
import { loadPrefs, setPrefs } from "./prefs";
import { supabase } from "./supabase";

/**
 * Push notifications through Expo's free push service. The database sends the pushes
 * (club joined, prize held, prize reminders); the app only hands over its token.
 * Expo Go on Android can't receive pushes, and simulators have no token, so both skip quietly.
 */
type NotificationsModule = typeof import("expo-notifications");

const canPush = () =>
  Device.isDevice && Platform.OS !== "web" && !(Platform.OS === "android" && Constants.executionEnvironment === "storeClient");

let mod: NotificationsModule | null = null;
function notifications(): NotificationsModule | null {
  if (!canPush()) return null;
  // Loaded on demand so Expo Go on Android never touches the push module.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  mod ??= require("expo-notifications") as NotificationsModule;
  return mod;
}

let token: string | null = null;

/** Has the player already said yes or no? Undetermined means we may ask. */
export async function pushStatus(): Promise<"granted" | "denied" | "undetermined" | "unavailable"> {
  const N = notifications();
  if (!N) return "unavailable";
  const p = await N.getPermissionsAsync();
  if (p.granted) return (await loadPrefs()).pushOff ? "undetermined" : "granted";
  return p.canAskAgain ? "undetermined" : "denied";
}

/**
 * Saves this phone's token for the signed-in player. Returns whether pushes are on.
 * ask false: only if they already allowed it. "first-time": may show the system prompt, unless
 * they turned pushes off in Settings. true: they just turned pushes on in Settings.
 */
export async function enablePush(ask: boolean | "first-time"): Promise<boolean> {
  const N = notifications();
  if (!N) return false;
  try {
    const prefs = await loadPrefs();
    // Turned off in Settings: only Settings turns it back on.
    if (prefs.pushOff && ask !== true) return false;
    let p = await N.getPermissionsAsync();
    if (!p.granted && ask && p.canAskAgain) p = await N.requestPermissionsAsync();
    if (!p.granted) return false;
    if (Platform.OS === "android") {
      await N.setNotificationChannelAsync("default", { name: "PadelHunt", importance: N.AndroidImportance.DEFAULT });
    }
    const projectId = Constants.expoConfig?.extra?.eas?.projectId as string | undefined;
    const t = (await N.getExpoPushTokenAsync(projectId ? { projectId } : undefined)).data;
    const { error } = await supabase.rpc("register_push_token", { push_token: t, device_platform: Platform.OS as "ios" | "android" });
    if (error) return false;
    token = t;
    if (prefs.pushOff) await setPrefs({ pushOff: false });
    return true;
  } catch {
    return false;
  }
}

/** Forgets this phone. `turnOff` also keeps pushes off until the player turns them on in Settings. */
export async function disablePush(turnOff = false): Promise<void> {
  if (turnOff) await setPrefs({ pushOff: true });
  if (!token) return;
  await supabase.rpc("unregister_push_token", { push_token: token });
  token = null;
}

/** Opens the screen a push points at when the player taps it. Returns a cleanup function. */
export function listenForTaps(): () => void {
  const N = notifications();
  if (!N) return () => {};
  N.setNotificationHandler({
    handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: false }),
  });
  const open = (url: unknown) => {
    if (typeof url === "string" && url.startsWith("/")) router.push(url as never);
  };
  N.getLastNotificationResponseAsync()
    .then((r) => open(r?.notification.request.content.data?.url))
    .catch(() => {});
  const sub = N.addNotificationResponseReceivedListener((r) => open(r.notification.request.content.data?.url));
  return () => sub.remove();
}
