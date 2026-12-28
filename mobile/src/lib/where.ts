import * as Location from "expo-location";
import { useEffect, useSyncExternalStore } from "react";
import type { Pin } from "./data";

/** Shared, best-effort location + the clubs list, so the tab bar can glow when you're at a partner club. */
type Fix = { lat: number; lng: number; accuracy: number | null; /** When we got it, in milliseconds. */ at: number };
let fix: Fix | null = null;
let pins: Pin[] = [];
const subs = new Set<() => void>();
let version = 0;
const emit = () => {
  version++;
  subs.forEach((f) => f());
};
const subscribe = (f: () => void) => {
  subs.add(f);
  return () => {
    subs.delete(f);
  };
};

export const metres = (a: { lat: number; lng: number }, b: { lat: number; lng: number }) => {
  const R = 6371000;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const s =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((a.lat * Math.PI) / 180) * Math.cos((b.lat * Math.PI) / 180) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(s));
};

export const miles = (m: number) => (m < 160 ? "You're here" : `${(m / 1609.34).toFixed(m < 16093 ? 1 : 0)} mi`);

export const sharedPins = () => pins;

export function sharePins(p: Pin[]) {
  pins = p;
  emit();
}

export async function locationAllowed() {
  try {
    return (await Location.getForegroundPermissionsAsync()).granted;
  } catch {
    return false;
  }
}

export async function askLocation() {
  try {
    const r = await Location.requestForegroundPermissionsAsync();
    if (r.granted) refreshFix();
    return r.granted;
  } catch {
    return false;
  }
}

/** A fresh, accurate fix for scanning. Null if not allowed or it fails. */
export async function preciseFix(): Promise<Fix | null> {
  if (!(await locationAllowed())) return null;
  try {
    const p = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
    fix = { lat: p.coords.latitude, lng: p.coords.longitude, accuracy: p.coords.accuracy ?? null, at: Date.now() };
    emit();
    return fix;
  } catch {
    return fix;
  }
}

export async function refreshFix() {
  if (!(await locationAllowed())) return;
  try {
    const last = await Location.getLastKnownPositionAsync();
    if (last) {
      fix = { lat: last.coords.latitude, lng: last.coords.longitude, accuracy: last.coords.accuracy ?? null, at: last.timestamp };
      emit();
    }
    const p = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
    fix = { lat: p.coords.latitude, lng: p.coords.longitude, accuracy: p.coords.accuracy ?? null, at: Date.now() };
    emit();
  } catch {
    /* best effort */
  }
}

const snapshot = () => fix;
export function useFix() {
  useEffect(() => {
    if (!fix) refreshFix();
  }, []);
  useSyncExternalStore(subscribe, () => version, () => version);
  return snapshot();
}

/** The partner club you're standing at (within 250 m), if any. */
export function useAtClub(): Pin | null {
  const f = useFix();
  if (!f) return null;
  let best: Pin | null = null;
  let bestD = 250;
  for (const p of pins) {
    if (!p.partner) continue;
    const d = metres(f, p);
    if (d < bestD) {
      best = p;
      bestD = d;
    }
  }
  return best;
}
