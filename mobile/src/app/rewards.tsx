import { ScrollView, Linking, View } from "react-native";
import * as Clipboard from "expo-clipboard";
import { useState } from "react";
import Animated, { FadeInDown } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { getRewards, useLoad } from "@/lib/data";
import { BackHeader } from "@/ui/Header";
import { Button, Empty, ErrorNote, Kicker, Loading, Txt, tap } from "@/ui/kit";
import { colors, fonts, radius } from "@/theme";

export default function Rewards() {
  const insets = useSafeAreaInsets();
  const rewards = useLoad(getRewards);
  const [copied, setCopied] = useState<string | null>(null);
  const list = rewards.data ?? [];
  return (
    <View style={{ flex: 1, backgroundColor: colors.black }}>
      <BackHeader title="Rewards" />
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: insets.bottom + 24, gap: 14 }}>
        {rewards.error ? <ErrorNote message={rewards.error} onRetry={rewards.reload} /> : null}
        {rewards.loading && !list.length ? <Loading /> : null}
        {!rewards.loading && !list.length ? <Empty title="No rewards yet" body="Finish sponsored hunts to unlock discount codes from padel brands." /> : null}
        {list.map((r, i) => (
          <Animated.View key={r.code} entering={FadeInDown.delay(i * 50)} style={{ backgroundColor: colors.orange, borderRadius: radius.lg, overflow: "hidden" }}>
            <View style={{ padding: 18, gap: 6 }}>
              <Kicker style={{ color: colors.black }}>{r.retailer}</Kicker>
              <Txt style={{ fontFamily: fonts.display, fontSize: 26, lineHeight: 30, color: colors.black }}>{r.title}</Txt>
              {r.details ? <Txt style={{ color: colors.black }}>{r.details}</Txt> : null}
              {r.expires_at ? <Txt style={{ color: colors.black, fontSize: 12 }}>Use by {new Date(r.expires_at).toLocaleDateString("en-GB")}</Txt> : null}
            </View>
            <View style={{ borderTopWidth: 2, borderStyle: "dashed", borderColor: "rgba(0,0,0,0.35)", padding: 14, backgroundColor: "rgba(0,0,0,0.88)", gap: 10 }}>
              <Txt style={{ fontFamily: fonts.monoMedium, fontSize: 22, letterSpacing: 3, textAlign: "center" }} selectable>
                {r.code}
              </Txt>
              <View style={{ flexDirection: "row", gap: 10 }}>
                <Button
                  label={copied === r.code ? "Copied" : "Copy code"}
                  style={{ flex: 1 }}
                  onPress={async () => {
                    await Clipboard.setStringAsync(r.code);
                    tap("success");
                    setCopied(r.code);
                  }}
                />
                {r.website_url ? <Button kind="secondary" label="Shop" onPress={() => Linking.openURL(r.website_url!).catch(() => {})} /> : null}
              </View>
              {r.terms ? <Txt v="small">{r.terms}</Txt> : null}
            </View>
          </Animated.View>
        ))}
      </ScrollView>
    </View>
  );
}
