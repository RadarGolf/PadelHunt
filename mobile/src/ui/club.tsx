import { LinearGradient } from "expo-linear-gradient";
import { router } from "expo-router";
import { useEffect, useState, type ReactNode } from "react";
import { Image, Linking, PixelRatio, Platform, Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withTiming } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Path } from "react-native-svg";
import type { Club, CrownBoard } from "@/lib/data";
import { faceFor } from "@/lib/pictures";
import { countClub } from "@/lib/usage";
import { inWords, nth } from "@/lib/visit";
import { initialsOf } from "@/ui/coin";
import { ChevronLeft, Close } from "@/ui/icons";
import { Txt, tap } from "@/ui/kit";
import { Glass } from "@/ui/light";
import { EASE } from "@/ui/motion";
import { colors, fonts, radius } from "@/theme";

/** The Gold plan colour (not the gold coin a player bags). */
export const GOLD = colors.gold;
/** Quiet words on a club page's warm ground. */
export const SOFT = "#E3D8D1";

/** Back to the club page this screen belongs to (or close, for sheets). */
export function backToClub(slug: string) {
  if (router.canGoBack()) router.back();
  else router.replace({ pathname: "/club/[slug]", params: { slug } });
}

/** Back (or close), floating over whatever the page is showing. */
export function BackButton({ label = "Back", close, onPress }: { label?: string; close?: boolean; onPress: () => void }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={{ position: "absolute", top: insets.top + 8, left: 16, zIndex: 6 }}>
      <GlassButton label={label} onPress={onPress}>
        {close ? <Close color={colors.white} size={21} /> : <ChevronLeft color={colors.white} size={23} />}
      </GlassButton>
    </View>
  );
}

/** A round button on dark glass. */
export function GlassButton({ label, onPress, children, size = 48 }: { label: string; onPress: () => void; children: ReactNode; size?: number }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={() => {
        tap();
        onPress();
      }}
      style={({ pressed }) => ({ transform: [{ scale: pressed ? 0.94 : 1 }] })}
    >
      <Glass radius={size / 2} style={{ width: size, height: size, alignItems: "center", justifyContent: "center" }}>
        {children}
      </Glass>
    </Pressable>
  );
}

/** The club's logo in a rounded square, or its initials when it has none. */
export function ClubLogo({ name, uri, size = 28 }: { name: string; uri?: string | null; size?: number }) {
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size * 0.3,
        backgroundColor: uri ? colors.white : colors.panel2,
        alignItems: "center",
        justifyContent: "center",
        overflow: "hidden",
      }}
    >
      {uri ? (
        <Image source={{ uri }} style={{ width: "100%", height: "100%" }} resizeMode="contain" accessibilityIgnoresInvertColors />
      ) : (
        <Txt style={{ fontFamily: fonts.display, fontSize: size * 0.36, color: colors.grey }}>{initialsOf(name)}</Txt>
      )}
    </View>
  );
}

/** One short fact about the club. */
export function Pill({ children, onPress, label }: { children: ReactNode; onPress?: () => void; label?: string }) {
  const body = <View style={s.pill}>{typeof children === "string" ? <Txt style={s.pillText}>{children}</Txt> : children}</View>;
  return onPress ? (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={{ top: 6, bottom: 6 }}
      onPress={() => {
        tap();
        onPress();
      }}
    >
      {body}
    </Pressable>
  ) : (
    body
  );
}

/** A heading inside a club's pages. */
export const Head = ({ children, style }: { children: string; style?: StyleProp<ViewStyle> }) => (
  <View style={[{ marginTop: 32, marginBottom: 12 }, style]}>
    <Txt v="title" accessibilityRole="header" style={{ fontSize: 23 }}>
      {children}
    </Txt>
  </View>
);

export const ChevronRight = ({ color = colors.grey, size = 18 }: { color?: string; size?: number }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
    <Path d="M9 18l6-6-6-6" />
  </Svg>
);

/** One line about the club that opens to show the rest. */
export function InfoRow({ title, summary, children }: { title: string; summary: string; children: ReactNode }) {
  const reduce = useReducedMotion();
  const [open, setOpen] = useState(false);
  const [tall, setTall] = useState(0);
  const v = useSharedValue(0);
  useEffect(() => {
    v.set(withTiming(open ? 1 : 0, { duration: reduce ? 0 : 340, easing: EASE }));
  }, [open, reduce, v]);
  const body = useAnimatedStyle(() => ({ height: v.value * tall, opacity: v.value }));
  const turn = useAnimatedStyle(() => ({ transform: [{ rotate: `${v.value * 180}deg` }] }));
  return (
    <View>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityLabel={`${title}. ${summary}`}
        onPress={() => {
          tap();
          setOpen((o) => !o);
        }}
        style={s.infoHead}
      >
        <View style={{ flex: 1, gap: 1 }}>
          <Txt style={{ fontFamily: fonts.bodySemi, fontSize: 18, letterSpacing: -0.3 }}>{title}</Txt>
          <Txt style={{ fontSize: 16, color: SOFT }} numberOfLines={1}>
            {summary}
          </Txt>
        </View>
        <Animated.View style={turn}>
          <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke={colors.white} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
            <Path d="M5 9l7 7 7-7" />
          </Svg>
        </Animated.View>
      </Pressable>
      <Animated.View
        style={[{ overflow: "hidden" }, body]}
        accessibilityElementsHidden={!open}
        importantForAccessibility={open ? "auto" : "no-hide-descendants"}
        pointerEvents={open ? "auto" : "none"}
      >
        <View style={s.infoBody} onLayout={(e) => setTall(Math.ceil(e.nativeEvent.layout.height))}>
          {children}
        </View>
      </Animated.View>
    </View>
  );
}

