import AsyncStorage from "@react-native-async-storage/async-storage";
import { useSyncExternalStore } from "react";
import { sendSavedScan } from "./data";
import { sameSaved, savedProblem, type SavedScan } from "./saved-words";
import { savedSession } from "./supabase";

/**
 * Scans made with no signal. The phone keeps the stand's code, the place and the time, and sends them once it can.
 * The server checks them like any other scan, and only counts them for a few hours.
 */
export type Outcome = { slug: string; club: string; /** The result to show, or null when it had already counted. */ result: Awaited<ReturnType<typeof sendSavedScan>> | null; /** Why it didn't count. */ why: string | null };
type State = { waiting: SavedScan[]; outcome: Outcome | null };

const KEY = "ph.scans.v1";
let state: State = { waiting: [], outcome: null };
let loaded: Promise<void> | null = null;
let sending = false;
const subs = new Set<() => void>();
const set = (next: Partial<State>) => {
  state = { ...state, ...next };
  subs.forEach((f) => f());
};

const load = () =>
  (loaded ??= AsyncStorage.getItem(KEY)
    .then((raw) => set({ waiting: raw ? (JSON.parse(raw) as SavedScan[]) : [] }))
    .catch(() => {}));
const store = async (waiting: SavedScan[]) => {
  set({ waiting });
  await AsyncStorage.setItem(KEY, JSON.stringify(waiting));
};

/** Keeps a scan on the phone. The same stand twice in a day is kept once, with the first time. */
export async function keepScan(scan: SavedScan) {
  await load();
  if (!state.waiting.some((x) => sameSaved(x, scan))) await store([...state.waiting, scan]);
}

/** Sends whatever is waiting for the signed-in player. Stops quietly if there's still no signal. */
export async function sendSaved() {
  await load();
  if (sending || !state.waiting.length) return;
  sending = true;
  try {
    const uid = (await savedSession())?.user.id;
    for (const scan of state.waiting.filter((x) => x.uid === uid)) {
      const r = await sendSavedScan(scan);
      if (r.result === "error" || r.result === "rate_limited") break; // Still here, so it's tried again.
      await store(state.waiting.filter((x) => x !== scan));
      const won = r.result === "collected" || r.result === "visited";
      set({ outcome: { slug: scan.slug, club: scan.club, result: won ? r : null, why: savedProblem(r.result) } });
    }
  } catch {
    /* tried again later */
  } finally {
    sending = false;
  }
}

export const clearOutcome = () => set({ outcome: null });

const subscribe = (f: () => void) => {
  subs.add(f);
  load();
  return () => {
    subs.delete(f);
  };
};
export const useSavedScans = () =>
  useSyncExternalStore(
    subscribe,
    () => state,
    () => state,
  );
