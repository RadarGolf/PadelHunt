import { router } from "expo-router";
import type { ReactNode } from "react";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import Animated from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAuth } from "@/lib/auth";
import { getPro, getProMultiplier, timesLabel, useLoad } from "@/lib/data";
import { setPrefs } from "@/lib/prefs";
import { Glow } from "@/ui/fx";
import { LockIcon } from "@/ui/icons";
import { Button, Kicker, Txt, tap } from "@/ui/kit";
import { rise } from "@/ui/motion";
import { Steps } from "@/ui/Steps";
import { colors, fonts, radius } from "@/theme";

/**
 * The walkthrough's last page (Sam, 21 Dec): a clear Free vs Hunter Pro comparison, Pro in gold. It pushes
 * paying (£4 a month or £45 a year); the free first month comes only with a creator's code (Sam, 21 Dec),
 * which the Pro page takes. Either button ends the walkthrough on the map.
 */
export default function ProIntro() {
  const insets = useSafeAreaInsets();
  const { session } = useAuth();
  const pro = useLoad(() => (session ? getPro() : Promise.resolve(null)), [session?.user.id]);
  const mult = useLoad(getProMultiplier, []);
  const x = timesLabel(mult.data ?? 2);
  const month = pro.data?.monthly_label ?? "£4 a month";
  const year = pro.data?.annual_label ?? "£45 a year";
  const [amount, per] = splitPrice(month);

  const finish = async (toPro: boolean) => {
    tap(toPro ? "medium" : "light");
    await setPrefs({ introDone: true });
    router.replace("/map");
    if (toPro) router.push("/pro");
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.black }}>
      <Steps at={8} />
      <ScrollView contentContainerStyle={{ paddingTop: insets.top + 56, paddingHorizontal: 20, paddingBottom: insets.bottom + 24, gap: 18, flexGrow: 1 }}>
        <Animated.View entering={rise(0)} style={{ gap: 8 }}>
          <Kicker style={{ color: colors.gold }}>Before you start</Kicker>
          <Txt v="display">Play free, or go Hunter Pro</Txt>
          <Txt style={{ color: colors.grey }}>Everyone can bag clubs. Hunter Pro turns every hunt and level into real prizes.</Txt>
        </Animated.View>

        <Animated.View entering={rise(120)} style={{ flexDirection: "row", gap: 10, alignItems: "stretch" }}>
          <View style={[s.card, { flex: 1 }]}>
            <Kicker style={{ color: colors.grey }}>Free</Kicker>
            <Txt style={s.price}>£0</Txt>
            <Txt v="small" style={{ fontSize: 12 }}>For ever</Txt>
            <View style={s.list}>
              <Line ok>Bag every club</Line>
              <Line ok>Quests and levels</Line>
              <Line ok>Club Crowns</Line>
              <Line>Discounts and Prizes locked</Line>
              <Line>Shop locked</Line>
              <Line mark="1x">XP at normal speed</Line>
            </View>
          </View>
          <View style={{ flex: 1 }}>
            <Glow size={260} opacity={0.18} style={{ alignSelf: "center", top: 20 }} />
            <View style={[s.card, s.proCard]}>
              <View style={s.badge}>
                <Txt style={{ fontFamily: fonts.monoMedium, fontSize: 9, letterSpacing: 1.5, color: colors.black }}>UNLOCKS PRIZES</Txt>
              </View>
              <Kicker style={{ color: colors.gold }}>Hunter Pro</Kicker>
              <Txt style={[s.price, { color: colors.gold }]}>
                {amount}
                <Txt style={{ fontFamily: fonts.bodySemi, fontSize: 13, color: colors.white }}> {per}</Txt>
              </Txt>
              <Txt v="small" style={{ fontSize: 12 }}>or {year}</Txt>
              <View style={s.list}>
                <Line ok gold>Everything in Free</Line>
                <Line ok gold>Unlock Discounts and Prizes</Line>
                <Line ok gold>Shop unlocked</Line>
                <Line ok gold>Limited Edition Quests</Line>
                <Line ok gold>{x} XP on every scan</Line>
                <Line ok gold>Gold Pro frame</Line>
              </View>
            </View>
          </View>
        </Animated.View>

        <View style={{ flex: 1 }} />
        <Animated.View entering={rise(240)} style={{ gap: 8 }}>
          <Pressable accessibilityRole="button" accessibilityLabel="Go Hunter Pro" onPress={() => finish(true)} style={({ pressed }) => [s.gold, { transform: [{ scale: pressed ? 0.97 : 1 }] }]}>
            <Txt style={{ fontFamily: fonts.bodyBold, fontSize: 16, color: colors.black }}>Go Hunter Pro</Txt>
          </Pressable>
          <Button kind="ghost" label="Maybe later" onPress={() => finish(false)} />
          <Txt v="small" style={{ textAlign: "center", fontSize: 12 }}>
            {month}, renews until you cancel in your phone&apos;s settings.
          </Txt>
          <Pressable accessibilityRole="link" onPress={() => finish(true)} hitSlop={8} style={{ alignSelf: "center" }}>
            <Txt v="small" style={{ fontSize: 12 }}>
              Got a creator code? <Txt v="small" style={{ fontSize: 12, color: colors.gold, textDecorationLine: "underline" }}>Add it here</Txt>
            </Txt>
          </Pressable>
        </Animated.View>
      </ScrollView>
    </View>
  );
}

/** "£4 a month" -> ["£4", "a month"]. */
function splitPrice(label: string): [string, string] {
  const i = label.indexOf(" ");
  return i > 0 ? [label.slice(0, i), label.slice(i + 1)] : [label, ""];
}

function Line({ children, ok, gold, mark }: { children: ReactNode; ok?: boolean; gold?: boolean; mark?: string }) {
  return (
    <View style={{ flexDirection: "row", gap: 8, alignItems: "flex-start" }}>
      <View style={{ width: 16, alignItems: "center", paddingTop: 1 }}>
        {mark ? (
          <Txt style={{ fontFamily: fonts.mono, fontSize: 11, color: colors.grey }}>{mark}</Txt>
        ) : ok ? (
          <Txt style={{ fontFamily: fonts.bodyBold, fontSize: 13, color: gold ? colors.gold : colors.orange }}>✓</Txt>
        ) : (
          <LockIcon size={13} color={colors.greyDim} />
        )}
      </View>
      <Txt style={{ flex: 1, fontSize: 13, lineHeight: 17, color: ok || mark ? colors.white : colors.grey }}>{children}</Txt>
    </View>
  );
}

const s = StyleSheet.create({
  card: { borderRadius: radius.lg, borderWidth: 1, borderColor: colors.greyDark, backgroundColor: colors.panel, padding: 12, paddingTop: 16, gap: 2 },
  proCard: { flex: 1, borderWidth: 2, borderColor: colors.gold, backgroundColor: "#15110A", shadowColor: colors.gold, shadowOpacity: 0.35, shadowRadius: 20 },
  badge: { position: "absolute", top: -11, alignSelf: "center", backgroundColor: colors.gold, borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 3 },
  price: { fontFamily: fonts.display, fontSize: 30, color: colors.white, marginTop: 6 },
  list: { gap: 9, marginTop: 14 },
  gold: { height: 56, borderRadius: radius.md, backgroundColor: colors.gold, alignItems: "center", justifyContent: "center", shadowColor: colors.gold, shadowOpacity: 0.45, shadowRadius: 18 },
});
