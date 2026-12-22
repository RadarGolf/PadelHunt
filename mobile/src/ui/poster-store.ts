import { router } from "expo-router";
import { useSyncExternalStore } from "react";
import type { Quest } from "@/lib/data";

/** Where a quest card and its coin sit on screen, so the poster can grow out of them. */
export type From = { x: number; y: number; w: number; h: number; coin: { x: number; y: number; size: number } };

let current: { quest: Quest; from: From | null } | null = null;
let out: string | null = null;
const subs = new Set<() => void>();

/** The quest the poster page should show, when it was opened from a card. */
export const heldPoster = (slug: string) => (current?.quest.slug === slug ? current : null);

export function openPoster(quest: Quest, from: From | null) {
  if (out) return;
  current = { quest, from };
  router.push({ pathname: "/quest/[slug]", params: { slug: quest.slug } });
}

/** The poster is (or is no longer) standing in for this card, so the card hides itself. */
export function setPosterOut(slug: string | null) {
  out = slug;
  subs.forEach((f) => f());
}

export const usePosterOut = (slug: string) =>
  useSyncExternalStore(
    (f) => {
      subs.add(f);
      return () => {
        subs.delete(f);
      };
    },
    () => out === slug,
    () => false,
  );
