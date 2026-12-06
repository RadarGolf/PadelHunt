import { useEffect } from "react";
import { StyleSheet, View, type ViewStyle } from "react-native";
import Animated, {
  Easing,
  cancelAnimation,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withTiming,
} from "react-native-reanimated";
import Svg, { Defs, G, Path, RadialGradient, Stop, Rect } from "react-native-svg";
import { colors } from "@/theme";

/** Slowly turning light rays behind coin moments. Still when Reduce Motion is on. */
export function Rays({ size = 520, opacity = 0.16, speed = 26, style }: { size?: number; opacity?: number; speed?: number; style?: ViewStyle }) {
  const reduce = useReducedMotion();
  const turn = useSharedValue(0);
  useEffect(() => {
    if (reduce) return;
    turn.set(withRepeat(withTiming(360, { duration: speed * 1000, easing: Easing.linear }), -1, false));
    return () => cancelAnimation(turn);
  }, [reduce, speed, turn]);
  const a = useAnimatedStyle(() => ({ transform: [{ rotate: `${turn.value}deg` }] }));
  const half = size / 2;
  const beams = Array.from({ length: 12 }, (_, i) => {
    const t1 = ((i * 30 - 5) * Math.PI) / 180;
    const t2 = ((i * 30 + 5) * Math.PI) / 180;
    return `M${half} ${half} L${half + Math.cos(t1) * half} ${half + Math.sin(t1) * half} L${half + Math.cos(t2) * half} ${half + Math.sin(t2) * half} Z`;
  });
  return (
    <View pointerEvents="none" style={[{ position: "absolute", width: size, height: size }, style]}>
      <Animated.View style={[{ width: size, height: size }, a]}>
        <Svg width={size} height={size}>
          <Defs>
            <RadialGradient id="rayfade" cx="50%" cy="50%" r="50%">
              <Stop offset="0" stopColor={colors.orangeHot} stopOpacity={opacity * 2.2} />
              <Stop offset="1" stopColor={colors.orangeHot} stopOpacity={0} />
            </RadialGradient>
          </Defs>
          <G>
            {beams.map((d, i) => (
              <Path key={i} d={d} fill="url(#rayfade)" />
            ))}
          </G>
        </Svg>
      </Animated.View>
    </View>
  );
}

/** Soft orange glow puddle. */
export function Glow({ size = 360, opacity = 0.5, style }: { size?: number; opacity?: number; style?: ViewStyle }) {
  return (
    <View pointerEvents="none" style={[{ position: "absolute", width: size, height: size }, style]}>
      <Svg width={size} height={size}>
        <Defs>
          <RadialGradient id="glow" cx="50%" cy="50%" r="50%">
            <Stop offset="0" stopColor={colors.orange} stopOpacity={opacity} />
            <Stop offset="1" stopColor={colors.orange} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Rect width={size} height={size} fill="url(#glow)" />
      </Svg>
    </View>
  );
}

/** A ring that swells and fades, on repeat. Used on the Scan button at a club and on target pins. */
export function PulseRing({
  size,
  color = colors.orange,
  duration = 1800,
  delay = 0,
  borderRadius,
}: {
  size: number;
  color?: string;
  duration?: number;
  delay?: number;
  borderRadius?: number;
}) {
  const reduce = useReducedMotion();
  const p = useSharedValue(0);
  useEffect(() => {
    if (reduce) return;
    p.set(withDelay(delay, withRepeat(withTiming(1, { duration, easing: Easing.out(Easing.quad) }), -1, false)));
    return () => cancelAnimation(p);
  }, [reduce, delay, duration, p]);
  const a = useAnimatedStyle(() => ({ opacity: reduce ? 0 : 0.7 * (1 - p.value), transform: [{ scale: 1 + p.value * 0.45 }] }));
  return (
    <Animated.View
      pointerEvents="none"
      style={[
        StyleSheet.absoluteFill,
        { width: size, height: size, borderRadius: borderRadius ?? size / 2, borderWidth: 2, borderColor: color },
        a,
      ]}
    />
  );
}

/** Gentle up-down float for coins and the ball guide. */
export function useBob(amount = 1.2, duration = 2400) {
  const reduce = useReducedMotion();
  const p = useSharedValue(0);
  useEffect(() => {
    if (reduce) return;
    p.set(withRepeat(withTiming(1, { duration, easing: Easing.inOut(Easing.sin) }), -1, true));
    return () => cancelAnimation(p);
  }, [reduce, duration, p]);
  return useAnimatedStyle(() => ({ transform: [{ translateY: -amount * p.value }] }));
}
