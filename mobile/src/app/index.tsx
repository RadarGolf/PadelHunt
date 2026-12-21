import { Redirect } from "expo-router";
import { View } from "react-native";
import { useAuth } from "@/lib/auth";
import { usePrefs } from "@/lib/prefs";
import { colors } from "@/theme";

/** First open (or signed out) goes to the welcome: there's no way in without an account. Then the map. */
export default function Gate() {
  const { ready, session } = useAuth();
  const [prefs] = usePrefs();
  if (!ready || !prefs) return <View style={{ flex: 1, backgroundColor: colors.black }} />;
  if (!prefs.introDone || !session) return <Redirect href="/welcome" />;
  return <Redirect href="/map" />;
}
