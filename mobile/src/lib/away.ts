import { useEffect, useRef } from "react";
import { AppState, Linking } from "react-native";

/**
 * Sends someone to a booking site, and says when they come back. We can't see what they did there,
 * so the page asks. Returns the function that opens the link.
 */
export function useAway(onBack: () => void): (url: string) => void {
  const gone = useRef(false);
  const back = useRef(onBack);
  useEffect(() => {
    back.current = onBack;
  });
  useEffect(() => {
    const sub = AppState.addEventListener("change", (s) => {
      if (s !== "active" || !gone.current) return;
      gone.current = false;
      back.current();
    });
    return () => sub.remove();
  }, []);
  return (url) => {
    gone.current = true;
    Linking.openURL(url).catch(() => {
      gone.current = false;
    });
  };
}
