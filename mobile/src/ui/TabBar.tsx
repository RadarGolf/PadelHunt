import type { BottomTabBarProps } from "expo-router/tabs";
import { router } from "expo-router";
import { LinearGradient } from "expo-linear-gradient";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useEffect, useId, useState } from "react";
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from "react-native-reanimated";
import Svg, { Defs, RadialGradient, Rect, Stop } from "react-native-svg";
import { EASE, fade } from "@/ui/motion";
import { useAuth } from "@/lib/auth";
import { checkRequests, useRequests } from "@/lib/requests";
import { useAtClub } from "@/lib/where";
import { colors, fonts } from "@/theme";
import { PulseRing } from "./fx";
import { endFirstRun, LocationSheet, ScanHint, useFirstRun } from "./FirstRun";
import { HomeIcon, MapIcon, MeIcon, QuestsIcon, ScanIcon, TrophyIcon } from "./icons";
import { tap } from "./kit";
import { Glass } from "./light";
import { useTyping } from "./typing";

const ICON = { home: HomeIcon, quests: QuestsIcon, compete: TrophyIcon, me: MeIcon } as const;
const LABEL = { home: "Home", quests: "Quests", compete: "Compete", me: "Me" } as const;
type Name = keyof typeof ICON;
const ORDER: Name[] = ["home", "quests", "compete", "me"];
/** Pages with no button of their own light the one they belong to. */
const UNDER: Record<string, Name> = { calendar: "home", courts: "home", "whats-on": "home", crew: "compete", "crew-clubs": "compete", shop: "me" };
/** "Compete" is the longest word, so its button is a little wider than the others. */
const WIDE = 1.25;
const SCAN = 66;
const LIT = 58;
/** The round map button, and the gap between it and the bar. */
const MAP = 70;
const GAP = 8;
const SIDE = 14;

/** The glow under whichever button you're on. */
function Glow({ size }: { size: number }) {
  const id = `tab${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  return (
    <Svg width={size} height={size - 2}>
      <Defs>
        <RadialGradient id={id} gradientUnits="userSpaceOnUse" cx={size / 2} cy={size} fx={size / 2} fy={size} r={size * 0.75}>
          <Stop offset="0" stopColor={colors.orangeHot} stopOpacity={0.95} />
          <Stop offset="0.6" stopColor={colors.red} stopOpacity={0.36} />
          <Stop offset="1" stopColor={colors.red} stopOpacity={0} />
        </RadialGradient>
      </Defs>
      <Rect width={size} height={size} fill={`url(#${id})`} />
    </Svg>
  );
}

/** The glow under the current tab. It slides across when you change tab, and goes out on the map. */
function TabLight({ index, width }: { index: number; width: number }) {
  const reduce = useReducedMotion();
  const cell = (width - SCAN) / (3 + WIDE);
  const on = index >= 0;
  const i = Math.max(0, index);
  const to = i * cell + (i > 1 ? SCAN : 0) + (i > 2 ? cell * (WIDE - 1) : 0) + (cell * (i === 2 ? WIDE : 1) - LIT) / 2;
  const x = useSharedValue(to);
  const lit = useSharedValue(on ? 1 : 0);
  useEffect(() => {
    // Coming back from the map the glow fades in where it belongs, rather than sliding in from the left.
    if (on) x.set(reduce || lit.get() === 0 ? to : withTiming(to, { duration: 450, easing: EASE }));
    lit.set(reduce ? Number(on) : withTiming(on ? 1 : 0, { duration: 300, easing: EASE }));
  }, [to, on, reduce, x, lit]);
  const a = useAnimatedStyle(() => ({ opacity: lit.value, transform: [{ translateX: x.value }] }));
  return (
    <Animated.View pointerEvents="none" style={[s.light, a]}>
      <Glow size={LIT} />
    </Animated.View>
  );
}

