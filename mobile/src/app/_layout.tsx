import { BowlbyOne_400Regular } from "@expo-google-fonts/bowlby-one";
import { DMMono_400Regular, DMMono_500Medium } from "@expo-google-fonts/dm-mono";
import {
  FamiljenGrotesk_400Regular,
  FamiljenGrotesk_500Medium,
  FamiljenGrotesk_600SemiBold,
  FamiljenGrotesk_700Bold,
} from "@expo-google-fonts/familjen-grotesk";
import { useFonts } from "expo-font";
import { DarkTheme, Stack, ThemeProvider } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { useEffect } from "react";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { AuthProvider, useAuth } from "@/lib/auth";
import { enablePush, listenForTaps } from "@/lib/push";
import { colors } from "@/theme";

SplashScreen.preventAutoHideAsync().catch(() => {});

const theme = {
  ...DarkTheme,
  colors: { ...DarkTheme.colors, background: colors.black, card: colors.black, primary: colors.orange, text: colors.white },
};

/** Opens the right screen when a push is tapped, and refreshes this phone's push token once signed in. */
function PushSetup() {
  const uid = useAuth().session?.user.id;
  useEffect(() => listenForTaps(), []);
  useEffect(() => {
    if (uid) enablePush(false).catch(() => {});
  }, [uid]);
  return null;
}

export default function RootLayout() {
  const [loaded, error] = useFonts({
    BowlbyOne_400Regular,
    FamiljenGrotesk_400Regular,
    FamiljenGrotesk_500Medium,
    FamiljenGrotesk_600SemiBold,
    FamiljenGrotesk_700Bold,
    DMMono_400Regular,
    DMMono_500Medium,
  });
  useEffect(() => {
    if (loaded || error) SplashScreen.hideAsync().catch(() => {});
  }, [loaded, error]);
  if (!loaded && !error) return null;

  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: colors.black }}>
      <SafeAreaProvider>
        <ThemeProvider value={theme}>
          <AuthProvider>
            <StatusBar style="light" />
            <PushSetup />
            <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.black }, animation: "fade" }}>
              <Stack.Screen name="index" />
              <Stack.Screen name="welcome" options={{ gestureEnabled: false }} />
              <Stack.Screen name="(tabs)" />
              <Stack.Screen name="sign-in" options={{ animation: "slide_from_bottom" }} />
              <Stack.Screen name="scan" options={{ presentation: "fullScreenModal", animation: "fade" }} />
              <Stack.Screen name="reveal" options={{ presentation: "fullScreenModal", animation: "fade", gestureEnabled: false }} />
              <Stack.Screen name="make-hunter" options={{ animation: "fade", gestureEnabled: false }} />
              <Stack.Screen name="pro-intro" options={{ animation: "fade", gestureEnabled: false }} />
              <Stack.Screen name="club/[slug]/index" options={{ animation: "slide_from_right" }} />
              <Stack.Screen name="club/[slug]/crown" options={{ animation: "slide_from_right" }} />
              <Stack.Screen name="club/[slug]/reviews" options={{ animation: "slide_from_right" }} />
              <Stack.Screen name="club/[slug]/gallery" options={{ animation: "slide_from_right" }} />
              <Stack.Screen name="club/[slug]/coin" options={{ animation: "slide_from_right" }} />
              <Stack.Screen name="club/[slug]/perk" options={{ animation: "slide_from_right" }} />
              <Stack.Screen name="club/[slug]/double-xp" options={{ animation: "slide_from_bottom" }} />
              <Stack.Screen name="club/[slug]/share" options={{ animation: "slide_from_bottom" }} />
              <Stack.Screen name="club/[slug]/report" options={{ animation: "slide_from_bottom" }} />
              <Stack.Screen name="club/[slug]/video" options={{ presentation: "fullScreenModal", animation: "fade" }} />
              <Stack.Screen name="crown-win/[id]" options={{ presentation: "fullScreenModal", animation: "fade" }} />
              <Stack.Screen name="s/[slug]/[code]" options={{ presentation: "fullScreenModal" }} />
              <Stack.Screen name="home-town" options={{ animation: "slide_from_bottom" }} />
              <Stack.Screen name="u/[handle]" options={{ animation: "slide_from_right" }} />
              <Stack.Screen name="settings" options={{ animation: "slide_from_right" }} />
              <Stack.Screen name="collection" options={{ animation: "slide_from_right" }} />
              <Stack.Screen name="rewards" options={{ animation: "slide_from_right" }} />
              <Stack.Screen name="inbox" options={{ animation: "slide_from_right" }} />
              <Stack.Screen name="coin" options={{ presentation: "fullScreenModal", animation: "fade" }} />
              <Stack.Screen name="pro" options={{ animation: "slide_from_bottom" }} />
              <Stack.Screen name="level-road" options={{ animation: "slide_from_right" }} />
              <Stack.Screen name="showcase" options={{ animation: "slide_from_right" }} />
              <Stack.Screen name="character" options={{ animation: "slide_from_right" }} />
              <Stack.Screen name="shop" options={{ animation: "slide_from_right" }} />
              <Stack.Screen name="item/[id]" options={{ animation: "slide_from_bottom" }} />
              <Stack.Screen name="review/[slug]" options={{ animation: "slide_from_bottom" }} />
            </Stack>
          </AuthProvider>
        </ThemeProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
