import { router, type Href } from "expo-router";

const TABS = ["/map", "/quests", "/shop", "/me"] as const;
type Tab = (typeof TABS)[number];

/**
 * Goes to a tab from a page that sits on top of the tabs, by closing the pages above them.
 * `replace`, `push` and `navigate` open a second set of tabs with a new map in it: on Android that map
 * flashes white while Google loads it, and the player's place on the first map is lost.
 */
export const openTab = (tab: Tab) => router.dismissTo(tab);

/** Opens an address that came from a notification: a tab if it is one, otherwise a page on top. */
export function openLink(url: string) {
  const tab = TABS.find((t) => t === url);
  if (tab) openTab(tab);
  else router.push(url as Href);
}
