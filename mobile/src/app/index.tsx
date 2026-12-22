import { Redirect } from "expo-router";
import { View } from "react-native";
import { useAuth } from "@/lib/auth";
import { usePrefs } from "@/lib/prefs";
import { colors } from "@/theme";

/**
 * First open (or signed out) goes to the welcome: there's no way in without an account. Signed in but not
 * finished setting up goes back to where that starts. Then the map.
 */
export default function Gate() {
  const { ready, session } = useAuth();
  const [prefs] = usePrefs();
  if (!ready || !prefs) return <View style={{ flex: 1, backgroundColor: colors.black }} />;
  if (!session) return <Redirect href="/welcome" />;
  if (!prefs.introDone) return <Redirect href={{ pathname: "/home-town", params: { first: "1" } }} />;
  return <Redirect href="/map" />;
}
