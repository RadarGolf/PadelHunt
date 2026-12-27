import AsyncStorage from "@react-native-async-storage/async-storage";
import { useCallback, useEffect, useState } from "react";

/**
 * Small on-device flags. introDone: the welcome is finished. tourDone: the first map visit (location ask,
 * then the Scan hint) is finished. locAsked: the map's location sheet has been answered.
 * count: taps are added to the daily totals (no names). followAsked: they've been asked whether we may follow a suggestion to a visit.
 * crashes: they said yes to sending crash reports.
 */
export type Prefs = { introDone: boolean; tourDone: boolean; locAsked: boolean; sound: boolean; guest: boolean; pushOff: boolean; count: boolean; followAsked: boolean; crashes: boolean };
const KEY = "ph.prefs.v1";
const defaults: Prefs = { introDone: false, tourDone: false, locAsked: false, sound: true, guest: false, pushOff: false, count: true, followAsked: false, crashes: false };

let cache: Prefs | null = null;
const listeners = new Set<(p: Prefs) => void>();

export async function loadPrefs(): Promise<Prefs> {
  if (cache) return cache;
  try {
    const raw = await AsyncStorage.getItem(KEY);
    cache = { ...defaults, ...(raw ? JSON.parse(raw) : {}) };
  } catch {
    cache = { ...defaults };
  }
  return cache!;
}

export async function setPrefs(patch: Partial<Prefs>) {
  const next = { ...(await loadPrefs()), ...patch };
  cache = next;
  listeners.forEach((l) => l(next));
  await AsyncStorage.setItem(KEY, JSON.stringify(next));
}

export function usePrefs(): [Prefs | null, (p: Partial<Prefs>) => Promise<void>] {
  const [prefs, set] = useState<Prefs | null>(cache);
  useEffect(() => {
    let live = true;
    loadPrefs().then((p) => live && set(p));
    listeners.add(set);
    return () => {
      live = false;
      listeners.delete(set);
    };
  }, []);
  return [prefs, useCallback((p: Partial<Prefs>) => setPrefs(p), [])];
}
