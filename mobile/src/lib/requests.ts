import { useSyncExternalStore } from "react";
import { getFriends } from "./data";

/** Friend requests waiting for an answer. Me's dot and its friends row both read this. */
let waiting = 0;
let asked = 0;
const subs = new Set<() => void>();

export function setRequests(n: number) {
  // Anything already on its way is older than this, so it can't overwrite it.
  asked++;
  if (n === waiting) return;
  waiting = n;
  subs.forEach((f) => f());
}

/** Asks again. Quiet when there's no signal: the last count stays. */
export function checkRequests(signedIn: boolean) {
  if (!signedIn) return setRequests(0);
  const mine = ++asked;
  getFriends()
    .then((all) => {
      if (mine === asked) setRequests(all.filter((f) => f.state === "incoming").length);
    })
    .catch(() => {});
}

export const useRequests = () =>
  useSyncExternalStore(
    (f) => {
      subs.add(f);
      return () => {
        subs.delete(f);
      };
    },
    () => waiting,
    () => 0,
  );
