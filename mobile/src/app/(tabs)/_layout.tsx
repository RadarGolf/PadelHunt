import { Tabs } from "expo-router/tabs";
import { TabBar } from "@/ui/TabBar";
import { colors } from "@/theme";

export default function TabsLayout() {
  return (
    // Tabs stay in place while hidden: taken off the screen, the map reloads and flashes white each time it comes back.
    <Tabs detachInactiveScreens={false} tabBar={(props) => <TabBar {...props} />} screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: colors.black } }}>
      <Tabs.Screen name="map" options={{ title: "Map" }} />
      <Tabs.Screen name="quests" options={{ title: "Quests" }} />
      <Tabs.Screen name="shop" options={{ title: "Shop" }} />
      <Tabs.Screen name="me" options={{ title: "Me" }} />
    </Tabs>
  );
}
