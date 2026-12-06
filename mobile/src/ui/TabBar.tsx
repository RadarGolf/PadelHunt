import type { BottomTabBarProps } from "expo-router/tabs";
import { router } from "expo-router";
import { LinearGradient } from "expo-linear-gradient";
import { Pressable, StyleSheet, Text, View } from "react-native";
import Animated, { FadeIn, FadeInDown, FadeOut } from "react-native-reanimated";
import { setPrefs } from "@/lib/prefs";
import { tour, TOUR_STOPS, useTour } from "@/lib/tour";
import { useAtClub } from "@/lib/where";
import { colors, fonts, radius } from "@/theme";
import { PulseRing, useBob } from "./fx";
import { FriendsIcon, MapIcon, MeIcon, QuestsIcon, ScanIcon } from "./icons";
import { tap } from "./kit";

const ICON = { map: MapIcon, quests: QuestsIcon, friends: FriendsIcon, me: MeIcon } as const;
const LABEL = { map: "Map", quests: "Quests", friends: "Friends", me: "Me" } as const;
type Name = keyof typeof ICON;

export function TabBar({ state, navigateToTab, insets }: BottomTabBarProps) {
  const t = useTour();
  const atClub = useAtClub();
  const stop = t.active ? TOUR_STOPS[t.step] : null;
  const current = state.routes[state.index]?.name;
  const bob = useBob(4, 1600);

  const open = (name: Name) => {
    const route = state.routes.find((r) => r.name === name);
    if (!route) return;
    tap();
    navigateToTab(route.key);
    tour.visited(name);
  };
  const scan = () => {
    tap("medium");
    if (tour.visited("scan") === "done") {
      router.push("/tour-done");
      return;
    }
    router.push("/scan");
  };

  const item = (name: Name) => {
    const Icon = ICON[name];
    const active = current === name;
    const spot = stop?.tab === name;
    return (
      <Pressable
        key={name}
        onPress={() => open(name)}
        accessibilityRole="tab"
        accessibilityLabel={LABEL[name]}
        accessibilityState={{ selected: active }}
        style={s.item}
      >
        <View style={[s.iconWrap, spot && s.spot]}>
          {spot ? <PulseRing size={52} /> : null}
          <Icon color={active || spot ? colors.white : colors.grey} size={24} />
        </View>
        <Text style={[s.label, { color: active ? colors.white : colors.grey }]}>{LABEL[name]}</Text>
        <View style={[s.dot, { opacity: active ? 1 : 0 }]} />
      </Pressable>
    );
  };

  const scanSpot = stop?.tab === "scan";
  return (
    <View pointerEvents="box-none" style={{ position: "absolute", left: 0, right: 0, bottom: 0 }}>
      {stop ? (
        <>
          {/* Dims the screen behind the tip. Touches pass through: people can still look around. */}
          <Animated.View
            entering={FadeIn}
            exiting={FadeOut}
            pointerEvents="none"
            style={[s.dim, { bottom: 0, height: 2000 }]}
          />
          <Animated.View key={t.step} entering={FadeInDown.springify().damping(16)} style={s.tipWrap} pointerEvents="box-none">
            <View style={s.tip}>
              <Animated.View style={[s.ball, bob]} />
              <View style={{ flex: 1, gap: 4 }}>
                <Text style={s.tipKicker}>ROOKIE HUNT · {t.step + 2} OF 5</Text>
                <Text style={s.tipText}>{stop.tip}</Text>
              </View>
            </View>
            <Pressable
              onPress={() => {
                tour.stop();
                setPrefs({ tourDone: true });
              }} accessibilityRole="button" hitSlop={12} style={{ alignSelf: "center", marginTop: 8 }}>
              <Text style={s.skip}>Skip the tour</Text>
            </Pressable>
          </Animated.View>
        </>
      ) : null}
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
              <Animated.Text entering={FadeIn} style={s.atClub} numberOfLines={1}>
                AT {atClub.name.toUpperCase()}
              </Animated.Text>
            ) : null}
          </Pressable>
          {item("friends")}
          {item("me")}
        </View>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  bar: { backgroundColor: "transparent", paddingTop: 6 },
  row: { flexDirection: "row", alignItems: "flex-end", justifyContent: "space-around", paddingHorizontal: 8 },
  item: { alignItems: "center", width: 64, gap: 2, paddingTop: 6 },
  iconWrap: { width: 52, height: 36, alignItems: "center", justifyContent: "center", borderRadius: 16 },
  spot: { backgroundColor: "rgba(232,80,2,0.22)", width: 52, height: 52, borderRadius: 26, marginTop: -14, borderWidth: 1.5, borderColor: colors.orange },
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
  dim: { position: "absolute", left: 0, right: 0, backgroundColor: "rgba(0,0,0,0.62)" },
  tipWrap: { paddingHorizontal: 16, marginBottom: 14 },
  tip: {
    flexDirection: "row",
    gap: 12,
    alignItems: "center",
    backgroundColor: colors.panel2,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: "rgba(232,80,2,0.5)",
    padding: 16,
    shadowColor: colors.orange,
    shadowOpacity: 0.3,
    shadowRadius: 22,
  },
  ball: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: colors.orange,
    borderWidth: 2,
    borderColor: colors.sand,
  },
  tipKicker: { fontFamily: fonts.monoMedium, fontSize: 10, letterSpacing: 1.6, color: colors.orange },
  tipText: { fontFamily: fonts.bodySemi, fontSize: 16, lineHeight: 21, color: colors.white },
  skip: { fontFamily: fonts.bodySemi, fontSize: 14, color: colors.white, backgroundColor: colors.panel2, borderWidth: 1, borderColor: colors.greyDark, borderRadius: 18, overflow: "hidden", paddingHorizontal: 16, paddingVertical: 7 },
});
