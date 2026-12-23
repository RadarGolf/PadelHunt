import { router, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useRef } from "react";
import { BackHandler, Pressable, StyleSheet, useWindowDimensions, View } from "react-native";
import Animated, {
  interpolate,
  runOnJS,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { GlassButton } from "@/ui/club";
import { QuestCoin } from "@/ui/coin";
import { Close } from "@/ui/icons";
import { Txt } from "@/ui/kit";
import { Grain, Pool } from "@/ui/light";
import { EASE } from "@/ui/motion";
import { noWidow } from "@/ui/quest";
import { Turn } from "@/ui/turn";
import { colors, fonts } from "@/theme";

const leave = () => (router.canGoBack() ? router.back() : router.replace("/map"));

/** One quest coin, up close. It grows out of the coin you tapped, and turns in your fingers. Uses the 1024 px render. */
export default function CoinViewer() {
  const insets = useSafeAreaInsets();
  const { width: W, height: H } = useWindowDimensions();
  const reduce = useReducedMotion();
  const p = useLocalSearchParams<{
    slug: string;
    title?: string;
    sub?: string;
    status?: string;
    locked?: string;
    from?: string;
    metal?: string;
  }>();
  const metal = p.metal === "bronze" || p.metal === "silver" || p.metal === "gold" ? p.metal : undefined;
  const locked = p.locked === "1";
  const size = Math.min(W * 0.72, H * 0.38, 380);
  const to = { x: (W - size) / 2, y: H * 0.45 - size * 0.62 };
  const [fx, fy, fw] = (p.from || "").split(",").map(Number);
  const from = fw
    ? { x: fx!, y: fy!, w: fw }
    : { x: to.x + size * 0.05, y: to.y + size * 0.05, w: size * 0.9 };

  const v = useSharedValue(0);
  useEffect(() => {
    v.set(reduce ? 1 : withTiming(1, { duration: 560, easing: EASE }));
  }, [reduce, v]);
  const closing = useRef(false);
  const close = useCallback(() => {
    if (closing.current) return;
    closing.current = true;
    if (reduce) return leave();
    v.set(
      withTiming(0, { duration: 360, easing: EASE }, (ok) => {
        if (ok) runOnJS(leave)();
      }),
    );
  }, [reduce, v]);
  useEffect(() => {
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      close();
      return true;
    });
    return () => sub.remove();
  }, [close]);

  const ground = useAnimatedStyle(() => ({ opacity: interpolate(v.value, [0, 0.6], [0, 1], "clamp") }));
  const coin = useAnimatedStyle(() => {
    const mix = (a: number, b: number) => a + (b - a) * v.value;
    const k = mix(from.w / size, 1);
    return {
      transform: [
        { translateX: mix(from.x, to.x) - (size * (1 - k)) / 2 },
        { translateY: mix(from.y, to.y) - (size * (1 - k)) / 2 },
        { scale: k },
      ],
    };
  });
  const words = useAnimatedStyle(() => {
    const o = interpolate(v.value, [0.45, 1], [0, 1], "clamp");
    return { opacity: o, transform: [{ translateY: (1 - o) * 20 }] };
  });

  return (
    <View style={{ flex: 1 }} accessibilityViewIsModal>
      <Animated.View
        style={[StyleSheet.absoluteFill, { backgroundColor: "#070404", overflow: "hidden" }, ground]}
      >
        {locked ? null : (
          <>
            <Pool
              colour="#C10801"
              strength={0.6}
              width={W * 1.9}
              height={H}
              style={{ left: -W * 0.45, top: to.y + size / 2 - H / 2 }}
            />
            <Pool
              colour="#F16001"
              strength={0.85}
              width={W * 1.4}
              height={W * 1.5}
              style={{ left: -W * 0.2, top: to.y + size / 2 - W * 0.75 }}
            />
            <Grain opacity={0.05} />
          </>
        )}
        <Pressable style={StyleSheet.absoluteFill} onPress={close} accessible={false} />
      </Animated.View>
      <Animated.View style={[{ position: "absolute", left: 0, top: 0, width: size, height: size }, coin]}>
        <Turn size={size}>
          <QuestCoin slug={p.slug ?? ""} size={size} locked={locked} metal={metal} />
        </Turn>
      </Animated.View>
      <Animated.View pointerEvents="none" style={[s.words, { top: to.y + size + H * 0.05 }, words]}>
        {p.title ? (
          <Txt v="display" accessibilityRole="header" style={{ textAlign: "center" }}>
            {noWidow(p.title)}
          </Txt>
        ) : null}
        {p.sub ? <Txt style={s.sub}>{noWidow(p.sub)}</Txt> : null}
        {p.status ? (
          <Txt style={{ fontFamily: fonts.bodySemi, textAlign: "center", color: colors.white, marginTop: 6 }}>
            {p.status}
          </Txt>
        ) : null}
      </Animated.View>
      <Animated.View style={[{ position: "absolute", right: 16, top: insets.top + 8 }, words]}>
        <GlassButton label="Close" onPress={close}>
          <Close color={colors.white} size={21} />
        </GlassButton>
      </Animated.View>
    </View>
  );
}

const s = StyleSheet.create({
  words: { position: "absolute", left: 30, right: 30, gap: 8 },
  sub: { fontSize: 17, lineHeight: 24, textAlign: "center", color: "#EADFD8" },
});
