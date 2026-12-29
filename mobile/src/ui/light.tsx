import { BlurView } from "expo-blur";
import { LinearGradient } from "expo-linear-gradient";
import { useId, type ReactNode } from "react";
import { Image, Platform, StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import Svg, { Defs, RadialGradient, Rect, Stop } from "react-native-svg";
import { colors } from "@/theme";

/** Fine film grain, tiled. Goes over glows and gradients so they never band. */
export function Grain({ opacity = 0.09, style }: { opacity?: number; style?: StyleProp<ViewStyle> }) {
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { overflow: "hidden", opacity }, style]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Image source={require("../../assets/grain.png")} resizeMode="repeat" style={{ width: "100%", height: "100%" }} alt="" />
    </View>
  );
}

const W = 760;
const H = 480;

/**
 * Ember: the one light of the app, falling from the top edge of a screen (Sam, 21 Dec).
 * Put it first inside the screen, before the scrolling content. `shift` slides it sideways, so
 * each tab is lit from a slightly different place.
 */
export function Ember({ shift = 0, strength = 1 }: { shift?: number; strength?: number }) {
  const id = `ember${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  return (
    <View pointerEvents="none" style={s.ember} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Svg width={W} height={H} style={{ position: "absolute", top: 0, left: "50%", marginLeft: -W / 2 + shift }}>
        <Defs>
          <RadialGradient id={id} gradientUnits="userSpaceOnUse" cx={W / 2} cy={0} fx={W / 2} fy={0} r={W / 2}>
            <Stop offset="0" stopColor="#F16001" stopOpacity={0.62 * strength} />
            <Stop offset="0.22" stopColor="#D93401" stopOpacity={0.47 * strength} />
            <Stop offset="0.42" stopColor="#C10801" stopOpacity={0.32 * strength} />
            <Stop offset="0.6" stopColor="#8A0601" stopOpacity={0.13 * strength} />
            <Stop offset="0.8" stopColor="#5A0401" stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Rect width={W} height={H} fill={`url(#${id})`} />
      </Svg>
      <Grain />
      <LinearGradient colors={["rgba(5,4,4,0)", colors.black]} locations={[0.3, 1]} style={StyleSheet.absoluteFill} />
    </View>
  );
}

/** A round light behind one thing, such as your hunter. Wider than it needs to be, so it never shows an edge. */
export function Halo({ width, height, tone, style }: { width: number; height: number; /** Another colour, hot to dark: a Crew's banner. */ tone?: readonly [string, string, string]; style?: StyleProp<ViewStyle> }) {
  const id = `halo${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  return (
    <View pointerEvents="none" style={[{ position: "absolute", width, height }, style]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Svg width={width} height={height} viewBox="0 0 100 100" preserveAspectRatio="none">
        <Defs>
          <RadialGradient id={id} cx="50%" cy="50%" r="50%">
            <Stop offset="0" stopColor={tone?.[0] ?? "#FFA057"} stopOpacity={0.78} />
            <Stop offset="0.28" stopColor={tone?.[0] ?? "#F16001"} stopOpacity={0.6} />
            <Stop offset="0.58" stopColor={tone?.[1] ?? "#C10801"} stopOpacity={0.27} />
            <Stop offset="1" stopColor={tone?.[2] ?? "#5A0401"} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Rect width={100} height={100} fill={`url(#${id})`} />
      </Svg>
      <Grain opacity={0.05} />
    </View>
  );
}

/** A soft pool of one colour behind a row of things: how a shelf of coins is lit in its own metal. */
export function Pool({ colour, strength, width, height, style }: { colour: string; strength: number; width: number; height: number; style?: StyleProp<ViewStyle> }) {
  const id = `pool${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  return (
    <View pointerEvents="none" style={[{ position: "absolute", width, height }, style]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Svg width={width} height={height} viewBox="0 0 100 100" preserveAspectRatio="none">
        <Defs>
          <RadialGradient id={id} cx="50%" cy="50%" r="50%">
            <Stop offset="0" stopColor={colour} stopOpacity={strength} />
            <Stop offset="0.5" stopColor={colour} stopOpacity={strength * 0.42} />
            <Stop offset="1" stopColor={colour} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Rect width={100} height={100} fill={`url(#${id})`} />
      </Svg>
    </View>
  );
}

