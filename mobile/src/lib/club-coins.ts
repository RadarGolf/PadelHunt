import AsyncStorage from "@react-native-async-storage/async-storage";
import { useSyncExternalStore } from "react";
import { AppState } from "react-native";
import { env } from "./env";
import { supabase } from "./supabase";

/**
 * Which clubs have coins made from their own logo, and where the pictures are. The list is small, so the
 * app keeps the whole of it: the last one it saw is on the phone, and a fresh one comes when the app opens.
 */
const KEY = "ph.club-coins.v1";
const EVERY = 10 * 60_000;

let folders: Record<string, string> = {};
let asked = 0;
let fresh = false;
const listeners = new Set<() => void>();
const set = (next: Record<string, string>) => {
  folders = next;
  listeners.forEach((l) => l());
};

async function refresh() {
  if (Date.now() - asked < EVERY) return;
  asked = Date.now();
  const { data, error } = await supabase.rpc("club_coin_pictures");
  if (error || !data) {
    asked = 0; // try again next time the app comes back
    return;
  }
  const next = Object.fromEntries(data.map((c) => [c.slug, c.folder]));
  fresh = true;
  set(next);
  await AsyncStorage.setItem(KEY, JSON.stringify(next));
}

/** Call once when the app starts. Clubs show their initials until this has something better. */
export function keepClubCoins() {
  AsyncStorage.getItem(KEY)
    .then((raw) => raw && !fresh && set(JSON.parse(raw)))
    .catch(() => {});
  const go = () => refresh().catch(() => (asked = 0));
  go();
  const sub = AppState.addEventListener("change", (s) => s === "active" && go());
  return () => sub.remove();
}

/** The folder of a club's own coins, or null when it has none. */
export function useClubCoins(slug: string | null | undefined): string | null {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => (slug ? (folders[slug] ?? null) : null),
    () => null,
  );
}

export const clubCoinUri = (folder: string, metal: "locked" | "bronze" | "silver" | "gold", px: 256 | 384 | 768) =>
  `${env.supabaseUrl}/storage/v1/object/public/club-coins/${folder}/${metal}-${px}.webp`;
