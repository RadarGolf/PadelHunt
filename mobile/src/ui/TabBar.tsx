import type { BottomTabBarProps } from "expo-router/tabs";
import { router } from "expo-router";
import { LinearGradient } from "expo-linear-gradient";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useEffect, useId, useState } from "react";
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from "react-native-reanimated";
import Svg, { Defs, RadialGradient, Rect, Stop } from "react-native-svg";
import { EASE, fade } from "@/ui/motion";
import { useAtClub } from "@/lib/where";
import { colors, fonts } from "@/theme";
import { PulseRing } from "./fx";
import { endFirstRun, LocationSheet, ScanHint, useFirstRun } from "./FirstRun";
import { FriendsIcon, MapIcon, MeIcon, QuestsIcon, ScanIcon } from "./icons";
import { tap } from "./kit";
import { Glass } from "./light";

const ICON = { map: MapIcon, quests: QuestsIcon, friends: FriendsIcon, me: MeIcon } as const;
const LABEL = { map: "Map", quests: "Quests", friends: "Friends", me: "Me" } as const;
type Name = keyof typeof ICON;
const ORDER: Name[] = ["map", "quests", "friends", "me"];
const SCAN = 70;
const LIT = 62;

/** The glow under the current tab. It slides across when you change tab. */
function TabLight({ index, width }: { index: number; width: number }) {
  const id = `tab${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  const reduce = useReducedMotion();
  const cell = (width - SCAN) / 4;
  const to = index * cell + (index > 1 ? SCAN : 0) + (cell - LIT) / 2;
  const x = useSharedValue(to);
  useEffect(() => {
    x.set(reduce ? to : withTiming(to, { duration: 450, easing: EASE }));
  }, [to, reduce, x]);
  const a = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));
  return (
    <Animated.View pointerEvents="none" style={[s.light, a]}>
      <Svg width={LIT} height={56}>
        <Defs>
          <RadialGradient id={id} gradientUnits="userSpaceOnUse" cx={LIT / 2} cy={62} fx={LIT / 2} fy={62} r={46}>
            <Stop offset="0" stopColor={colors.orangeHot} stopOpacity={0.95} />
            <Stop offset="0.6" stopColor={colors.red} stopOpacity={0.36} />
            <Stop offset="1" stopColor={colors.red} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Rect width={LIT} height={56} fill={`url(#${id})`} />
      </Svg>
    </Animated.View>
  );
}

export function TabBar({ state, navigateToTab, insets }: BottomTabBarProps) {
  const first = useFirstRun();
  const atClub = useAtClub();
  const current = state.routes[state.index]?.name;
  const onMap = current === "map";
  const [width, setWidth] = useState(0);

  const open = (name: Name) => {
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
    const active = current === name;
    return (
      <Pressable
        key={name}
        onPress={() => open(name)}
        accessibilityRole="tab"
        accessibilityLabel={LABEL[name]}
        accessibilityState={{ selected: active }}
        style={s.item}
      >
        <Icon color={active ? colors.white : INK} size={23} />
        <Text style={[s.label, { color: active ? colors.white : INK }]}>{LABEL[name]}</Text>
      </Pressable>
    );
  };

  const scanSpot = first === "hint" && onMap;
  return (
    <View pointerEvents="box-none" style={{ position: "absolute", left: 0, right: 0, bottom: 0 }}>
      {scanSpot ? <ScanHint /> : null}
      <LinearGradient colors={["rgba(5,4,4,0)", "rgba(5,4,4,0.85)"]} style={s.floor} pointerEvents="none" />
      <Glass radius={35} style={[s.dock, { marginBottom: Math.max(insets.bottom - 12, 12) }]}>
        <View style={s.row} onLayout={(e) => setWidth(e.nativeEvent.layout.width)} accessibilityRole="tablist">
          {width && current ? <TabLight index={Math.max(0, ORDER.indexOf(current as Name))} width={width} /> : null}
          {item("map")}
          {item("quests")}
          <Pressable onPress={scan} accessibilityRole="button" accessibilityLabel={atClub ? `Scan at ${atClub.name}` : "Scan a club"} style={({ pressed }) => [s.scanBtn, { transform: [{ scale: pressed ? 0.95 : 1 }] }]}>
            {atClub || scanSpot ? <PulseRing size={SCAN} /> : null}
            {atClub || scanSpot ? <PulseRing size={SCAN} delay={900} /> : null}
            <LinearGradient colors={["#FF8534", colors.orange, "#D44300"]} locations={[0, 0.62, 1]} style={s.scanFill}>
              <ScanIcon color={colors.black} size={30} />
            </LinearGradient>
          </Pressable>
          {item("friends")}
          {item("me")}
        </View>
        {atClub ? (
          <Animated.View entering={fade()} style={s.atClub} pointerEvents="none">
            <Text style={s.atClubText}>Scan here</Text>
          </Animated.View>
        ) : null}
      </Glass>
      {first === "location" && onMap ? <LocationSheet bottom={insets.bottom} /> : null}
    </View>
  );
}

const INK = "#CFC5BF";

const s = StyleSheet.create({
  floor: { position: "absolute", left: 0, right: 0, bottom: 0, height: 130 },
  dock: { marginHorizontal: 14, height: 70, paddingHorizontal: 8 },
  row: { flex: 1, flexDirection: "row", alignItems: "center" },
  light: { position: "absolute", left: 0, top: 7, width: LIT, height: 56, borderRadius: 28, overflow: "hidden" },
  item: { flex: 1, height: 70, alignItems: "center", justifyContent: "center", gap: 3 },
  label: { fontFamily: fonts.bodyMedium, fontSize: 12 },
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
