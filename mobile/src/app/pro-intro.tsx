import { router } from "expo-router";
import { useState } from "react";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import Animated from "react-native-reanimated";
import { useUserId } from "@/lib/auth";
import { getPro, getProfile, getProMultiplier, timesLabel, useLoad } from "@/lib/data";
import { setPrefs } from "@/lib/prefs";
import { CheckIcon } from "@/ui/icons";
import { Button, Txt } from "@/ui/kit";
import { Grain } from "@/ui/light";
import { rise } from "@/ui/motion";
import { noWidow } from "@/ui/quest";
import { useStage } from "@/ui/stage";
import { Steps } from "@/ui/Steps";
import { colors, fonts, radius } from "@/theme";

/**
 * The welcome's last page: Free or Hunter Pro, Pro lit in orange. The free first month comes only with a
 * creator's code (Sam, 21 Dec), which the Pro page takes. Either way on ends at the clubs near home.
 */
export default function ProIntro() {
  const st = useStage();
  const uid = useUserId();
  const pro = useLoad(() => (uid ? getPro() : Promise.resolve(null)), [uid]);
  const mult = useLoad(getProMultiplier, []);
  const profile = useLoad(() => (uid ? getProfile(uid) : Promise.resolve(null)), [uid]);
  const [busy, setBusy] = useState(false);
  const x = mult.data ?? 2;
  const month = pro.data?.monthly_label ?? "£4 a month";

  const finish = async (toPro: boolean) => {
    if (busy) return;
    setBusy(true);
    await setPrefs({ introDone: true });
    const town = profile.data?.homeArea?.name;
    if (router.canDismiss()) router.dismissAll();
    router.replace(town ? { pathname: "/map", params: { town } } : "/map");
    if (toPro) router.push("/pro");
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.black }}>
      <ScrollView contentContainerStyle={{ flexGrow: 1, paddingTop: st.top + 76, paddingHorizontal: 16, paddingBottom: st.base + 140 }} showsVerticalScrollIndicator={false}>
        <Animated.View entering={rise(0)}>
          <Txt v="display" accessibilityRole="header" style={{ fontSize: 36, lineHeight: 39, textAlign: "center", marginBottom: 34 * st.u }}>
            {"Play free,\nor play for prizes"}
          </Txt>
        </Animated.View>
        <Animated.View entering={rise(100)} style={s.lit}>
          <Grain opacity={0.1} />
          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "baseline", flexWrap: "wrap" }}>
            <Txt style={{ fontFamily: fonts.bodySemi, fontSize: 23, letterSpacing: -0.6, color: INK }}>Hunter Pro</Txt>
            <Txt style={{ fontFamily: fonts.bodySemi, color: INK }}>from {month}</Txt>
          </View>
          <View style={{ gap: 15, marginTop: 20 }}>
            {[`${x === 2 ? "Double" : timesLabel(x)} XP on every scan`, "Prizes and partner discounts", "Spend your coins in the Shop"].map((t) => (
              <View key={t} style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
                <CheckIcon color={INK} />
                <Txt style={{ flex: 1, fontFamily: fonts.bodyMedium, fontSize: 17, color: INK }}>{t}</Txt>
              </View>
            ))}
          </View>
        </Animated.View>
        <Animated.View entering={rise(180)} style={s.free}>
          <Txt style={{ fontFamily: fonts.bodySemi, fontSize: 20, letterSpacing: -0.4 }}>Free, for ever</Txt>
          <Txt style={{ marginTop: 4, color: "#DDD2CB" }}>{noWidow("Every club, quests, levels and Club Crowns.")}</Txt>
        </Animated.View>
        <Animated.View entering={rise(240)}>
          <Pressable accessibilityRole="button" onPress={() => finish(true)} style={[s.alt, { marginTop: 14 }]}>
            <Txt style={{ fontFamily: fonts.bodySemi }}>Got a creator code? Add it here</Txt>
          </Pressable>
        </Animated.View>
      </ScrollView>
      <View style={[s.foot, { paddingBottom: st.base }]}>
        <Button label="Go Pro" onPress={() => finish(true)} />
        <Pressable accessibilityRole="button" onPress={() => finish(false)} style={[s.alt, { marginTop: 4 }]}>
          <Txt style={{ fontFamily: fonts.bodySemi }}>Start with Free</Txt>
        </Pressable>
      </View>
      <View style={{ position: "absolute", left: 0, right: 0, top: 0, height: st.top + 60, backgroundColor: colors.black }} pointerEvents="none">
        <Steps at={8} />
      </View>
    </View>
  );
}

const INK = "#120500";
const s = StyleSheet.create({
  /** The lit card, as on the Pro page: brightest at its own edges, as if the light were inside it. */
  lit: { borderRadius: radius.xl, padding: 24, backgroundColor: colors.orange, boxShadow: "inset 0 0 60px 16px #FFB36B, inset 0 0 0 1px #FFD0A0, 0 0 70px rgba(241,96,1,0.35)", overflow: "hidden" },
  free: { backgroundColor: colors.card, borderRadius: radius.xl, paddingHorizontal: 24, paddingVertical: 22, marginTop: 16 },
  alt: { minHeight: 48, alignItems: "center", justifyContent: "center" },
  foot: { position: "absolute", left: 0, right: 0, bottom: 0, paddingHorizontal: 18, paddingTop: 12, backgroundColor: colors.black },
});
