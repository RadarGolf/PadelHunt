import { useSyncExternalStore } from "react";

/**
 * The Rookie hunt: a self-paced tour of the tabs after first open. Nothing advances on a timer;
 * the player taps each highlighted tab when they're ready (Sam, 5 Dec).
 */
export const TOUR_STOPS = [
  { tab: "quests", tip: "Hunts live in Quests. Tap the button below to see." },
  { tab: "friends", tip: "Friends live here. Tap the button below to see who's hunting." },
  { tab: "me", tip: "Your coins and level live in Me. Tap the button below to see." },
  { tab: "scan", tip: "Last one. Scan is how you bag a club. Tap the big button." },
] as const;

export type TourTab = (typeof TOUR_STOPS)[number]["tab"];

let state: { active: boolean; step: number } = { active: false, step: 0 };
const subs = new Set<() => void>();
const emit = () => subs.forEach((f) => f());

export const tour = {
  start() {
    state = { active: true, step: 0 };
    emit();
  },
  /** Called whenever a tab is opened. Moves on only if it was the highlighted stop. */
  visited(tab: string): "next" | "done" | null {
    if (!state.active) return null;
    const stop = TOUR_STOPS[state.step];
    if (!stop || stop.tab !== tab) return null;
    if (state.step === TOUR_STOPS.length - 1) {
      state = { active: false, step: 0 };
      emit();
      return "done";
    }
    state = { active: true, step: state.step + 1 };
    emit();
    return "next";
  },
  stop() {
    state = { active: false, step: 0 };
    emit();
  },
};

export function useTour() {
  return useSyncExternalStore(
    (f) => {
      subs.add(f);
      return () => subs.delete(f);
    },
    () => state,
    () => state,
  );
}
