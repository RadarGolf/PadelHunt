import { LinearGradient } from "expo-linear-gradient";
import { router } from "expo-router";
import { useState, type ReactNode } from "react";
import { Image, Linking, Platform, Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withTiming, Easing } from "react-native-reanimated";
import { useEffect } from "react";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Path } from "react-native-svg";
import type { Club } from "@/lib/data";
import { initialsOf } from "@/ui/coin";
import { ChevronLeft, Close, CrownIcon } from "@/ui/icons";
import { Kicker, Txt, tap } from "@/ui/kit";
import { colors, fonts, radius } from "@/theme";

/** The Gold plan colour (not the gold coin a player bags). */
export const GOLD = colors.gold;

/** Back to the club page this screen belongs to (or close, for sheets). */
export function backToClub(slug: string) {
  if (router.canGoBack()) router.back();
  else router.replace({ pathname: "/club/[slug]", params: { slug } });
}

/**
 * The slim header every page under a club uses: back (or close), and a chip with the club's logo and name,
 * gold for Gold clubs. Tapping the chip goes back to the same club.
 */
export function ClubBar({
  slug,
  name,
  logo,
  gold,
  close,
  right,
}: {
  slug: string;
  name: string;
  logo?: string | null;
  gold?: boolean;
  close?: boolean;
  right?: ReactNode;
}) {
  const insets = useSafeAreaInsets();
  const ring = gold ? GOLD : colors.greyDim;
  return (
    <View style={[s.bar, { paddingTop: insets.top + 8 }]}>
      <Pressable
        onPress={() => backToClub(slug)}
        accessibilityRole="button"
        accessibilityLabel={close ? `Close, back to ${name}` : `Back to ${name}`}
        hitSlop={8}
        style={s.round}
      >
        {close ? <Close color={colors.white} size={20} /> : <ChevronLeft color={colors.white} size={22} />}
      </Pressable>
      <Pressable
        onPress={() => backToClub(slug)}
        accessibilityRole="button"
        accessibilityLabel={`${name} club page`}
        style={[s.clubChip, { borderColor: gold ? "rgba(242,193,78,0.45)" : colors.greyDark }]}
      >
        <ClubLogo name={name} uri={logo} size={28} ring={ring} />
        <Txt style={{ fontFamily: fonts.bodyBold, fontSize: 14 }} numberOfLines={1}>
          {name}
        </Txt>
      </Pressable>
      {right ? <View style={{ marginLeft: "auto" }}>{right}</View> : null}
    </View>
  );
}

/** The club's logo in a rounded square, or its initials when it has none. */
export function ClubLogo({ name, uri, size = 28, ring }: { name: string; uri?: string | null; size?: number; ring: string }) {
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size * 0.3,
        borderWidth: size > 40 ? 2.5 : 1.5,
        borderColor: ring,
        backgroundColor: uri ? colors.white : "#1A1A1A",
        alignItems: "center",
        justifyContent: "center",
        overflow: "hidden",
      }}
    >
      {uri ? (
        <Image source={{ uri }} style={{ width: "100%", height: "100%" }} resizeMode="contain" accessibilityIgnoresInvertColors />
      ) : (
        <Txt style={{ fontFamily: fonts.display, fontSize: size * 0.36, color: ring === colors.greyDim ? colors.grey : ring }}>
          {initialsOf(name)}
        </Txt>
      )}
    </View>
  );
}

/** A big page title under the ClubBar. */
export const PageTitle = ({ children }: { children: string }) => (
  <Txt accessibilityRole="header" style={{ fontFamily: fonts.display, fontSize: 30, paddingHorizontal: 20, marginTop: 14 }}>
    {children}
  </Txt>
);

/** Small info chip on the club header ("Open until 22:00", "6 courts"). */
export function InfoChip({ label, dot, gold, onPress, icon }: { label: string; dot?: string; gold?: boolean; onPress?: () => void; icon?: ReactNode }) {
  const body = (
    <View style={[s.chip, gold && { backgroundColor: "rgba(242,193,78,0.14)", borderColor: GOLD }]}>
      {dot ? <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: dot }} /> : null}
      {icon}
      <Txt style={{ fontFamily: gold ? fonts.bodyBold : fonts.bodyMedium, fontSize: 14, color: gold ? GOLD : colors.white }}>{label}</Txt>
    </View>
  );
  return onPress ? (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={() => { tap(); onPress(); }}>
      {body}
    </Pressable>
  ) : (
    body
  );
}

/** The Club Crown shortcut pill on a Gold club's header. */
export const CrownPill = ({ label, onPress }: { label: string; onPress: () => void }) => (
  <InfoChip label={label} gold onPress={onPress} icon={<CrownIcon size={15} color={GOLD} />} />
);

