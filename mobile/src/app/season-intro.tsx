import { LinearGradient } from "expo-linear-gradient";
import { router } from "expo-router";
import { useState } from "react";
import { Pressable, StyleSheet, useWindowDimensions, View } from "react-native";
import Animated from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useUserId } from "@/lib/auth";
import { getMySeason, introSeen } from "@/lib/compete";
import { useLoad } from "@/lib/data";
import { countyCoin } from "@/lib/season-coin";
import { colors, fonts } from "@/theme";
import { QuestCoin } from "@/ui/coin";
import { WinTitle } from "@/ui/compete";
import { Button, Txt, tap } from "@/ui/kit";
import { Heat } from "@/ui/light";
import { fade, rise } from "@/ui/motion";
import { SampleHunter, SampleRow, type Sample } from "@/ui/samples";

const STEPS: { who: Sample; pts: number; says: string; share: number; glow: [string, string] }[] = [
  { who: "jon", pts: 1, says: "A club you’ve been to", share: 0.42, glow: ["#8E1402", "#2A0802"] },
  { who: "amy", pts: 5, says: "A club that’s new to you", share: 0.56, glow: ["#B62402", "#4A0E03"] },
  { who: "you", pts: 10, says: "A new club in another country", share: 0.72, glow: ["#E35502", "#7A1E03"] },
];

/** How a Season works, in three taps. Shown before the first one, and from the "i" on Your Season. */
export default function SeasonIntro() {
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const uid = useUserId();
  const [at, setAt] = useState(0);
  const mine = useLoad(() => (uid ? getMySeason().catch(() => null) : Promise.resolve(null)), [uid]);
  const done = () => {
    introSeen().catch(() => {});
    if (router.canGoBack()) router.back();
    else router.replace("/compete");
  };
  const next = () => {
    tap("medium");
    if (at < 2) setAt(at + 1);
    else done();
  };
  const foot = insets.bottom + 100;
  const room = height - insets.top - 60 - foot;
  const col = (width - 48) / 3;
  const tall = Math.min(300, room * 0.48);
  return (
    <View style={{ flex: 1, backgroundColor: colors.black }}>
      <Heat height={height * 0.86} at={0.4} />
      <View style={{ position: "absolute", top: insets.top + 18, left: 16, right: 16, flexDirection: "row", alignItems: "center", gap: 6, zIndex: 5 }}>
        {[0, 1, 2].map((i) => (
          <View key={i} style={{ flex: 1, height: 5, borderRadius: 3, backgroundColor: i <= at ? colors.white : "rgba(255,255,255,0.28)" }} />
        ))}
        <Pressable onPress={done} accessibilityRole="button" accessibilityLabel="Skip" hitSlop={8} style={{ height: 44, justifyContent: "center", paddingLeft: 10 }}>
          <Txt style={{ fontFamily: fonts.bodySemi }}>Skip</Txt>
        </Pressable>
      </View>
      <Animated.View key={at} entering={fade(0, 300)} style={{ flex: 1, paddingTop: insets.top + 82, paddingBottom: foot }}>
        <WinTitle lines={[["A new hunt", "every Season"], ["Bag clubs", "score points"], ["Climb the table", "win Coins"]][at]!} />
        {at === 0 ? (
          <>
            <View style={{ flex: 1, justifyContent: "center" }}>
              <SampleRow who={["amy", "you", "jon", "zoe"]} height={Math.min(330, room * 0.56)} step={Math.min(width * 0.215, 86)} />
            </View>
            <View style={{ paddingHorizontal: 24, paddingBottom: 14 }}>
              <Txt v="title" style={{ textAlign: "center" }}>
                Everyone starts on zero
              </Txt>
              <Txt style={{ textAlign: "center", marginTop: 6 }}>{"Each Season lasts three\nmonths, then the points reset."}</Txt>
            </View>
          </>
        ) : at === 1 ? (
          <>
            <View style={{ flex: 1, flexDirection: "row", alignItems: "flex-end", paddingHorizontal: 16, gap: 8 }}>
              {STEPS.map((s, i) => (
                <Animated.View key={s.pts} entering={rise(120 + i * 130)} style={{ flex: 1, alignItems: "center" }} accessible accessibilityLabel={`${s.says}: ${s.pts} ${s.pts === 1 ? "point" : "points"}`}>
                  <SampleHunter who={s.who} height={Math.min(col * 1.85, 215)} style={{ marginBottom: -10, zIndex: 2 }} />
                  <LinearGradient colors={[...s.glow, "rgba(5,4,4,0)"]} locations={[0, 0.72, 1]} style={{ width: "100%", height: tall * s.share + 60, borderTopLeftRadius: 24, borderTopRightRadius: 24, alignItems: "center", paddingTop: 14, paddingHorizontal: 6 }}>
                    <Txt style={{ fontFamily: fonts.display, fontSize: 46, lineHeight: 52, letterSpacing: -2 }}>{s.pts}</Txt>
                    <Txt style={{ fontFamily: fonts.bodySemi, fontSize: 14.5, lineHeight: 19, textAlign: "center", marginTop: 4 }}>{s.says}</Txt>
                  </LinearGradient>
                </Animated.View>
              ))}
            </View>
            <Txt style={{ fontFamily: fonts.bodySemi, textAlign: "center", marginBottom: 14 }}>New clubs are worth the most.</Txt>
          </>
        ) : (
          <View style={{ flex: 1, alignItems: "center", paddingHorizontal: 16 }}>
            <View style={{ flex: 1, justifyContent: "center" }}>
              <QuestCoin slug={countyCoin(mine.data?.county?.name)} size={Math.min(256, room * 0.38)} metal="bronze" />
            </View>
            <Txt v="title" style={{ textAlign: "center" }}>
              Finish in your county’s top 10
            </Txt>
            <Txt style={{ textAlign: "center", marginTop: 4 }}>And this Season’s Trophy Coin is yours</Txt>
            <Txt style={{ fontFamily: fonts.bodySemi, marginTop: 30, marginBottom: 12 }}>Or bag Season Coins on the way</Txt>
            <View style={{ flexDirection: "row", gap: 8, marginBottom: 16 }}>
              {(mine.data?.coins ?? [25, 50, 100]).map((n) => (
                <View key={n} style={s.coin} accessible accessibilityLabel={`${n} points`}>
                  <Txt style={{ fontFamily: fonts.display, fontSize: 27, lineHeight: 33 }}>{n}</Txt>
                  <Txt style={{ fontSize: 14.5, color: "#EBD9CD" }}>points</Txt>
                </View>
              ))}
            </View>
          </View>
        )}
      </Animated.View>
      <View style={{ position: "absolute", left: 16, right: 16, bottom: insets.bottom + 20 }}>
        <Button label={at < 2 ? "Next" : "Start my Season"} onPress={next} style={{ borderRadius: 28 }} />
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  coin: { flex: 1, height: 88, borderRadius: 24, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(60,16,6,0.86)" },
});
