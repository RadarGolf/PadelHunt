import { useSyncExternalStore } from "react";

/**
 * True while the player types in the map's search box. Android makes the screen shorter for the keyboard,
 * which would lift the menu bar and the club cards into the middle of the screen, so they step aside.
 */
let typing = false;
const subs = new Set<() => void>();

export function setTyping(on: boolean) {
  if (typing === on) return;
  typing = on;
  subs.forEach((f) => f());
}

export const useTyping = () =>
  useSyncExternalStore(
    (f) => {
      subs.add(f);
      return () => {
        subs.delete(f);
      };
    },
    () => typing,
    () => false,
  );
