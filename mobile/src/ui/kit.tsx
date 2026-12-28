import * as Haptics from "expo-haptics";
import { LinearGradient } from "expo-linear-gradient";
import type { ReactNode } from "react";
import {
  ActivityIndicator,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type TextProps,
  type TextStyle,
  type ViewStyle,
} from "react-native";
import Svg, { Circle } from "react-native-svg";
import { colors, fonts, gradient, radius } from "@/theme";

/* ---------- type ---------- */

type Variant = "display" | "win" | "title" | "h2" | "body" | "small" | "kicker" | "mono";
const T: Record<Variant, TextStyle> = {
  display: { fontFamily: fonts.display, fontSize: 34, lineHeight: 37, letterSpacing: -1.2, color: colors.white },
  /** Wins and passes only. */
  win: { fontFamily: fonts.win, fontSize: 25, lineHeight: 32, letterSpacing: -1.2, textTransform: "uppercase", color: colors.white },
  title: { fontFamily: fonts.display, fontSize: 26, lineHeight: 30, letterSpacing: -0.8, color: colors.white },
  h2: { fontFamily: fonts.bodySemi, fontSize: 18, lineHeight: 23, letterSpacing: -0.3, color: colors.white },
  body: { fontFamily: fonts.body, fontSize: 16, lineHeight: 22, color: colors.white },
  small: { fontFamily: fonts.body, fontSize: 14, lineHeight: 19, color: colors.grey },
  kicker: { fontFamily: fonts.bodySemi, fontSize: 14, lineHeight: 19, color: colors.sand },
  mono: { fontFamily: fonts.bodyMedium, fontSize: 14, fontVariant: ["tabular-nums"], color: colors.grey },
};

/**
 * A size override without its own line height would keep the variant's (e.g. 22 for body), which
 * crops big text on Android. So a bigger or smaller font gets a line height to match.
 */
export function Txt({ v = "body", style, ...rest }: TextProps & { v?: Variant }) {
  const own = StyleSheet.flatten(style) ?? {};
  const merged = { ...T[v], ...own };
  if (own.fontSize && own.lineHeight == null && merged.fontSize) {
    const display = v === "display" || v === "title" || (own.fontFamily === fonts.display && merged.fontSize >= 20);
    merged.lineHeight = Math.ceil(merged.fontSize * (merged.fontFamily === fonts.win ? 1.3 : display ? 1.12 : 1.35));
  }
  return <Text {...rest} style={merged} />;
}

/** Small label above a section. */
export const Kicker = ({ children, style }: { children: ReactNode; style?: StyleProp<TextStyle> }) => (
  <Txt v="kicker" style={style}>
    {children}
  </Txt>
);

/* ---------- haptics ---------- */

export const tap = (kind: "light" | "medium" | "heavy" | "success" = "light") => {
  if (Platform.OS === "web") return;
  if (kind === "success") Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
  else
    Haptics.impactAsync(
      kind === "heavy"
        ? Haptics.ImpactFeedbackStyle.Heavy
        : kind === "medium"
          ? Haptics.ImpactFeedbackStyle.Medium
          : Haptics.ImpactFeedbackStyle.Light,
    ).catch(() => {});
};

/* ---------- buttons ---------- */

/**
 * Main buttons are plain white (design overhaul, Sam 21 Dec), so the orange is kept for light and for Scan.
 */

export function Button({
  label,
  onPress,
  kind = "primary",
  busy,
  disabled,
  icon,
  after,
  style,
  accessibilityHint,
}: {
  label: string;
  onPress?: () => void;
  kind?: "primary" | "secondary" | "ghost";
  busy?: boolean;
  disabled?: boolean;
  icon?: ReactNode;
  /** An icon after the words, such as the one for leaving the app. */
  after?: ReactNode;
  style?: StyleProp<ViewStyle>;
  accessibilityHint?: string;
}) {
  const off = disabled || busy;
  const inner = (
    <View style={s.btnInner}>
      {busy ? (
        <ActivityIndicator color={kind === "primary" ? colors.black : colors.white} />
      ) : (
        <>
          {icon}
          <Text
            style={[
              s.btnText,
              { color: kind === "primary" ? colors.black : kind === "ghost" ? colors.grey : colors.white },
            ]}
          >
            {label}
          </Text>
          {after}
        </>
      )}
    </View>
  );
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: !!off, busy: !!busy }}
      disabled={off}
      onPress={() => {
        tap(kind === "primary" ? "medium" : "light");
        onPress?.();
      }}
      style={({ pressed }) => [
        s.btn,
        kind === "primary" && { backgroundColor: pressed ? "#DCD6D2" : colors.white },
        kind === "secondary" && s.btnSecondary,
        { opacity: off ? 0.5 : 1, transform: [{ scale: pressed ? 0.97 : 1 }] },
        style,
      ]}
    >
      {inner}
    </Pressable>
  );
}

