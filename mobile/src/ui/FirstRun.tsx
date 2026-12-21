import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import Animated, { FadeOut } from "react-native-reanimated";
import { setPrefs, usePrefs } from "@/lib/prefs";
import { askLocation } from "@/lib/where";
import { colors, fonts, radius } from "@/theme";
import { PlaceIcon } from "./icons";
import { Button, Txt } from "./kit";
import { fade, rise } from "./motion";

/** Where the player is in their first map visit: the location ask, then one Scan hint, then nothing. */
export function useFirstRun(): "location" | "hint" | null {
  const [prefs] = usePrefs();
  if (!prefs?.introDone || prefs.tourDone) return null;
  return prefs.locAsked ? "hint" : "location";
}

/** Marks the first map visit finished (tapping Scan or Got it). */
export const endFirstRun = () => setPrefs({ tourDone: true, locAsked: true });

/**
 * The walkthrough lands on the map and asks for location there, where the reason is plain to see
 * (Sam, 21 Dec). A bottom sheet over the map and tab bar.
 */
export function LocationSheet({ bottom }: { bottom: number }) {
  const [busy, setBusy] = useState(false);
  const answer = async (ask: boolean) => {
    if (ask) {
      setBusy(true);
      await askLocation().catch(() => {});
      setBusy(false);
    }
    await setPrefs({ locAsked: true });
  };
  return (
    <>
      <Animated.View entering={fade()} exiting={FadeOut} style={s.dim} />
      <Animated.View entering={rise()} exiting={FadeOut} style={[s.sheet, { paddingBottom: bottom + 16 }]} accessibilityViewIsModal>
        <View style={s.grab} />
        <View style={{ flexDirection: "row", gap: 14, alignItems: "center" }}>
          <View style={s.pin}>
            <PlaceIcon size={22} color={colors.orange} />
          </View>
          <Txt v="display" style={{ flex: 1, fontSize: 24, lineHeight: 28 }}>Find the clubs near you</Txt>
        </View>
        <Txt style={{ color: colors.grey }}>
          We use your location to show your nearest clubs and to check you&apos;re really at the club when you scan. Only while you use the app.
        </Txt>
        <Button label="Turn on location" busy={busy} onPress={() => answer(true)} />
        <Button kind="ghost" label="Not now" onPress={() => answer(false)} />
      </Animated.View>
    </>
  );
}

/** One hint, pointing at Scan. Goes for good on Got it or the first tap on Scan. */
export function ScanHint() {
  return (
    <Animated.View entering={rise(300)} exiting={FadeOut} style={s.hintWrap} pointerEvents="box-none">
      <View style={s.hint}>
        <Text style={s.hintTitle}>Bag your first real club</Text>
        <Text style={s.hintBody}>At a club, tap Scan and point at the PadelHunt stand. Your first coin is waiting.</Text>
        <Text onPress={endFirstRun} accessibilityRole="button" style={s.gotIt} suppressHighlighting>
          Got it
        </Text>
      </View>
      <View style={s.arrow} />
    </Animated.View>
  );
}

const s = StyleSheet.create({
  dim: { position: "absolute", left: 0, right: 0, bottom: 0, height: 3000, backgroundColor: "rgba(0,0,0,0.55)" },
  sheet: { position: "absolute", left: 0, right: 0, bottom: 0, backgroundColor: colors.panel2, borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl, borderWidth: 1, borderColor: colors.line, paddingHorizontal: 20, paddingTop: 10, gap: 14, zIndex: 5 },
  grab: { alignSelf: "center", width: 40, height: 4, borderRadius: 2, backgroundColor: colors.greyDark, marginBottom: 6 },
  pin: { width: 52, height: 52, borderRadius: 26, backgroundColor: "rgba(232,80,2,0.14)", alignItems: "center", justifyContent: "center" },
  hintWrap: { alignItems: "center", paddingHorizontal: 40, marginBottom: 6 },
  hint: { alignSelf: "stretch", backgroundColor: colors.white, borderRadius: radius.lg, padding: 16, gap: 6, shadowColor: colors.black, shadowOpacity: 0.4, shadowRadius: 16 },
  hintTitle: { fontFamily: fonts.bodyBold, fontSize: 16, color: colors.black },
  hintBody: { fontFamily: fonts.body, fontSize: 14, lineHeight: 19, color: "#333333" },
  gotIt: { alignSelf: "flex-end", fontFamily: fonts.bodySemi, fontSize: 14, color: colors.black, textDecorationLine: "underline", paddingTop: 4, paddingLeft: 12 },
  arrow: { width: 18, height: 18, backgroundColor: colors.white, transform: [{ rotate: "45deg" }], marginTop: -10 },
});
