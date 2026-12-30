import { router } from "expo-router";
import { useSyncExternalStore } from "react";
import type { ShopItem, ShopState, Wardrobe } from "@/lib/character";

/** Where an item's picture sits on screen, so its page can grow out of it. */
export type ItemFrom = { x: number; y: number; w: number; h: number };
export type HeldItem = { item: ShopItem; w: Wardrobe; shop: ShopState; coins: number; from: ItemFrom | null };

let current: HeldItem | null = null;
let out: number | null = null;
const subs = new Set<() => void>();

/** What the Shop already knows about this item, so its page has nothing to wait for. */
export const heldItem = (id: number) => (current?.item.id === id ? current : null);

/**
 * Opens an item. Everyone can buy (Sam, 30 Dec). If Admin makes the Shop Pro only, free players still
 * see it all, and a tap on anything locked goes straight to Hunter Pro.
 */
export function openItem(held: HeldItem) {
  if (!held.shop.can_shop && !held.w.owned.has(held.item.id)) return router.push("/pro");
  if (out != null) return;
  current = held;
  router.push({ pathname: "/item/[id]", params: { id: String(held.item.id) } });
}

/** The page is (or is no longer) standing in for this tile, so the tile's picture hides itself. */
export function setItemOut(id: number | null) {
  out = id;
  subs.forEach((f) => f());
}

export const useItemOut = (id: number) =>
  useSyncExternalStore(
    (f) => {
      subs.add(f);
      return () => {
        subs.delete(f);
      };
    },
    () => out === id,
    () => false,
  );
