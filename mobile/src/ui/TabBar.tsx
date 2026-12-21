import type { BottomTabBarProps } from "expo-router/tabs";
import { router } from "expo-router";
import { LinearGradient } from "expo-linear-gradient";
import { Pressable, StyleSheet, Text, View } from "react-native";
import Animated from "react-native-reanimated";
import { fade } from "@/ui/motion";
import { useAtClub } from "@/lib/where";
import { colors, fonts } from "@/theme";
import { PulseRing } from "./fx";
import { endFirstRun, LocationSheet, ScanHint, useFirstRun } from "./FirstRun";
import { FriendsIcon, MapIcon, MeIcon, QuestsIcon, ScanIcon } from "./icons";
import { tap } from "./kit";

const ICON = { map: MapIcon, quests: QuestsIcon, friends: FriendsIcon, me: MeIcon } as const;
const LABEL = { map: "Map", quests: "Quests", friends: "Friends", me: "Me" } as const;
type Name = keyof typeof ICON;

export function TabBar({ state, navigateToTab, insets }: BottomTabBarProps) {
  const first = useFirstRun();
  const atClub = useAtClub();
  const current = state.routes[state.index]?.name;
  const onMap = current === "map";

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
        <View style={s.iconWrap}>
          <Icon color={active ? colors.white : colors.grey} size={24} />
        </View>
        <Text style={[s.label, { color: active ? colors.white : colors.grey }]}>{LABEL[name]}</Text>
        <View style={[s.dot, { opacity: active ? 1 : 0 }]} />
      </Pressable>
    );
  };

  const scanSpot = first === "hint" && onMap;
  return (
    <View pointerEvents="box-none" style={{ position: "absolute", left: 0, right: 0, bottom: 0 }}>
      {scanSpot ? <ScanHint /> : null}
      <View style={[s.bar, { paddingBottom: Math.max(insets.bottom, 10) }]}>
        <LinearGradient
          colors={["rgba(0,0,0,0)", "rgba(0,0,0,0.92)", colors.black]}
          locations={[0, 0.35, 1]}
          style={[StyleSheet.absoluteFill, { top: -28 }]}
          pointerEvents="none"
        />
        <View style={s.row}>
          {item("map")}
          {item("quests")}
          <Pressable onPress={scan} accessibilityRole="button" accessibilityLabel={atClub ? `Scan at ${atClub.name}` : "Scan a club"} style={s.scanCell}>
            <View style={s.scanBtn}>
              {atClub || scanSpot ? <PulseRing size={68} /> : null}
              {atClub || scanSpot ? <PulseRing size={68} delay={900} /> : null}
              <LinearGradient colors={[colors.orangeHot, colors.red]} start={{ x: 0.2, y: 0 }} end={{ x: 0.8, y: 1 }} style={s.scanFill}>
                <ScanIcon color={colors.black} size={30} />
              </LinearGradient>
            </View>
            {atClub ? (
              <Animated.Text entering={fade()} style={s.atClub} numberOfLines={1}>
                SCAN HERE
              </Animated.Text>
            ) : null}
          </Pressable>
          {item("friends")}
          {item("me")}
        </View>
      </View>
      {first === "location" && onMap ? <LocationSheet bottom={insets.bottom} /> : null}
    </View>
  );
}

const s = StyleSheet.create({
  bar: { backgroundColor: "transparent", paddingTop: 6 },
  row: { flexDirection: "row", alignItems: "flex-end", justifyContent: "space-around", paddingHorizontal: 8 },
  item: { alignItems: "center", width: 64, gap: 2, paddingTop: 6 },
  iconWrap: { width: 52, height: 36, alignItems: "center", justifyContent: "center", borderRadius: 16 },
  label: { fontFamily: fonts.bodySemi, fontSize: 11 },
  dot: { width: 4, height: 4, borderRadius: 2, backgroundColor: colors.orange, marginTop: 2 },
  scanCell: { alignItems: "center", width: 84, marginTop: -30 },
  scanBtn: {
    width: 68,
    height: 68,
    borderRadius: 34,
    shadowColor: colors.orange,
    shadowOpacity: 0.6,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 6 },
    elevation: 10,
  },
  scanFill: {
    width: 68,
    height: 68,
    borderRadius: 34,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 2,
    borderColor: "rgba(255,255,255,0.25)",
  },
  atClub: { fontFamily: fonts.monoMedium, fontSize: 9, color: colors.orange, marginTop: 4, letterSpacing: 1, maxWidth: 110 },
});
