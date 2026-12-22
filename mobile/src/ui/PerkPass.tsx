import { LinearGradient } from "expo-linear-gradient";
import { useEffect, useState } from "react";
import { StyleSheet, View } from "react-native";
import Animated, {
  Easing,
  cancelAnimation,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from "react-native-reanimated";
import { Kicker, Txt } from "@/ui/kit";
import { colors, fonts, radius } from "@/theme";

const clock = () =>
  new Date().toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", second: "2-digit", timeZone: "Europe/London" });

/** The time in the UK, to the second. */
export function useClock() {
  const [now, setNow] = useState(clock);
  useEffect(() => {
    const id = setInterval(() => setNow(clock()), 1000);
    return () => clearInterval(id);
  }, []);
  return now;
}

/** A band of light that keeps crossing a live pass, so staff can see it isn't a screenshot. */
export function Sweep({ width = 400 }: { width?: number }) {
  const reduce = useReducedMotion();
  const sweep = useSharedValue(0);
  useEffect(() => {
    if (reduce) return;
    sweep.set(withRepeat(withTiming(1, { duration: 2200, easing: Easing.inOut(Easing.quad) }), -1, false));
    return () => cancelAnimation(sweep);
  }, [reduce, sweep]);
  const sheen = useAnimatedStyle(() => ({ transform: [{ translateX: -160 + sweep.value * (width + 160) }, { rotate: "18deg" }] }));
  if (reduce) return null;
  return (
    <Animated.View pointerEvents="none" style={[s.sheen, sheen]}>
      <LinearGradient
        colors={["rgba(255,255,255,0)", "rgba(255,255,255,0.45)", "rgba(255,255,255,0)"]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 0 }}
        style={{ flex: 1 }}
      />
    </Animated.View>
  );
}

/**
 * A club perk as a live pass: a ticking clock and a moving sheen, like a transport ticket,
 * so staff can tell it's the real app and not a screenshot.
 */
export function PerkPass({ title, details, club }: { title: string; details?: string | null; club?: string }) {
  const now = useClock();
  return (
    <View style={s.ticket} accessible accessibilityLabel={`Club perk: ${title}. Live pass, ${now}. Show at the desk.`}>
      <View style={{ flex: 1, padding: 16, gap: 4 }}>
        <Kicker style={{ color: colors.black }}>{club ? `Club perk · ${club}` : "Club perk"}</Kicker>
        <Txt v="win" style={{ fontSize: 17, letterSpacing: -0.6, color: colors.black }}>{title}</Txt>
        {details ? <Txt style={{ color: colors.black, fontSize: 13 }}>{details}</Txt> : null}
        <View style={s.live}>
          <View style={s.dot} />
          <Txt style={{ fontFamily: fonts.monoMedium, fontSize: 13, color: colors.black }}>LIVE {now}</Txt>
        </View>
      </View>
      <View style={s.stub}>
        <Txt style={s.stubText}>SHOW AT DESK</Txt>
      </View>
      <Sweep />
    </View>
  );
}

const s = StyleSheet.create({
  ticket: { width: "100%", flexDirection: "row", backgroundColor: colors.orange, borderRadius: radius.md, overflow: "hidden" },
  stub: { width: 44, borderLeftWidth: 2, borderStyle: "dashed", borderColor: "rgba(0,0,0,0.4)", alignItems: "center", justifyContent: "center" },
  stubText: { fontFamily: fonts.monoMedium, fontSize: 11, color: colors.black, transform: [{ rotate: "90deg" }], width: 110, textAlign: "center" },
  live: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: 6 },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.black },
  sheen: { position: "absolute", top: -40, bottom: -40, width: 90 },
});