export function TabBar({ state, navigateToTab, insets }: BottomTabBarProps) {
  const first = useFirstRun();
  const atClub = useAtClub();
  const current = state.routes[state.index]?.name;
  const onMap = current === "map";
  const shown = current ? (UNDER[current] ?? current) : undefined;
  const [width, setWidth] = useState(0);
  // The dot on Me: friend requests waiting. Asked again each time you change tab.
  const signedIn = !!useAuth().session;
  const requests = useRequests();
  useEffect(() => checkRequests(signedIn), [signedIn, current]);

  const open = (name: Name | "map") => {
    const route = state.routes.find((r) => r.name === name);
    if (!route) return;
    tap();
    navigateToTab(route.key);
  };
  const scan = () => {
    tap("medium");
    if (first === "hint") endFirstRun();
    router.push("/scan");
  };

  const item = (name: Name) => {
    const Icon = ICON[name];
    const active = shown === name;
    const dot = name === "me" && requests > 0;
    return (
      <Pressable
        key={name}
        onPress={() => open(name)}
        accessibilityRole="tab"
        accessibilityLabel={dot ? `${LABEL[name]}, ${requests} friend ${requests === 1 ? "request" : "requests"}` : LABEL[name]}
        accessibilityState={{ selected: active }}
        style={[s.item, name === "compete" && { flex: WIDE }]}
      >
        <View>
          <Icon color={active ? colors.white : INK} size={23} />
          {dot ? <View style={s.dot} /> : null}
        </View>
        <Text style={[s.label, { color: active ? colors.white : INK }]} numberOfLines={1}>{LABEL[name]}</Text>
      </Pressable>
    );
  };

  const typing = useTyping();
  if (typing && onMap) return null;

  const scanSpot = first === "hint" && onMap;
  return (
    <View pointerEvents="box-none" style={{ position: "absolute", left: 0, right: 0, bottom: 0 }}>
      {scanSpot ? (
        // Centred over Scan, which sits left of the middle beside the map button.
        <View pointerEvents="box-none" style={{ paddingLeft: SIDE, paddingRight: SIDE + MAP + GAP }}>
          <ScanHint />
        </View>
      ) : null}
      <LinearGradient colors={["rgba(5,4,4,0)", "rgba(5,4,4,0.85)"]} style={s.floor} pointerEvents="none" />
      <View pointerEvents="box-none" style={[s.bar, { marginBottom: Math.max(insets.bottom - 12, 12) }]}>
        <Glass radius={35} style={s.dock}>
          <View style={s.row} onLayout={(e) => setWidth(e.nativeEvent.layout.width)} accessibilityRole="tablist">
            {width && current ? <TabLight index={ORDER.indexOf(shown as Name)} width={width} /> : null}
            {item("home")}
            {item("quests")}
            <Pressable onPress={scan} accessibilityRole="button" accessibilityLabel={atClub ? `Scan at ${atClub.name}` : "Scan a club"} style={({ pressed }) => [s.scanBtn, { transform: [{ scale: pressed ? 0.95 : 1 }] }]}>
              {atClub || scanSpot ? <PulseRing size={SCAN} /> : null}
              {atClub || scanSpot ? <PulseRing size={SCAN} delay={900} /> : null}
              <LinearGradient colors={["#FF8534", colors.orange, "#D44300"]} locations={[0, 0.62, 1]} style={s.scanFill}>
                <ScanIcon color={colors.black} size={30} />
              </LinearGradient>
            </Pressable>
            {item("compete")}
            {item("me")}
          </View>
          {atClub ? (
            <Animated.View entering={fade()} style={s.atClub} pointerEvents="none">
              <Text style={s.atClubText}>Scan here</Text>
            </Animated.View>
          ) : null}
        </Glass>
        <Pressable
          onPress={() => open("map")}
          accessibilityRole="tab"
          accessibilityLabel="Map"
          accessibilityState={{ selected: onMap }}
          style={({ pressed }) => ({ transform: [{ scale: pressed ? 0.95 : 1 }] })}
        >
          <Glass radius={MAP / 2} style={s.map}>
            {onMap ? (
              <Animated.View entering={fade(0, 300)} style={s.mapLight} pointerEvents="none">
                <Glow size={MAP - 8} />
              </Animated.View>
            ) : null}
            <MapIcon color={onMap ? colors.white : INK} size={27} />
          </Glass>
        </Pressable>
      </View>
      <LocationSheet open={first === "location" && onMap} />
    </View>
  );
}

const INK = "#CFC5BF";

const s = StyleSheet.create({
  floor: { position: "absolute", left: 0, right: 0, bottom: 0, height: 130 },
  bar: { flexDirection: "row", gap: GAP, marginHorizontal: SIDE },
  dock: { flex: 1, height: 70, paddingHorizontal: 6 },
  map: { width: MAP, height: MAP, alignItems: "center", justifyContent: "center" },
  mapLight: { position: "absolute", left: 4, top: 4, width: MAP - 8, height: MAP - 8, borderRadius: MAP / 2, overflow: "hidden" },
  row: { flex: 1, flexDirection: "row", alignItems: "center" },
  light: { position: "absolute", left: 0, top: 7, width: LIT, height: 56, borderRadius: 28, overflow: "hidden" },
  item: { flex: 1, height: 70, alignItems: "center", justifyContent: "center", gap: 3 },
  label: { fontFamily: fonts.bodyMedium, fontSize: 12 },
  dot: { position: "absolute", top: -3, right: -5, width: 10, height: 10, borderRadius: 5, backgroundColor: colors.orangeHot },
  scanBtn: {
    width: SCAN,
    height: SCAN,
    borderRadius: SCAN / 2,
    marginTop: -34,
    shadowColor: colors.orange,
    shadowOpacity: 0.45,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 6 },
    elevation: 10,
  },
  scanFill: { width: SCAN, height: SCAN, borderRadius: SCAN / 2, alignItems: "center", justifyContent: "center" },
  atClub: { position: "absolute", left: 0, right: 0, bottom: 5, alignItems: "center" },
  atClubText: { fontFamily: fonts.bodySemi, fontSize: 12, color: colors.white },
});
