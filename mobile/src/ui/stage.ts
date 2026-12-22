import { useEffect } from "react";
import { useWindowDimensions } from "react-native";
import { useReducedMotion, useSharedValue, withTiming } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { EASE } from "./motion";

/**
 * The welcome is laid out on a 402 x 874 phone and scaled to the real one. x is measured from the middle,
 * y from under the status bar, and `u` shrinks the pictures so the words and button always have room.
 */
export function useStage() {
  const insets = useSafeAreaInsets();
  const { width: W, height: H } = useWindowDimensions();
  const base = Math.max(insets.bottom, 12) + 8;
  const room = H - insets.top - base - 56 - 176;
  const u = Math.max(0.6, Math.min(1.12, W / 402, room / 540));
  return { W, H, top: insets.top, base, u, x: (x: number) => W / 2 + (x - 201) * u, y: (y: number) => insets.top + (y - 50) * u };
}

/** A number that glides to wherever it's told to be. */
export function useGlide(to: number, duration = 800) {
  const reduce = useReducedMotion();
  const v = useSharedValue(to);
  useEffect(() => {
    v.set(withTiming(to, { duration: reduce ? 0 : duration, easing: EASE }));
  }, [to, duration, reduce, v]);
  return v;
}

/** Where the map of lights sits in the welcome, in stage units: left, top and width. */
export const MAP_AT = { x: 46, y: 98, w: 310 };
/** Sheffield, where the practice coin lands. */
export const PRACTICE_AT: [number, number] = [53.383, -1.466];