/** The buttons resting at the bottom of a club's pages. `ground` is the page's own colour. */
export function PinnedBar({ children, ground = colors.black }: { children: ReactNode; ground?: string }) {
  const insets = useSafeAreaInsets();
  return (
    <View pointerEvents="box-none" style={[s.pinned, { paddingBottom: insets.bottom + 14 }]}>
      <LinearGradient colors={[`${ground}00`, ground]} locations={[0, 0.46]} style={StyleSheet.absoluteFill} pointerEvents="none" />
      <View style={{ flexDirection: "row", gap: 10, alignItems: "center" }}>{children}</View>
    </View>
  );
}

/** A hunter's face in a circle, or the first letter of their name. */
export function Face({
  handle,
  head,
  size = 44,
  ground = "#3A1C0E",
  style,
}: {
  handle: string;
  head?: string | null;
  size?: number;
  ground?: string;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <View style={[{ width: size, height: size, borderRadius: size / 2, backgroundColor: ground, alignItems: "center", justifyContent: "center", overflow: "hidden" }, style]}>
      {head ? (
        <Image source={{ uri: faceFor(head, size * PixelRatio.get()) }} style={StyleSheet.absoluteFill} accessibilityIgnoresInvertColors />
      ) : (
        <Txt style={{ fontFamily: fonts.display, fontSize: size * 0.4 }}>{handle.slice(0, 1).toUpperCase()}</Txt>
      )}
    </View>
  );
}

/** A gentle up-and-down bob (the crown over the leader). Still when Reduce Motion is on. */
export function Bob({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const reduce = useReducedMotion();
  const y = useSharedValue(0);
  useEffect(() => {
    if (reduce) return;
    y.set(withRepeat(withTiming(-6, { duration: 1100, easing: Easing.inOut(Easing.quad) }), -1, true));
  }, [reduce, y]);
  const st = useAnimatedStyle(() => ({ transform: [{ translateY: y.value }] }));
  return <Animated.View style={[st, style]}>{children}</Animated.View>;
}

export const Star = ({ size = 16, color = colors.white }: { size?: number; color?: string }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24">
    <Path fill={color} d="m12 2 3 6.6 7.2.8-5.4 4.8 1.6 7.1L12 17.6l-6.4 3.7 1.6-7.1L1.8 9.4 9 8.6Z" />
  </Svg>
);

/** Five stars, filled up to n. */
export const Stars = ({ n, size = 16 }: { n: number; size?: number }) => (
  <View style={{ flexDirection: "row", gap: 3 }} accessible accessibilityRole="image" accessibilityLabel={`${n} of 5 stars`}>
    {[1, 2, 3, 4, 5].map((i) => (
      <Star key={i} size={size} color={i <= Math.round(n) ? colors.white : "rgba(255,255,255,0.22)"} />
    ))}
  </View>
);

/** A row of small bars, one for each step, lit up to `on`. */
export const Steps = ({ of, on, tall = 7 }: { of: number; on: number; tall?: number }) => (
  <View style={{ flexDirection: "row", gap: of > 14 ? 3 : 5 }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
    {Array.from({ length: of }, (_, i) => (
      <View key={i} style={{ flex: 1, height: tall, borderRadius: tall / 2, backgroundColor: i < on ? colors.white : "rgba(255,255,255,0.18)" }} />
    ))}
  </View>
);

const s = StyleSheet.create({
  pill: { flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 13, height: 34, borderRadius: radius.pill, backgroundColor: "rgba(0,0,0,0.36)" },
  pillText: { fontFamily: fonts.bodyMedium, fontSize: 15 },
  infoHead: { flexDirection: "row", alignItems: "center", gap: 14, minHeight: 70, paddingVertical: 10 },
  infoBody: { position: "absolute", left: 0, right: 0, top: 0, paddingBottom: 18, paddingTop: 2, gap: 8 },
  pinned: { position: "absolute", left: 0, right: 0, bottom: 0, paddingHorizontal: 18, paddingTop: 50 },
});

export function openDirections(c: Club) {
  countClub("club_directions", c.slug);
  const ll = c.pin?.lat != null ? `${c.pin.lat},${c.pin.lng}` : encodeURIComponent(`${c.name} ${c.postcode ?? c.town ?? ""}`);
  Linking.openURL(Platform.OS === "ios" ? `maps://?daddr=${ll}` : `https://www.google.com/maps/dir/?api=1&destination=${ll}`).catch(() => {});
}

const Cap = (t: string) => t[0]!.toUpperCase() + t.slice(1);
const visits = (n: number) => `${inWords(n)} more ${n === 1 ? "visit" : "visits"}`;

/** Nobody has scanned this month yet. */
const FIRST = "Your first visit puts you on top";

/** What stands between this player and the Crown: "Five more visits to lead". */
export const crownChase = (me: NonNullable<CrownBoard["me"]>, empty: boolean) =>
  empty ? FIRST : me.holds ? "You hold the Crown" : me.rank && me.rank <= 10 ? `${Cap(visits(me.to_crown))} to lead` : `${Cap(visits(me.to_top))} to reach the top ten`;

/** The same with their place in front, for the card on the club page. */
export const crownNudge = (me: NonNullable<CrownBoard["me"]>, empty: boolean) =>
  me.holds ? "You hold the Crown. Stay ahead to keep it." : `${me.rank ? `You're ${nth(me.rank)}. ` : ""}${crownChase(me, empty)}.`;

/** "nine days left", counting the last day as one. */
export const daysLeftWords = (end: string, now = Date.now()) => {
  const d = Math.ceil((new Date(end).getTime() - now) / 86_400_000);
  return d <= 1 ? "last day" : `${inWords(d)} days left`;
};
