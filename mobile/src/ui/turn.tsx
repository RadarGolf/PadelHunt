import type { ReactNode } from "react";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";
import { EASE } from "./motion";

/** Turns a coin with your finger, and lets it settle back. */
export function Turn({ size, children }: { size: number; children: ReactNode }) {
  const x = useSharedValue(0);
  const y = useSharedValue(0);
  const pan = Gesture.Pan()
    .onUpdate((e) => {
      x.set(Math.max(-46, Math.min(46, e.translationX / 4)));
      y.set(Math.max(-32, Math.min(32, -e.translationY / 5)));
    })
    .onFinalize(() => {
      x.set(withTiming(0, { duration: 600, easing: EASE }));
      y.set(withTiming(0, { duration: 600, easing: EASE }));
    });
  const st = useAnimatedStyle(() => ({ transform: [{ perspective: 700 }, { rotateY: `${x.value}deg` }, { rotateX: `${y.value}deg` }] }));
  return (
    <GestureDetector gesture={pan}>
      <Animated.View style={[{ width: size, height: size, alignItems: "center", justifyContent: "center" }, st]}>{children}</Animated.View>
    </GestureDetector>
  );
}
