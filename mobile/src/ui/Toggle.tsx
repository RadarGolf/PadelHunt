import { useEffect } from "react";
import { Pressable, View } from "react-native";
import Animated, { interpolateColor, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from "react-native-reanimated";
import { colors, fonts } from "@/theme";
import { Txt, tap } from "./kit";
import { EASE } from "./motion";

/** One setting that is on or off. The whole row is the switch. */
export function ToggleRow({ title, sub, value, onChange }: { title: string; sub?: string; value: boolean; onChange: (v: boolean) => void }) {
  const reduce = useReducedMotion();
  const v = useSharedValue(value ? 1 : 0);
  useEffect(() => {
    v.set(withTiming(value ? 1 : 0, { duration: reduce ? 0 : 260, easing: EASE }));
  }, [value, reduce, v]);
  const track = useAnimatedStyle(() => ({ backgroundColor: interpolateColor(v.value, [0, 1], ["#3A3431", colors.white]) }));
  const knob = useAnimatedStyle(() => ({ backgroundColor: interpolateColor(v.value, [0, 1], ["#CBBFB8", colors.black]), transform: [{ translateX: v.value * 22 }] }));
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityState={{ checked: value }}
      accessibilityLabel={title}
      accessibilityHint={sub}
      onPress={() => {
        tap();
        onChange(!value);
      }}
      style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 16, paddingHorizontal: 20, paddingVertical: 11, minHeight: 64, opacity: pressed ? 0.8 : 1 })}
    >
      <View style={{ flex: 1 }}>
        <Txt style={{ fontFamily: fonts.bodyMedium, fontSize: 17 }}>{title}</Txt>
        {sub ? <Txt style={{ fontSize: 14.5, lineHeight: 19, color: "#CBBFB8" }}>{sub}</Txt> : null}
      </View>
      <Animated.View style={[{ width: 54, height: 32, borderRadius: 16, padding: 4 }, track]}>
        <Animated.View style={[{ width: 24, height: 24, borderRadius: 12 }, knob]} />
      </Animated.View>
    </Pressable>
  );
}