/* ---------- surfaces ---------- */

export function Panel({ children, style, glow }: { children: ReactNode; style?: StyleProp<ViewStyle>; glow?: boolean }) {
  return <View style={[s.panel, glow && s.panelGlow, style]}>{children}</View>;
}

export function Chip({ label, active, onPress }: { label: string; active?: boolean; onPress?: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: !!active }}
      onPress={() => {
        tap();
        onPress?.();
      }}
      style={[s.chip, active && s.chipOn]}
    >
      <Text style={[s.chipText, active && { color: colors.black }]}>{label}</Text>
    </Pressable>
  );
}

export function Bar({ value, height = 8, style }: { value: number; height?: number; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[{ height, borderRadius: height, backgroundColor: colors.greyDark, overflow: "hidden" }, style]}>
      <LinearGradient
        colors={gradient}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 0 }}
        style={{ width: `${Math.round(Math.max(0, Math.min(1, value)) * 100)}%`, height: "100%", borderRadius: height }}
      />
    </View>
  );
}

/** Small progress ring, like the quest rows. */
export function Ring({ value, size = 40, stroke = 4, label }: { value: number; size?: number; stroke?: number; label?: string }) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const v = Math.max(0, Math.min(1, value));
  return (
    <View style={{ width: size, height: size, alignItems: "center", justifyContent: "center" }}>
      <Svg width={size} height={size} style={StyleSheet.absoluteFill}>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={colors.greyDark} strokeWidth={stroke} fill="none" />
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke={v >= 1 ? colors.success : colors.orange}
          strokeWidth={stroke}
          fill="none"
          strokeDasharray={`${c * v} ${c}`}
          strokeLinecap="round"
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
      </Svg>
      {label ? <Text style={{ fontFamily: fonts.bodySemi, fontSize: 11, color: colors.white }}>{label}</Text> : null}
    </View>
  );
}

export function Empty({ title, body, children }: { title: string; body?: string; children?: ReactNode }) {
  return (
    <View style={{ alignItems: "center", gap: 8, paddingVertical: 28, paddingHorizontal: 20 }}>
      <Txt v="h2" style={{ textAlign: "center" }}>
        {title}
      </Txt>
      {body ? (
        <Txt v="small" style={{ textAlign: "center" }}>
          {body}
        </Txt>
      ) : null}
      {children}
    </View>
  );
}

export function Loading() {
  return (
    <View style={{ padding: 40, alignItems: "center" }}>
      <ActivityIndicator color={colors.orange} />
    </View>
  );
}

export function ErrorNote({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <Panel style={{ gap: 10, backgroundColor: "#2A0D0A" }}>
      <Txt v="h2">Couldn&apos;t load this</Txt>
      <Txt v="small">{message}</Txt>
      {onRetry ? <Button kind="secondary" label="Try again" onPress={onRetry} /> : null}
    </Panel>
  );
}

const s = StyleSheet.create({
  btn: {
    height: 56,
    borderRadius: radius.md,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 22,
    overflow: "visible",
  },
  btnSecondary: { backgroundColor: "#2F2825" },
  btnInner: { flexDirection: "row", alignItems: "center", gap: 10 },
  btnText: { fontFamily: fonts.bodySemi, fontSize: 17, letterSpacing: -0.2 },
  panel: {
    backgroundColor: colors.panel,
    borderRadius: radius.lg,
    padding: 18,
  },
  panelGlow: { backgroundColor: "#2A120A" },
  chip: {
    paddingHorizontal: 14,
    height: 40,
    borderRadius: radius.pill,
    backgroundColor: "rgba(38,31,28,0.94)",
    justifyContent: "center",
  },
  chipOn: { backgroundColor: colors.white },
  chipText: { fontFamily: fonts.bodySemi, fontSize: 14, color: colors.white },
});
