import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import Animated, { FadeOut } from "react-native-reanimated";
import { setPrefs, usePrefs } from "@/lib/prefs";
import { askLocation } from "@/lib/where";
import { colors, fonts } from "@/theme";
import { Txt } from "./kit";
import { Lift } from "./Lift";
import { rise } from "./motion";
import { noWidow } from "./quest";

/** Where the player is in their first visit: the location ask, then one tip about Scan, then nothing. */
export function useFirstRun(): "location" | "hint" | null {
  const [prefs] = usePrefs();
  if (!prefs?.introDone || prefs.tourDone) return null;
  return prefs.locAsked ? "hint" : "location";
}

/** Marks the first visit finished (tapping Scan or the tip). */
export const endFirstRun = () => setPrefs({ tourDone: true, locAsked: true });

/** The welcome lands on the clubs and asks for location there, where the reason is plain to see (Sam, 21 Dec). */
export function LocationSheet({ open }: { open: boolean }) {
  const [busy, setBusy] = useState(false);
  const answer = async (ask: boolean) => {
    if (busy) return;
    if (ask) {
      setBusy(true);
      await askLocation().catch(() => {});
      setBusy(false);
    }
    await setPrefs({ locAsked: true });
  };
  return (
    <Lift open={open} onClose={() => answer(false)} onDone={() => answer(true)} title={"Find the clubs\nnear you"} done="Turn on location">
      <Txt style={{ fontSize: 17, lineHeight: 24, color: "#E3D8D1", marginTop: -8, marginBottom: 18 }}>
        {noWidow("It shows your nearest clubs, and checks you're really there when you scan. Only while you use the app.")}
      </Txt>
    </Lift>
  );
}

/** One tip, pointing at Scan. Goes for good when it's tapped, or on the first tap on Scan. */
export function ScanHint() {
  return (
    <Animated.View entering={rise(300)} exiting={FadeOut} style={s.wrap} pointerEvents="box-none">
      <Pressable onPress={endFirstRun} accessibilityRole="button" accessibilityLabel="Play somewhere, then scan here" accessibilityHint="Hides this tip" style={s.tip}>
        <Txt style={{ fontFamily: fonts.bodySemi, color: colors.black }}>Play somewhere, then scan here</Txt>
      </Pressable>
      <View style={s.arrow} />
    </Animated.View>
  );
}

const s = StyleSheet.create({
  wrap: { alignItems: "center", marginBottom: 46 },
  tip: { height: 48, borderRadius: 18, paddingHorizontal: 20, justifyContent: "center", backgroundColor: colors.white },
  arrow: { width: 16, height: 16, borderRadius: 3, backgroundColor: colors.white, transform: [{ rotate: "45deg" }], marginTop: -10 },
});