/** A whole screen lit from behind one thing: your hunter in the welcome. `low` is the same light turned down, for typing over. */
export function Blaze({ low }: { low?: boolean }) {
  const id = `blaze${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: "#070404" }]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Svg width="100%" height="100%" viewBox="0 0 57.5 100" preserveAspectRatio="none" opacity={low ? 0.5 : 1}>
        <Defs>
          <RadialGradient id={id} gradientUnits="userSpaceOnUse" cx={28.75} cy={low ? 0 : 36} fx={28.75} fy={low ? 0 : 36} r={46}>
            <Stop offset="0" stopColor="#FFB070" />
            <Stop offset="0.24" stopColor="#F16001" />
            <Stop offset="0.58" stopColor="#8F1503" />
            <Stop offset="0.92" stopColor="#070404" />
          </RadialGradient>
        </Defs>
        <Rect width={57.5} height={100} fill={`url(#${id})`} />
      </Svg>
      <Grain opacity={0.04} />
    </View>
  );
}

/** A browser paints the glass over icons and fields inside it unless it's told not to. Phones don't. */
const ON_WEB = Platform.OS === "web";

/**
 * Dark glass. Real blur on iPhone; on Android, where blurring a moving list costs too much, the
 * same shape in a near-solid warm dark.
 */
export function Glass({ radius, style, children }: { radius: number; style?: StyleProp<ViewStyle>; children?: ReactNode }) {
  return (
    <View style={[{ borderRadius: radius }, ON_WEB && { zIndex: 0 }, style]}>
      <View style={[StyleSheet.absoluteFill, { borderRadius: radius, overflow: "hidden" }, ON_WEB && { zIndex: -1 }]} pointerEvents="none">
        {Platform.OS === "android" ? null : <BlurView tint="dark" intensity={45} style={StyleSheet.absoluteFill} />}
        <View style={[StyleSheet.absoluteFill, { backgroundColor: Platform.OS === "android" ? "rgba(34,26,23,0.96)" : "rgba(30,22,19,0.55)" }]} />
        <View style={[StyleSheet.absoluteFill, { borderRadius: radius, borderWidth: 1, borderColor: "rgba(255,255,255,0.1)" }]} />
      </View>
      {children}
    </View>
  );
}

/** Ribbed glass lit from one corner: what stands in for a photo when a club has none. */
const RIBS = 22;
const RIB_COLOURS = Array.from({ length: RIBS * 2 }, (_, i) => (i % 2 ? "rgba(0,0,0,0)" : "rgba(0,0,0,0.55)")) as [string, string, ...string[]];
const RIB_STOPS = Array.from({ length: RIBS * 2 }, (_, i) => (Math.floor(i / 2) + (i % 2 ? 0.999 : 0)) / RIBS) as [number, number, ...number[]];
export function Ribbed() {
  return (
    <View style={[StyleSheet.absoluteFill, { overflow: "hidden" }]} pointerEvents="none">
      <LinearGradient colors={["#1A1210", "#5A1405", "#C24A0C"]} locations={[0.2, 0.62, 1]} start={{ x: 0.7, y: 0 }} end={{ x: 0.3, y: 1 }} style={StyleSheet.absoluteFill} />
      <LinearGradient colors={RIB_COLOURS} locations={RIB_STOPS} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={StyleSheet.absoluteFill} />
      <Grain />
    </View>
  );
}

const s = StyleSheet.create({
  ember: { position: "absolute", left: 0, right: 0, top: 0, height: H, overflow: "hidden" },
});

/** A hot light behind the top of a page, for tables and results. `at` is how far down its middle sits, from 0 to 1 of `height`. */
export function Heat({ height, at = 0.3 }: { height: number; at?: number }) {
  const id = `heat${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  return (
    <View pointerEvents="none" style={{ position: "absolute", left: 0, right: 0, top: 0, height }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Svg width="100%" height="100%" viewBox="0 0 100 100" preserveAspectRatio="none">
        <Defs>
          <RadialGradient id={id} gradientUnits="userSpaceOnUse" cx={50} cy={at * 100} fx={50} fy={at * 100} r={82}>
            <Stop offset="0" stopColor="#F16001" />
            <Stop offset="0.3" stopColor="#D23501" />
            <Stop offset="0.62" stopColor="#8F0A01" />
            <Stop offset="1" stopColor="#2A0300" />
          </RadialGradient>
        </Defs>
        <Rect width={100} height={100} fill={`url(#${id})`} />
      </Svg>
      <Grain opacity={0.05} />
      <LinearGradient colors={["rgba(5,4,4,0)", "rgba(5,4,4,0.55)", colors.black]} locations={[0.42, 0.74, 1]} style={StyleSheet.absoluteFill} />
    </View>
  );
}
