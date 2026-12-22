import { useEffect, useId } from "react";
import { StyleSheet, useWindowDimensions, View } from "react-native";
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from "react-native-reanimated";
import Svg, { Defs, RadialGradient, Rect, Stop } from "react-native-svg";
import { Grain } from "./light";
import { EASE } from "./motion";

/** Dark ink for words that sit on the brightest part of the light. */
export const INK = "#140500";

/** How far the light has climbed: 0 is below the screen, 1 a low glow, 2 half way, 3 everything lit. */
export type FloodLevel = 0 | 0.5 | 1 | 2 | 3;
const REACH: Record<FloodLevel, { y: number; sx: number; sy: number }> = {
  0: { y: 0.8, sx: 1, sy: 1 },
  0.5: { y: 0, sx: 1, sy: 0.55 },
  1: { y: 0, sx: 1, sy: 0.86 },
  2: { y: 0, sx: 1, sy: 1.24 },
  3: { y: 0, sx: 1.5, sy: 2 },
};

/**
 * Flood: the light that rises from the bottom of the screen when you win something. Wins only.
 * It is drawn once and stretched, so climbing costs nothing to redraw.
 */
export function Flood({ level }: { level: FloodLevel }) {
  const id = `flood${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  const { height } = useWindowDimensions();
  const reduce = useReducedMotion();
  const to = REACH[level];
  const y = useSharedValue(reduce ? to.y : 0.8);
  const sx = useSharedValue(reduce ? to.sx : 1);
  const sy = useSharedValue(reduce ? to.sy : 0.6);
  useEffect(() => {
    const t = { duration: reduce ? 0 : 1000, easing: EASE };
    y.set(withTiming(to.y, t));
    sx.set(withTiming(to.sx, t));
    sy.set(withTiming(to.sy, t));
  }, [to, reduce, y, sx, sy]);
  const move = useAnimatedStyle(() => ({ transform: [{ translateY: y.value * height }, { scaleX: sx.value }, { scaleY: sy.value }] }));
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { overflow: "hidden", backgroundColor: "#0A0403" }]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Animated.View style={[s.light, move]}>
        <Svg width="100%" height="100%" viewBox="0 0 100 100" preserveAspectRatio="none">
          <Defs>
            <RadialGradient id={id} gradientUnits="userSpaceOnUse" cx={50} cy={108} fx={50} fy={108} r={62}>
              <Stop offset="0" stopColor="#FFB070" />
              <Stop offset="0.26" stopColor="#F16001" />
              <Stop offset="0.54" stopColor="#C10801" />
              <Stop offset="0.76" stopColor="#500601" stopOpacity={0.5} />
              <Stop offset="1" stopColor="#500601" stopOpacity={0} />
            </RadialGradient>
          </Defs>
          <Rect width={100} height={100} fill={`url(#${id})`} />
        </Svg>
      </Animated.View>
      <Grain opacity={0.06} />
    </View>
  );
}

/** The same light in gold, all around the winner. Crowns only. */
export function GoldFlood() {
  const id = `gold${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { overflow: "hidden", backgroundColor: "#120A02" }]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <View style={s.light}>
        <Svg width="100%" height="100%" viewBox="0 0 100 100" preserveAspectRatio="none">
          <Defs>
            <RadialGradient id={id} gradientUnits="userSpaceOnUse" cx={50} cy={40} fx={50} fy={40} r={74}>
              <Stop offset="0" stopColor="#FFF3CC" />
              <Stop offset="0.22" stopColor="#F2C14E" />
              <Stop offset="0.46" stopColor="#B97A1C" />
              <Stop offset="0.74" stopColor="#4B2B06" />
              <Stop offset="1" stopColor="#120A02" />
            </RadialGradient>
          </Defs>
          <Rect width={100} height={100} fill={`url(#${id})`} />
        </Svg>
      </View>
      <Grain opacity={0.06} />
    </View>
  );
}

const s = StyleSheet.create({
  // Wider than the screen, so the round light reads as one wide rise.
  light: { position: "absolute", top: 0, bottom: 0, left: "-55%", width: "210%", transformOrigin: "50% 100%" },
});
