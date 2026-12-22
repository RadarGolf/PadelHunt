import { router } from "expo-router";
import { useId } from "react";
import { ScrollView, StyleSheet, View, useWindowDimensions } from "react-native";
import Animated from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Defs, RadialGradient, Rect, Stop } from "react-native-svg";
import { boostNow, getBoosts, getProMultiplier, getScanXp, useLoad, type Club } from "@/lib/data";
import { daysLeftWords, openDirections } from "@/ui/club";
import { ClubPage, useTopRoom } from "@/ui/club-page";
import { INK } from "@/ui/flood";
import { Button, ErrorNote, Loading, Txt } from "@/ui/kit";
import { Grain } from "@/ui/light";
import { rise } from "@/ui/motion";
import { colors, fonts } from "@/theme";

/** A Gold club's Double XP week: how long is left and what it pays. */
export default function DoubleXpScreen() {
  return (
    <ClubPage gold close>
      {(c) => <Week c={c} />}
    </ClubPage>
  );
}

function Week({ c }: { c: Club }) {
  const insets = useSafeAreaInsets();
  const top = useTopRoom();
  /** Everything fits without scrolling on a short phone too. */
  const short = useWindowDimensions().height < 720;
  const boosts = useLoad(getBoosts, []);
  const pro = useLoad(getProMultiplier, []);
  const pays = useLoad(getScanXp, []);
  const boost = boostNow(boosts.data, c.slug);
  if (!boost)
    return (
      <View style={{ paddingHorizontal: 20, paddingTop: top, gap: 10 }}>
        {boosts.error ? (
          <ErrorNote message={boosts.error} onRetry={boosts.reload} />
        ) : boosts.loading ? (
          <Loading />
        ) : (
          <>
            <Txt v="display">{"This one\nhas finished"}</Txt>
            <Txt style={{ fontSize: 18, lineHeight: 25 }}>Gold clubs run a few Double XP weeks each year, so keep an eye on the map.</Txt>
          </>
        )}
      </View>
    );
  const x = boost.multiplier;
  const xp = pays.data ?? { first: 100, again: 10 };
  const rows = [
    ["First scan here", `${Math.round(xp.first * x)} XP`],
    ["Every visit after", `${Math.round(xp.again * x)} XP`],
    ["With Hunter Pro", `${Number((x * (pro.data ?? 2)).toFixed(2))}×`],
  ];
  return (
    <View style={{ flex: 1 }}>
      <Lit />
      <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: "space-between", paddingTop: top, paddingBottom: insets.bottom + 20, paddingHorizontal: 18, gap: 20 }}>
        <View style={{ paddingHorizontal: 10 }}>
          <Txt style={{ fontFamily: fonts.bodySemi, fontSize: 19 }}>{c.name}</Txt>
          <Animated.View entering={rise(60, 700)}>
            <Txt
              style={{
                fontFamily: fonts.win,
                fontSize: short ? 78 : 124,
                lineHeight: short ? 98 : 152,
                letterSpacing: short ? -7 : -11,
                color: INK,
                marginLeft: -8,
                marginTop: short ? 0 : 10,
              }}
              accessibilityLabel={`${x} times XP`}
            >{`${x}×`}</Txt>
          </Animated.View>
          <Animated.View entering={rise(140, 700)}>
            <Txt
              accessibilityRole="header"
              style={{ fontFamily: fonts.display, fontSize: short ? 34 : 43, lineHeight: short ? 37 : 46, letterSpacing: -1.6, color: INK, marginTop: short ? 2 : 8 }}
            >{`Double XP,\n${daysLeftWords(boost.endsAt)}`}</Txt>
            <Txt style={{ fontFamily: fonts.bodyMedium, fontSize: 18, color: INK, marginTop: 12 }}>{`Until ${untilWords(boost.endsAt)}`}</Txt>
          </Animated.View>
          <Animated.View entering={rise(220, 700)} style={{ marginTop: short ? 10 : 34 }}>
            {rows.map(([a, b]) => (
              <View key={a} style={{ flexDirection: "row", justifyContent: "space-between", paddingVertical: short ? 5 : 10 }}>
                <Txt style={{ fontFamily: fonts.bodyMedium, fontSize: 18, color: INK }}>{a}</Txt>
                <Txt style={{ fontFamily: fonts.bodyBold, fontSize: 18, color: INK }}>{b}</Txt>
              </View>
            ))}
          </Animated.View>
        </View>
        <View style={{ gap: 10 }}>
          <Button label="Scan here" style={{ borderRadius: 28 }} onPress={() => router.push("/scan")} />
          <Button kind="secondary" style={{ borderRadius: 28, backgroundColor: "rgba(20,5,0,0.86)" }} label="Directions" onPress={() => openDirections(c)} />
        </View>
      </ScrollView>
    </View>
  );
}

/** "Sunday at midnight" or "Friday at 6pm", in UK time. Midnight belongs to the day it ends. */
function untilWords(end: string) {
  const at = new Date(end);
  const uk = (d: Date, o: Intl.DateTimeFormatOptions) => d.toLocaleString("en-GB", { ...o, timeZone: "Europe/London" });
  const time = uk(at, { hour: "2-digit", minute: "2-digit", hour12: false });
  if (/^(00:00|24:00|23:59)$/.test(time)) return `${uk(new Date(at.getTime() - 60_000), { weekday: "long" })} at midnight`;
  return `${uk(at, { weekday: "long" })} at ${time}`;
}

/** The whole page lit orange, brightest at the foot. */
function Lit() {
  const id = `lit${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: "#B82A02" }]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Svg width="100%" height="100%" viewBox="0 0 100 100" preserveAspectRatio="none">
        <Defs>
          <RadialGradient id={id} gradientUnits="userSpaceOnUse" cx={50} cy={104} fx={50} fy={104} r={112}>
            <Stop offset="0" stopColor="#FFB070" />
            <Stop offset="0.36" stopColor={colors.orangeHot} />
            <Stop offset="0.78" stopColor={colors.orange} />
            <Stop offset="1" stopColor="#B82A02" />
          </RadialGradient>
        </Defs>
        <Rect width={100} height={100} fill={`url(#${id})`} />
      </Svg>
      <Grain opacity={0.08} />
    </View>
  );
}
