import { router, type Href } from "expo-router";

/** Everything that lives beside the bottom bar. The ones after Me have no button of their own: other pages lead to them. */
const TABS = ["/home", "/map", "/quests", "/compete", "/me", "/shop", "/calendar", "/crew", "/crew-clubs", "/courts", "/whats-on"] as const;
type Tab = (typeof TABS)[number];

/** How many sets of tabs are showing with nothing on top: 1 on a tab, 0 on a page above them. */
let showing = 0;

/** The tabs layout calls this when it comes to the front, and the function it returns when a page covers it. */
export function tabsShowing() {
  showing += 1;
  return () => {
    showing -= 1;
  };
}

/**
 * Goes to a tab from anywhere. From a page on top of the tabs it closes the pages above them.
 * `replace`, `push` and `navigate` would open a second set of tabs from there, with a new map in it: on Android that map
 * flashes white while Google loads it, and the player's place on the first map is lost.
 * From another tab there is nothing to close, and the tabs ignore `dismissTo`, so it has to be `navigate`.
 */
export function openTab(tab: Tab, params?: Record<string, string>) {
  const href = (params ? { pathname: tab, params } : tab) as Href;
  if (showing > 0) router.navigate(href);
  else router.dismissTo(href);
}

/** Opens an address that came from a notification: a tab if it is one, otherwise a page on top. */
export function openLink(from: string) {
  const url = moved(from);
  const tab = TABS.find((t) => t === url);
  if (tab) openTab(tab);
  else router.push(url as Href);
}

/** Pages from before Crew Matches (29 Dec). A notification sent back then still opens something. */
const moved = (url: string) => (/^\/fixtures?(\/|-|$)/.test(url) ? "/crew-table?show=rivals" : url.startsWith("/crew-score") || url === "/season-end" ? "/crew-table" : url);