/** A section label like "ABOUT THE CLUB". */
export const Section = ({ children, right, color }: { children: string; right?: ReactNode; color?: string }) => (
  <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "baseline", marginTop: 6 }}>
    <Kicker style={color ? { color } : undefined}>{children}</Kicker>
    {right}
  </View>
);

const Chevron = ({ up, color }: { up?: boolean; color: string }) => (
  <Svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
    <Path d={up ? "M6 15l6-6 6 6" : "M6 9l6 6 6-6"} />
  </Svg>
);
export const ChevronRight = ({ color = colors.grey, size = 18 }: { color?: string; size?: number }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
    <Path d="M9 18l6-6-6-6" />
  </Svg>
);

/** One row of the Club info card: icon, title, a summary line, and either a dropdown body or an action on the right. */
export function InfoRow({
  icon,
  title,
  summary,
  summaryColor,
  children,
  right,
  first,
  accent,
}: {
  icon: ReactNode;
  title: string;
  summary?: ReactNode;
  summaryColor?: string;
  children?: ReactNode;
  right?: ReactNode;
  first?: boolean;
  accent: string;
}) {
  const [open, setOpen] = useState(false);
  const head = (
    <View style={s.infoHead}>
      <View style={[s.infoIcon, { backgroundColor: accent === GOLD ? "rgba(242,193,78,0.14)" : "rgba(232,80,2,0.14)" }]}>{icon}</View>
      <View style={{ flex: 1, gap: 2 }}>
        <Txt style={{ fontFamily: fonts.bodySemi, fontSize: 16 }}>{title}</Txt>
        {summary ? (
          <Txt v="small" style={summaryColor ? { color: summaryColor } : undefined} numberOfLines={1}>
            {summary}
          </Txt>
        ) : null}
      </View>
      {children ? <Chevron up={open} color={accent} /> : right}
    </View>
  );
  return (
    <View style={[!first && { borderTopWidth: 1, borderTopColor: colors.line }]}>
      {children ? (
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ expanded: open }}
          accessibilityLabel={title}
          onPress={() => {
            tap();
            setOpen((o) => !o);
          }}
        >
          {head}
        </Pressable>
      ) : (
        head
      )}
      {children && open ? <View style={{ paddingLeft: 68, paddingRight: 16, paddingBottom: 14, gap: 8 }}>{children}</View> : null}
    </View>
  );
}

/** A round icon button (contact links, directions). */
export function RoundButton({ label, onPress, children, size = 44 }: { label: string; onPress: () => void; children: ReactNode; size?: number }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={() => {
        tap();
        onPress();
      }}
      style={({ pressed }) => [s.roundBtn, { width: size, height: size, borderRadius: size / 2, opacity: pressed ? 0.7 : 1 }]}
    >
      {children}
    </Pressable>
  );
}

/** A tappable card row that opens another page (perk, photos, coin). */
export function LinkCard({ children, onPress, label, style, dashed }: { children: ReactNode; onPress: () => void; label: string; style?: StyleProp<ViewStyle>; dashed?: boolean }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={() => {
        tap();
        onPress();
      }}
      style={({ pressed }) => [s.card, dashed && { borderStyle: "dashed", borderColor: "rgba(232,80,2,0.5)" }, { opacity: pressed ? 0.85 : 1 }, style]}
    >
      {children}
      <ChevronRight />
    </Pressable>
  );
}

/** The bar pinned to the bottom of the club page and its sub-pages. */
export function PinnedBar({ children }: { children: ReactNode }) {
  const insets = useSafeAreaInsets();
  return (
    <View pointerEvents="box-none" style={[s.pinned, { paddingBottom: insets.bottom + 12 }]}>
      <LinearGradient colors={["rgba(0,0,0,0)", "rgba(0,0,0,0.92)", colors.black]} locations={[0, 0.35, 1]} style={StyleSheet.absoluteFill} pointerEvents="none" />
      <View style={{ flexDirection: "row", gap: 10, alignItems: "center" }}>{children}</View>
    </View>
  );
}

/** Gold "Book a court" face, for Gold clubs (Basic uses the normal orange Button). */
export function GoldButton({ label, onPress, style, icon }: { label: string; onPress: () => void; style?: StyleProp<ViewStyle>; icon?: ReactNode }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={() => {
        tap("medium");
        onPress();
      }}
      style={({ pressed }) => [{ height: 56, borderRadius: radius.md, overflow: "hidden", transform: [{ scale: pressed ? 0.97 : 1 }] }, s.goldGlow, style]}
    >
      <LinearGradient colors={["#FFE7A3", GOLD, "#C8901E"]} locations={[0, 0.5, 1]} style={StyleSheet.absoluteFill} />
      <View style={{ flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, paddingHorizontal: 18 }}>
        {icon}
        <Txt style={{ fontFamily: fonts.bodyBold, fontSize: 17, color: "#1D1404" }}>{label}</Txt>
      </View>
    </Pressable>
  );
}

