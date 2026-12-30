import { DMMono_400Regular, DMMono_500Medium } from "@expo-google-fonts/dm-mono";
import {
  HankenGrotesk_400Regular,
  HankenGrotesk_500Medium,
  HankenGrotesk_600SemiBold,
  HankenGrotesk_700Bold,
  HankenGrotesk_800ExtraBold,
} from "@expo-google-fonts/hanken-grotesk";
import { Michroma_400Regular } from "@expo-google-fonts/michroma";
import { useFonts } from "expo-font";
import { DarkTheme, Stack, ThemeProvider, useSegments } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { useEffect } from "react";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { AuthProvider, useAuth } from "@/lib/auth";
import { enablePush, listenForTaps } from "@/lib/push";
import { keepClubCoins } from "@/lib/club-coins";
import { sawScreen, startWatching } from "@/lib/watch";
import { GrowLayer } from "@/ui/grow";
import { SendSavedScans } from "@/ui/SavedScan";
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

/** Crash reports, for players who said yes on a build that has them. */
function Watch() {
  const at = useSegments().join("/");
  useEffect(() => {
    startWatching().catch(() => {});
  }, []);
  useEffect(() => sawScreen(at.split("/")), [at]);
  return null;
}

export default function RootLayout() {
  useEffect(() => keepClubCoins(), []);
  const [loaded, error] = useFonts({
    HankenGrotesk_400Regular,
    HankenGrotesk_500Medium,
    HankenGrotesk_600SemiBold,
    HankenGrotesk_700Bold,
    HankenGrotesk_800ExtraBold,
    Michroma_400Regular,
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
            <Watch />
            <SendSavedScans />
            <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.black }, animation: "fade" }}>
              <Stack.Screen name="index" />
              <Stack.Screen name="welcome" options={{ gestureEnabled: false }} />
              <Stack.Screen name="(tabs)" />
              <Stack.Screen name="sign-in" options={{ animation: "fade" }} />
              <Stack.Screen name="scan" options={{ presentation: "fullScreenModal", animation: "fade" }} />
              <Stack.Screen name="reveal" options={{ presentation: "fullScreenModal", animation: "fade", gestureEnabled: false }} />
              <Stack.Screen name="make-hunter" options={{ animation: "fade", gestureEnabled: false }} />
              <Stack.Screen name="pro-intro" options={{ animation: "fade", gestureEnabled: false }} />
              <Stack.Screen name="club/[slug]/index"
                // From a Club Card the card itself has already grown into the page, so the screen just appears under it.
                options={({ route }) => ({ animation: (route.params as { grow?: string } | undefined)?.grow ? "none" : "slide_from_right" })}
              />
              <Stack.Screen name="club/[slug]/crown" options={{ animation: "slide_from_right" }} />
              <Stack.Screen name="club/[slug]/reviews" options={{ animation: "slide_from_right" }} />
              <Stack.Screen name="club/[slug]/gallery" options={{ animation: "slide_from_right" }} />
              <Stack.Screen name="club/[slug]/coin" options={{ animation: "fade" }} />
              <Stack.Screen name="club/[slug]/perk" options={{ animation: "slide_from_right" }} />
              <Stack.Screen name="club/[slug]/double-xp" options={{ animation: "fade" }} />
              <Stack.Screen name="club/[slug]/video" options={{ presentation: "fullScreenModal", animation: "fade" }} />
              <Stack.Screen name="crown-win/[id]" options={{ presentation: "fullScreenModal", animation: "fade" }} />
              <Stack.Screen name="s/[slug]/[code]" options={{ presentation: "fullScreenModal" }} />
              <Stack.Screen name="home-town" options={({ route }) => ({ animation: (route.params as { first?: string } | undefined)?.first ? "fade" : "slide_from_right" })} />
              <Stack.Screen name="u/[handle]" options={{ animation: "slide_from_right" }} />
              <Stack.Screen name="settings" options={{ animation: "slide_from_right" }} />
              <Stack.Screen name="blocked" options={{ animation: "slide_from_right" }} />
              <Stack.Screen name="collection" options={{ animation: "slide_from_right" }} />
              <Stack.Screen name="passes" options={{ animation: "slide_from_right" }} />
              <Stack.Screen name="rewards" options={{ animation: "slide_from_right" }} />
              <Stack.Screen name="inbox" options={{ animation: "slide_from_right" }} />
              {/* The poster grows out of its card, so it draws over Quests and moves itself. */}
              <Stack.Screen name="quest/[slug]" options={{ presentation: "transparentModal", animation: "none", contentStyle: { backgroundColor: "transparent" }, gestureEnabled: false }} />
              <Stack.Screen name="coin" options={{ presentation: "transparentModal", animation: "none", contentStyle: { backgroundColor: "transparent" }, gestureEnabled: false }} />
              <Stack.Screen name="pro" options={{ animation: "slide_from_bottom" }} />
              <Stack.Screen name="level-road" options={{ animation: "slide_from_right" }} />
              <Stack.Screen name="showcase" options={{ animation: "slide_from_right" }} />
              <Stack.Screen name="character" options={{ animation: "slide_from_right" }} />
              <Stack.Screen name="crew-name" options={{ animation: "slide_from_right" }} />
              <Stack.Screen name="crew-add" options={{ animation: "slide_from_right" }} />
              <Stack.Screen name="crew-invite" options={{ animation: "slide_from_right" }} />
              <Stack.Screen name="home-club" options={{ animation: "slide_from_right" }} />
              <Stack.Screen name="plan" options={{ animation: "slide_from_right" }} />
              <Stack.Screen name="pick-club" options={{ animation: "slide_from_right" }} />
              <Stack.Screen name="game/[id]" options={{ animation: "slide_from_right" }} />
              <Stack.Screen name="free-days" options={{ animation: "slide_from_right" }} />
              <Stack.Screen name="court/[id]" options={{ animation: "slide_from_right" }} />
              <Stack.Screen name="quest-plan/[slug]" options={{ animation: "slide_from_right" }} />
              <Stack.Screen name="event/[id]" options={{ animation: "slide_from_right" }} />
              <Stack.Screen name="crew-table" options={{ animation: "slide_from_right" }} />
              <Stack.Screen name="challenge" options={{ animation: "slide_from_right" }} />
              <Stack.Screen name="start-match" options={{ animation: "slide_from_right" }} />
              <Stack.Screen name="find-guest" options={{ animation: "slide_from_right" }} />
              <Stack.Screen name="match/[id]" options={{ animation: "slide_from_right" }} />
              <Stack.Screen name="match-time" options={{ animation: "slide_from_right" }} />
              <Stack.Screen name="match-score" options={{ animation: "slide_from_right" }} />
              <Stack.Screen name="m/[code]" options={{ animation: "slide_from_right" }} />
              <Stack.Screen name="rival/[id]" options={{ animation: "slide_from_right" }} />
              <Stack.Screen name="head/[handle]" options={{ animation: "slide_from_right" }} />
              <Stack.Screen name="head-crew/[id]" options={{ animation: "slide_from_right" }} />
              <Stack.Screen name="crew-record" options={{ animation: "slide_from_right" }} />
              <Stack.Screen name="crew-level" options={{ animation: "slide_from_right" }} />
              <Stack.Screen name="crew-badge" options={{ animation: "slide_from_right" }} />
              <Stack.Screen name="season" options={{ animation: "slide_from_right" }} />
              <Stack.Screen name="my-season" options={{ animation: "slide_from_right" }} />
              <Stack.Screen name="league" options={{ animation: "slide_from_right" }} />
              <Stack.Screen name="league-enter" options={{ animation: "slide_from_right" }} />
              <Stack.Screen name="league-matches" options={{ animation: "slide_from_right" }} />
              <Stack.Screen name="game-score" options={{ animation: "slide_from_right" }} />
              <Stack.Screen name="crew-pro" options={{ animation: "slide_from_bottom" }} />
              <Stack.Screen name="season-intro" options={{ presentation: "fullScreenModal", animation: "fade" }} />
              <Stack.Screen name="season-won" options={{ presentation: "fullScreenModal", animation: "fade" }} />
              <Stack.Screen name="match-won" options={{ presentation: "fullScreenModal", animation: "fade" }} />
              <Stack.Screen name="league-won" options={{ presentation: "fullScreenModal", animation: "fade" }} />
              <Stack.Screen name="season-end" options={{ presentation: "fullScreenModal", animation: "fade" }} />
              <Stack.Screen name="friends" options={{ animation: "slide_from_right" }} />
              <Stack.Screen name="brand/[slug]" options={{ animation: "slide_from_right" }} />
              <Stack.Screen name="item/[id]" options={{ presentation: "transparentModal", animation: "none", contentStyle: { backgroundColor: "transparent" }, gestureEnabled: false }} />
            </Stack>
            <GrowLayer />
          </AuthProvider>
        </ThemeProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
