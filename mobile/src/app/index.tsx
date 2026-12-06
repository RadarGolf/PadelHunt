import { Redirect } from "expo-router";
import { View } from "react-native";
import { useAuth } from "@/lib/auth";
import { usePrefs } from "@/lib/prefs";
import { colors } from "@/theme";

/** First open goes to the welcome flow; after that, straight to the map. */
export default function Gate() {
  const { ready } = useAuth();
  const [prefs] = usePrefs();
  if (!ready || !prefs) return <View style={{ flex: 1, backgroundColor: colors.black }} />;
  if (!prefs.introDone) return <Redirect href="/welcome" />;
  return <Redirect href="/map" />;
}
