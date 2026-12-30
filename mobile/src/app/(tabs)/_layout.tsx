import { router, useFocusEffect } from "expo-router";
import { Tabs } from "expo-router/tabs";
import { useEffect } from "react";
import { useUserId } from "@/lib/auth";
import { getUnseenCrownWin } from "@/lib/data";
import { tabsShowing } from "@/lib/nav";
import { TabBar } from "@/ui/TabBar";
import { colors } from "@/theme";

export default function TabsLayout() {
  // openTab() works differently on a tab and on a page above the tabs, so it needs to know which this is.
  useFocusEffect(tabsShowing);

  // A Club Crown won last month: the win screen opens once (it marks itself seen).
  const uid = useUserId();
  useEffect(() => {
    if (!uid) return;
    let live = true;
    getUnseenCrownWin().then((id) => {
      if (live && id) router.push({ pathname: "/crown-win/[id]", params: { id: String(id) } });
    });
    return () => {
      live = false;
    };
  }, [uid]);

  return (
    // Tabs stay in place while hidden: taken off the screen, the map reloads and flashes white each time it comes back.
    // Back goes to the tab you came from, because the calendar and the crew pages are opened from other tabs.
    <Tabs
      detachInactiveScreens={false}
      backBehavior="history"
      tabBar={(props) => <TabBar {...props} />}
      screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: colors.black } }}
    >
      <Tabs.Screen name="home" options={{ title: "Home" }} />
      <Tabs.Screen name="quests" options={{ title: "Quests" }} />
      <Tabs.Screen name="compete" options={{ title: "Compete" }} />
      <Tabs.Screen name="me" options={{ title: "Me" }} />
      <Tabs.Screen name="shop" options={{ title: "Shop" }} />
      <Tabs.Screen name="map" options={{ title: "Map" }} />
      <Tabs.Screen name="calendar" options={{ title: "Calendar" }} />
      <Tabs.Screen name="crew" options={{ title: "Crew" }} />
      <Tabs.Screen name="crew-clubs" options={{ title: "Crew Clubs" }} />
      <Tabs.Screen name="courts" options={{ title: "Last-minute courts" }} />
      <Tabs.Screen name="whats-on" options={{ title: "What’s on" }} />
    </Tabs>
  );
}
