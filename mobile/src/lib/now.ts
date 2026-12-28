import { useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { AppState } from "react-native";

/** The time in milliseconds, kept right to the minute while the page is showing, and again when the app comes back. */
export function useNow(): number {
  const [now, setNow] = useState(Date.now);
  useFocusEffect(
    useCallback(() => {
      const tick = () => setNow(Date.now());
      tick();
      const every = setInterval(tick, 60_000);
      const sub = AppState.addEventListener("change", (s) => {
        if (s === "active") tick();
      });
      return () => {
        clearInterval(every);
        sub.remove();
      };
    }, []),
  );
  return now;
}
