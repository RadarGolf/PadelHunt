import { router, useLocalSearchParams } from "expo-router";
import { Pressable, StyleSheet, useWindowDimensions, View } from "react-native";
import Animated from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { QuestCoin } from "@/ui/coin";
import { Glow, Rays } from "@/ui/fx";
import { Button, Kicker, Txt } from "@/ui/kit";
import { Settle, Sheen, rise } from "@/ui/motion";
import { colors } from "@/theme";

/** Full-screen view of one quest coin, opened by tapping a coin (Showcase, Quests, reveal). Uses the 1024 px render. */
export default function CoinViewer() {
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const p = useLocalSearchParams<{ slug: string; title?: string; sub?: string; status?: string; locked?: string }>();
  const size = Math.min(width - 56, height * 0.46, 420);
  const locked = p.locked === "1";
  const close = () => (router.canGoBack() ? router.back() : router.replace("/map"));

  return (
    <View style={[s.fill, { paddingTop: insets.top + 12, paddingBottom: insets.bottom + 16 }]}>
      <View style={s.top}>
        <Pressable accessibilityRole="button" accessibilityLabel="Close" hitSlop={12} onPress={close} style={s.close}>
          <Txt style={{ fontSize: 22, color: colors.white, lineHeight: 24 }}>×</Txt>
        </Pressable>
      </View>

      <Pressable accessible={false} onPress={close} style={s.stage}>
        {locked ? null : <Rays size={size * 2.6} opacity={0.18} />}
        {locked ? null : <Glow size={size * 1.6} opacity={0.42} />}
        <Settle>
          <QuestCoin slug={p.slug ?? ""} size={size} locked={locked} />
          {locked ? null : <Sheen size={size} delay={250} duration={1100} />}
        </Settle>
      </Pressable>

      <Animated.View entering={rise(150)} style={{ gap: 8, alignItems: "center", paddingHorizontal: 24 }}>
        {p.status ? <Kicker>{p.status}</Kicker> : null}
        {p.title ? (
          <Txt v="display" style={{ textAlign: "center" }}>
            {p.title}
          </Txt>
        ) : null}
        {p.sub ? <Txt style={{ textAlign: "center", color: colors.grey }}>{p.sub}</Txt> : null}
      </Animated.View>

      <View style={{ paddingHorizontal: 20, marginTop: 20 }}>
        <Button kind="secondary" label="Done" onPress={close} />
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  fill: { flex: 1, backgroundColor: colors.black },
  top: { flexDirection: "row", justifyContent: "flex-end", paddingHorizontal: 16 },
  close: { width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(255,255,255,0.08)" },
  stage: { flex: 1, alignItems: "center", justifyContent: "center" },
});
