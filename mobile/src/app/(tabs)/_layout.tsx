import { Tabs } from "expo-router/tabs";
import { useEffect, useRef } from "react";
import { usePrefs } from "@/lib/prefs";
import { tour } from "@/lib/tour";
import { TabBar } from "@/ui/TabBar";
import { colors } from "@/theme";

export default function TabsLayout() {
  const [prefs] = usePrefs();
  const started = useRef(false);
  // The Rookie hunt runs once, the first time someone reaches the tabs after first open.
  useEffect(() => {
    if (prefs?.introDone && !prefs.tourDone && !started.current) {
      started.current = true;
      tour.start();
    }
  }, [prefs]);

  return (
    <Tabs tabBar={(props) => <TabBar {...props} />} screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: colors.black } }}>
      <Tabs.Screen name="map" options={{ title: "Map" }} />
      <Tabs.Screen name="quests" options={{ title: "Quests" }} />
      <Tabs.Screen name="friends" options={{ title: "Friends" }} />
      <Tabs.Screen name="me" options={{ title: "Me" }} />
    </Tabs>
  );
}