/** A hunter's face in a circle and their username in a pill (Crown ranks 4 and down). Yours is orange. */
export function HunterPill({ handle, head, me }: { handle: string; head?: string | null; me?: boolean }) {
  return (
    <View style={[s.pill, me ? s.pillMe : s.pillOther]}>
      <View style={[s.face, { borderColor: me ? colors.black : colors.greyDim }]}>
        {head ? (
          <Image source={{ uri: head }} style={StyleSheet.absoluteFill} accessibilityIgnoresInvertColors />
        ) : (
          <Txt style={{ fontFamily: fonts.display, fontSize: 12, color: me ? colors.black : colors.white }}>{handle.slice(0, 1).toUpperCase()}</Txt>
        )}
      </View>
      <Txt style={{ fontFamily: fonts.bodyBold, fontSize: 14, color: me ? colors.black : colors.white }} numberOfLines={1}>
        {me ? `you · ${handle}` : handle}
      </Txt>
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

/** Five stars, filled up to n. */
export const Stars = ({ n, size = 14 }: { n: number; size?: number }) => (
  <Txt style={{ fontSize: size, color: GOLD, letterSpacing: 1 }} accessibilityLabel={`${n} of 5 stars`}>
    {"★".repeat(Math.round(n))}
    <Txt style={{ fontSize: size, color: colors.greyDark }}>{"★".repeat(5 - Math.round(n))}</Txt>
  </Txt>
);

const s = StyleSheet.create({
  bar: { paddingHorizontal: 16, paddingBottom: 6, flexDirection: "row", alignItems: "center", gap: 10, backgroundColor: colors.black },
  round: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: colors.greyDark,
    backgroundColor: "#111",
    alignItems: "center",
    justifyContent: "center",
  },
  clubChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingLeft: 4,
    paddingRight: 14,
    height: 36,
    borderRadius: radius.pill,
    backgroundColor: "#111",
    borderWidth: 1,
    maxWidth: 260,
  },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: radius.pill,
    backgroundColor: colors.panel2,
    borderWidth: 1,
    borderColor: colors.line,
  },
  infoHead: { flexDirection: "row", alignItems: "center", gap: 14, paddingHorizontal: 16, paddingVertical: 13, minHeight: 64 },
  infoIcon: { width: 38, height: 38, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  roundBtn: { borderWidth: 1, borderColor: colors.greyDark, backgroundColor: "#111", alignItems: "center", justifyContent: "center" },
  card: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    padding: 16,
    borderRadius: 20,
    backgroundColor: "#111",
    borderWidth: 1,
    borderColor: "#262626",
  },
  pinned: { position: "absolute", left: 0, right: 0, bottom: 0, paddingHorizontal: 20, paddingTop: 28 },
  goldGlow: { shadowColor: GOLD, shadowOpacity: 0.35, shadowRadius: 22, shadowOffset: { width: 0, height: 8 }, elevation: 8 },
  pill: { flexDirection: "row", alignItems: "center", gap: 8, paddingLeft: 3, paddingRight: 14, height: 36, borderRadius: radius.pill, maxWidth: 220 },
  pillMe: { backgroundColor: colors.orange, shadowColor: colors.orange, shadowOpacity: 0.5, shadowRadius: 12, shadowOffset: { width: 0, height: 0 } },
  pillOther: { backgroundColor: colors.black, borderWidth: 1, borderColor: colors.greyDim },
  face: { width: 30, height: 30, borderRadius: 15, borderWidth: 1.5, overflow: "hidden", backgroundColor: "#1C1C1C", alignItems: "center", justifyContent: "center" },
});

export function openDirections(c: Club) {
  const ll = c.pin?.lat != null ? `${c.pin.lat},${c.pin.lng}` : encodeURIComponent(`${c.name} ${c.postcode ?? c.town ?? ""}`);
  Linking.openURL(Platform.OS === "ios" ? `maps://?daddr=${ll}` : `https://www.google.com/maps/dir/?api=1&destination=${ll}`).catch(() => {});
}

export const crownNudge = (me: { rank: number | null; to_top: number; to_crown: number; holds: boolean }) =>
  me.holds ? "You hold the Crown. Stay ahead to keep it"
    : me.rank && me.rank <= 10 ? `${me.to_crown} ${me.to_crown === 1 ? "scan" : "scans"} to take the Crown`
      : `${me.to_top} ${me.to_top === 1 ? "scan" : "scans"} to the top 10`;

