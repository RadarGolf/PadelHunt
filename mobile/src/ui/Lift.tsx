import { useEffect, useState, type ReactNode } from "react";
import { KeyboardAvoidingView, Modal, Pressable, StyleSheet, useWindowDimensions, View } from "react-native";
import { Gesture, GestureDetector, GestureHandlerRootView } from "react-native-gesture-handler";
import Animated, { interpolate, runOnJS, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { colors, fonts } from "@/theme";
import { Button, Txt, tap } from "./kit";
import { EASE } from "./motion";

/** A panel for a quick job. It lifts from the bottom; drag it down, tap outside or press the button to finish. */
export function Lift({
  open,
  onClose,
  onDone,
  title,
  head,
  done,
  quiet,
  busy,
  off,
  tall,
  children,
}: {
  open: boolean;
  onClose: () => void;
  /** What the main button does, when that isn't the same as closing. */ onDone?: () => void;
  title: string;
  /** Stands in for the title, with a face or a picture. */ head?: ReactNode;
  done: string;
  /** The panel has its own main button, so this one steps back. */ quiet?: boolean;
  busy?: boolean;
  /** Nothing to send yet. */ off?: boolean;
  /** What's inside scrolls, so only the top of the panel drags it down. */ tall?: boolean;
  children: ReactNode;
}) {
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const reduce = useReducedMotion();
  const [up, setUp] = useState(false);
  if (open && !up) setUp(true);
  const v = useSharedValue(0);
  const drag = useSharedValue(0);
  useEffect(() => {
    if (!up) return;
    if (open) drag.set(0);
    v.set(
      withTiming(open ? 1 : 0, { duration: reduce ? 0 : open ? 420 : 280, easing: EASE }, (ok) => {
        if (ok && !open) runOnJS(setUp)(false);
      }),
    );
  }, [open, up, reduce, v, drag]);
  const pan = Gesture.Pan()
    .onUpdate((e) => {
      drag.set(Math.max(0, e.translationY));
    })
    .onEnd((e) => {
      if (e.translationY > 80 || e.velocityY > 700) runOnJS(onClose)();
      else drag.set(withTiming(0, { duration: 260, easing: EASE }));
    });
  const scrim = useAnimatedStyle(() => ({ opacity: v.value * interpolate(drag.value, [0, 400], [0.74, 0.3]) }));
  const panel = useAnimatedStyle(() => ({ transform: [{ translateY: (1 - v.value) * height * 0.7 + drag.value }] }));
  if (!up) return null;
  const top = (
    <>
      <View style={s.handle} />
      {head ?? (
        <Txt v="title" style={{ marginBottom: 18 }} accessibilityRole="header">
          {title}
        </Txt>
      )}
    </>
  );
  const rest = (
    <>
      {children}
      <Button kind={quiet ? "ghost" : "primary"} label={done} busy={busy} disabled={off} onPress={onDone ?? onClose} style={{ marginTop: 6, borderRadius: 28 }} />
    </>
  );
  return (
    <Modal transparent visible statusBarTranslucent navigationBarTranslucent animationType="none" onRequestClose={onClose}>
      <GestureHandlerRootView style={{ flex: 1, justifyContent: "flex-end" }}>
        <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: "#000" }, scrim]}>
          <Pressable style={{ flex: 1 }} onPress={onClose} accessibilityRole="button" accessibilityLabel="Close" />
        </Animated.View>
        <KeyboardAvoidingView behavior="padding" pointerEvents="box-none">
          {tall ? (
            <Animated.View style={[s.panel, { marginBottom: Math.max(10, insets.bottom) }, panel]} accessibilityViewIsModal>
              <GestureDetector gesture={pan}>
                <View collapsable={false}>{top}</View>
              </GestureDetector>
              {rest}
            </Animated.View>
          ) : (
            <GestureDetector gesture={pan}>
              <Animated.View style={[s.panel, { marginBottom: Math.max(10, insets.bottom) }, panel]} accessibilityViewIsModal>
                {top}
                {rest}
              </Animated.View>
            </GestureDetector>
          )}
        </KeyboardAvoidingView>
      </GestureHandlerRootView>
    </Modal>
  );
}

/** One question with two or three short answers, side by side. */
export function Segments<T extends string>({ label, options, value, onChange }: { label: string; options: readonly (readonly [T, string])[]; value: T; onChange: (v: T) => void }) {
  return (
    <View style={{ marginBottom: 18, gap: 8 }}>
      <Txt style={{ fontSize: 15, color: "#CBBFB8" }}>{label}</Txt>
      <View style={s.track} accessibilityRole="radiogroup" accessibilityLabel={label}>
        {options.map(([key, text]) => {
          const on = key === value;
          return (
            <Pressable
              key={key}
              onPress={() => {
                tap();
                onChange(key);
              }}
              accessibilityRole="radio"
              accessibilityState={{ checked: on }}
              accessibilityLabel={text}
              style={[s.seg, on && { backgroundColor: colors.white }]}
            >
              <Txt style={{ fontFamily: fonts.bodySemi, fontSize: 16, color: on ? colors.black : colors.white }} numberOfLines={1}>
                {text}
              </Txt>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  panel: { marginHorizontal: 10, padding: 20, paddingTop: 10, borderRadius: 44, backgroundColor: "#1E1613" },
  handle: { alignSelf: "center", width: 40, height: 5, borderRadius: 3, backgroundColor: "rgba(255,255,255,0.28)", marginBottom: 18 },
  track: { flexDirection: "row", gap: 4, padding: 4, borderRadius: 99, backgroundColor: "rgba(255,255,255,0.07)" },
  seg: { flex: 1, height: 44, borderRadius: 99, alignItems: "center", justifyContent: "center", paddingHorizontal: 8 },
});
