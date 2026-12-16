import { router } from "expo-router";
import { ScrollView, View } from "react-native";
import Animated from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAuth } from "@/lib/auth";
import { getLevelRoad, getPro, timeLeft, useLoad, type RoadStep } from "@/lib/data";
import { BackHeader } from "@/ui/Header";
import { cascade, rise } from "@/ui/motion";
import { Button, ErrorNote, Kicker, Loading, Panel, Txt } from "@/ui/kit";
import { colors, fonts, radius } from "@/theme";

/** Every level, its XP, coins and prize. Prizes are Hunter Pro; free players see them locked or held. */
export default function LevelRoad() {
  const insets = useSafeAreaInsets();
  const { session } = useAuth();
  const uid = session?.user.id;
  const road = useLoad(() => (uid ? getLevelRoad() : Promise.resolve([])), [uid]);
  const pro = useLoad(() => (uid ? getPro() : Promise.resolve(null)), [uid]);
  const steps = road.data ?? [];
  const current = steps.filter((s) => s.reached).at(-1)?.level ?? 1;
  const isPro = !!pro.data?.pro;

  return (
    <View style={{ flex: 1, backgroundColor: colors.black }}>
      <BackHeader title="Level road" />
      <ScrollView contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: insets.bottom + 30, gap: 10 }}>
        {road.error ? <ErrorNote message={road.error} onRetry={road.reload} /> : null}
        {road.loading && !steps.length ? <Loading /> : null}
        {!isPro && steps.some((s) => s.prize) ? (
          <Panel glow style={{ gap: 8 }}>
            <Txt v="h2">Prizes on the road are Hunter Pro</Txt>
            <Txt v="small">Play free and we hold any prize you reach for 30 days. Go Pro and it&apos;s yours.</Txt>
            <Button label="See Hunter Pro" onPress={() => router.push("/pro")} />
          </Panel>
        ) : null}
        {steps.map((s, i) => (
          <Animated.View key={s.level} entering={rise(cascade(i))}>
            <Step step={s} current={s.level === current} isPro={isPro} />
          </Animated.View>
        ))}
      </ScrollView>
    </View>
  );
}

function Step({ step, current, isPro }: { step: RoadStep; current: boolean; isPro: boolean }) {
  const prize = step.prize;
  const state = prize?.state;
  const label =
    state === "claimed" ? "In your rewards" :
    state === "held" ? `Held for you · goes in ${timeLeft(prize!.hold_until!)}` :
    state === "missed" ? "Missed" :
    isPro ? "Reach this level to get it" : "Hunter Pro prize";
  return (
    <View style={{ flexDirection: "row", gap: 12, alignItems: "stretch" }}>
      <View style={{ width: 48, alignItems: "center" }}>
        <View
          style={{
            width: 44,
            height: 44,
            borderRadius: 22,
            alignItems: "center",
            justifyContent: "center",
            backgroundColor: step.reached ? colors.orange : colors.panel2,
            borderWidth: current ? 2 : 0,
            borderColor: colors.white,
          }}
          accessibilityLabel={`Level ${step.level}${step.reached ? ", reached" : ""}`}
        >
          <Txt style={{ fontFamily: fonts.display, fontSize: 18, color: step.reached ? colors.black : colors.grey }}>{step.level}</Txt>
        </View>
        <View style={{ flex: 1, width: 2, backgroundColor: step.reached ? colors.orange : colors.greyDark, marginTop: 4 }} />
      </View>
      <View style={{ flex: 1, gap: 6, paddingBottom: 10 }}>
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "baseline" }}>
          <Txt v="h2">{step.title ?? `Level ${step.level}`}</Txt>
          <Txt v="small">{step.xp_required.toLocaleString("en-GB")} XP</Txt>
        </View>
        <Txt v="small">{step.coins ? `+${step.coins} coins` : "Coins for your wardrobe"}</Txt>
        {prize ? (
          <View
            style={{
              borderRadius: radius.md,
              padding: 12,
              gap: 2,
              backgroundColor: state === "claimed" ? colors.orange : colors.panel2,
              borderWidth: 1,
              borderStyle: state === "locked" ? "dashed" : "solid",
              borderColor: state === "held" ? colors.orange : colors.greyDark,
              opacity: state === "missed" ? 0.5 : 1,
            }}
          >
            <Kicker style={{ color: state === "claimed" ? colors.black : colors.orange }}>{prize.retailer}</Kicker>
            <Txt style={{ fontFamily: fonts.bodyBold, color: state === "claimed" ? colors.black : colors.white }}>{prize.title}</Txt>
            <Txt v="small" style={{ color: state === "claimed" ? colors.black : colors.grey }}>
              {label}
            </Txt>
          </View>
        ) : null}
      </View>
    </View>
  );
}
