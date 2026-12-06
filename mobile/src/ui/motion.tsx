import { LinearGradient } from "expo-linear-gradient";
import { type ReactNode, useEffect } from "react";
import { type StyleProp, View, type ViewStyle } from "react-native";
import Animated, {
  Easing,
  FadeIn,
  FadeInDown,
  ReduceMotion,
  ZoomIn,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withTiming,
} from "react-native-reanimated";

/**
 * PadelHunt motion: slick, never springy (Sam, 6 Dec).
 * Things fade in while rising a few pixels, or settle from 96% to full size,
 * on one smooth ease-out with no overshoot. Lists cascade 40ms apart.
 */
export const EASE = Easing.bezier(0.22, 1, 0.36, 1);
export const DUR = 520;
export const STEP = 40;

const RISE = 14;

/** Fade in while rising 14px. */
export const rise = (delay = 0, duration = DUR) =>
  FadeInDown.delay(delay).duration(duration).easing(EASE).withInitialValues({ transform: [{ translateY: RISE }] }).reduceMotion(ReduceMotion.System);

/** Plain fade. */
export const fade = (delay = 0, duration = DUR) => FadeIn.delay(delay).duration(duration).easing(EASE).reduceMotion(ReduceMotion.System);

/** Delay for item i of a list, capped so long lists don't drag. */
export const cascade = (i: number, base = 0, max = 10) => base + Math.min(i, max) * STEP;

const grow = (delay: number, duration: number) =>
  ZoomIn.delay(delay).duration(duration).easing(EASE).withInitialValues({ transform: [{ scale: 0.96 }] }).reduceMotion(ReduceMotion.System);

/** Fade in while settling from 96% to full size. Use for icons, coins and hero cards. */
export function Settle({ delay = 0, duration = 560, style, children }: { delay?: number; duration?: number; style?: StyleProp<ViewStyle>; children: ReactNode }) {
  return (
    <Animated.View entering={fade(delay, duration)} style={style}>
      <Animated.View entering={grow(delay, duration)}>{children}</Animated.View>
    </Animated.View>
  );
}

/** One glossy light sweep across a round shape (coin or icon), once, after `delay`. */
export function Sheen({ size, delay = 0, duration = 1000, radius }: { size: number; delay?: number; duration?: number; radius?: number }) {
  const reduce = useReducedMotion();
  const p = useSharedValue(0);
  useEffect(() => {
    if (reduce) return;
    p.set(withDelay(delay, withTiming(1, { duration, easing: Easing.bezier(0.4, 0, 0.2, 1) })));
  }, [reduce, delay, duration, p]);
  const band = useAnimatedStyle(() => ({
    opacity: p.value > 0 && p.value < 1 ? 1 : 0,
    transform: [{ translateX: -size * 0.8 + p.value * size * 1.6 }, { rotate: "20deg" }],
  }));
  if (reduce) return null;
  return (
    <View
      pointerEvents="none"
      style={{ position: "absolute", width: size, height: size, borderRadius: radius ?? size / 2, overflow: "hidden", alignItems: "center", justifyContent: "center" }}
    >
      <Animated.View style={[{ width: size * 0.45, height: size * 1.6 }, band]}>
        <LinearGradient
          colors={["rgba(255,255,255,0)", "rgba(255,255,255,0.5)", "rgba(255,255,255,0)"]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 0 }}
          style={{ flex: 1 }}
        />
      </Animated.View>
    </View>
  );
}
