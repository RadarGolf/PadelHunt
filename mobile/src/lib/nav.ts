import { router, type Href } from "expo-router";

/** Everything that lives beside the bottom bar. The ones after Me have no button of their own: other pages lead to them. */
const TABS = ["/home", "/map", "/quests", "/compete", "/me", "/shop", "/calendar", "/crew", "/crew-clubs", "/courts", "/whats-on"] as const;
type Tab = (typeof TABS)[number];

/**
 * Goes to a tab from a page that sits on top of the tabs, by closing the pages above them.
 * `replace`, `push` and `navigate` open a second set of tabs with a new map in it: on Android that map
 * flashes white while Google loads it, and the player's place on the first map is lost.
 */
export const openTab = (tab: Tab, params?: Record<string, string>) => router.dismissTo((params ? { pathname: tab, params } : tab) as Href);

/** Opens an address that came from a notification: a tab if it is one, otherwise a page on top. */
export function openLink(from: string) {
  const url = moved(from);
  const tab = TABS.find((t) => t === url);
  if (tab) openTab(tab);
  else router.push(url as Href);
}

/** Pages from before Crew Matches (29 Dec). A notification sent back then still opens something. */
const moved = (url: string) => (/^\/fixtures?(\/|-|$)/.test(url) ? "/crew-table?show=rivals" : url.startsWith("/crew-score") || url === "/season-end" ? "/crew-table" : url);
