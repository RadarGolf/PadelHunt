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

type Variant = "display" | "title" | "h2" | "body" | "small" | "kicker" | "mono";
const T: Record<Variant, TextStyle> = {
  display: { fontFamily: fonts.display, fontSize: 34, lineHeight: 40, color: colors.white },
  title: { fontFamily: fonts.display, fontSize: 26, lineHeight: 32, color: colors.white },
  h2: { fontFamily: fonts.bodyBold, fontSize: 18, lineHeight: 23, color: colors.white },
  body: { fontFamily: fonts.body, fontSize: 16, lineHeight: 22, color: colors.white },
  small: { fontFamily: fonts.body, fontSize: 13, lineHeight: 18, color: colors.grey },
  kicker: { fontFamily: fonts.monoMedium, fontSize: 11, letterSpacing: 1.6, color: colors.orange },
  mono: { fontFamily: fonts.mono, fontSize: 13, color: colors.grey },
};

/**
 * A size override without its own line height would keep the variant's (e.g. 22 for body), which
 * crops big text on Android. So a bigger or smaller font gets a line height to match.
 */
export function Txt({ v = "body", style, ...rest }: TextProps & { v?: Variant }) {
  const own = StyleSheet.flatten(style) ?? {};
  const merged = { ...T[v], ...own };
  if (own.fontSize && own.lineHeight == null && merged.fontSize) {
    const display = merged.fontFamily === fonts.display;
    merged.lineHeight = Math.ceil(merged.fontSize * (display ? 1.22 : 1.35));
  }
  return <Text {...rest} style={merged} />;
}

/** Small mono label above a section, spaced out like the wireframes. */
export const Kicker = ({ children, style }: { children: ReactNode; style?: StyleProp<TextStyle> }) => (
  <Txt v="kicker" style={style}>
    {typeof children === "string" ? children.toUpperCase() : children}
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
 * Primary button face, option B "Soft glow" (Sam, 7 Dec): a smooth fade from a slightly brighter
 * top edge into brand orange, no hard highlight line. Pressed goes a shade darker.
 */
const BTN_FACE = ["#F26A12", colors.orange, "#D94A02"] as const;
const BTN_PRESSED = ["#D94A02", "#C94500"] as const;

export function Button({
  label,
  onPress,
  kind = "primary",
  busy,
  disabled,
  icon,
  style,
  accessibilityHint,
}: {
  label: string;
  onPress?: () => void;
  kind?: "primary" | "secondary" | "ghost";
  busy?: boolean;
  disabled?: boolean;
  icon?: ReactNode;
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
        kind === "primary" && (pressed ? s.btnGlowPressed : s.btnGlow),
        kind === "secondary" && s.btnSecondary,
        { opacity: off ? 0.5 : 1, transform: [{ scale: pressed ? 0.97 : 1 }] },
        style,
      ]}
    >
      {({ pressed }) => (
        <>
          {kind === "primary" ? (
            <LinearGradient
              colors={pressed ? BTN_PRESSED : BTN_FACE}
              locations={pressed ? undefined : [0, 0.55, 1]}
              style={[StyleSheet.absoluteFill, { borderRadius: radius.md }]}
            />
          ) : null}
          {inner}
        </>
      )}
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
      {label ? <Text style={{ fontFamily: fonts.monoMedium, fontSize: 10, color: colors.white }}>{label}</Text> : null}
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
    <Panel style={{ gap: 10, borderColor: "rgba(193,8,1,0.5)" }}>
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
  btnGlow: {
    shadowColor: colors.orange,
    shadowOpacity: 0.38,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 10 },
    elevation: 8,
  },
  btnGlowPressed: {
    shadowColor: colors.orange,
    shadowOpacity: 0.3,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 4,
  },
  btnSecondary: { backgroundColor: colors.panel2, borderWidth: 1, borderColor: "rgba(249,249,249,0.14)" },
  btnInner: { flexDirection: "row", alignItems: "center", gap: 10 },
  btnText: { fontFamily: fonts.bodyBold, fontSize: 17, letterSpacing: 0.2 },
  panel: {
    backgroundColor: colors.panel,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.line,
    padding: 16,
  },
  panelGlow: { borderColor: "rgba(232,80,2,0.45)", shadowColor: colors.orange, shadowOpacity: 0.25, shadowRadius: 20 },
  chip: {
    paddingHorizontal: 14,
    height: 36,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: "rgba(249,249,249,0.16)",
    backgroundColor: "rgba(14,14,14,0.92)",
    justifyContent: "center",
  },
  chipOn: { backgroundColor: colors.orange, borderColor: colors.orange },
  chipText: { fontFamily: fonts.bodySemi, fontSize: 14, color: colors.white },
});
