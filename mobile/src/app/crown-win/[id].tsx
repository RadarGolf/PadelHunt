import { LinearGradient } from "expo-linear-gradient";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect } from "react";
import { Pressable, ScrollView, Share, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { env } from "@/lib/env";
import { getCrownWin, monthName, useLoad } from "@/lib/data";
import { Bob, GOLD } from "@/ui/club";
import { Close } from "@/ui/icons";
import { Button, ErrorNote, Kicker, Loading, Txt, tap } from "@/ui/kit";
import { Settle, Sheen } from "@/ui/motion";
import { Crown } from "@/ui/podium";
import { colors, fonts } from "@/theme";

/** "You won the December Crown": shown once after the month ends, from the map or a push. */
export default function CrownWinScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();
  const win = useLoad(() => getCrownWin(Number(id)), [id]);
  const w = win.data;
  useEffect(() => {
    if (w) tap("success");
  }, [w]);
  const close = () => (router.canGoBack() ? router.back() : router.replace("/map"));

  return (
    <View style={{ flex: 1, backgroundColor: colors.black }}>
      <LinearGradient colors={["#4A3507", "#140F03", colors.black]} locations={[0, 0.5, 1]} style={StyleSheet.absoluteFill} />
      <Pressable onPress={close} accessibilityRole="button" accessibilityLabel="Close" style={[s.close, { top: insets.top + 8 }]}>
        <Close color={colors.white} size={22} />
      </Pressable>
      {!w ? (
        <View style={{ flex: 1, justifyContent: "center", padding: 20 }}>
          {win.error ? <ErrorNote message={win.error} onRetry={win.reload} /> : win.loading ? <Loading /> : <Txt>That Crown couldn&apos;t be found.</Txt>}
        </View>
      ) : (
        <ScrollView contentContainerStyle={{ paddingTop: insets.top + 70, paddingHorizontal: 24, paddingBottom: insets.bottom + 24, alignItems: "center", gap: 14 }}>
          <Bob>
            <Crown size={60} />
          </Bob>
          <Settle delay={120}>
            <View style={s.coin}>
              <LinearGradient colors={["#FFE7A3", GOLD, "#B8860B"]} style={StyleSheet.absoluteFill} />
              <Txt style={{ fontFamily: fonts.display, fontSize: 30, color: "#2A1C02" }}>{monthName(w.month, "short").toUpperCase()}</Txt>
              <Txt style={{ fontFamily: fonts.bodyBold, fontSize: 14, color: "#2A1C02", textAlign: "center", paddingHorizontal: 20 }} numberOfLines={2}>{w.club}</Txt>
              <Sheen size={200} delay={600} radius={100} />
            </View>
          </Settle>
          <Kicker style={{ color: GOLD, marginTop: 8 }}>{`${monthName(w.month)} Club Crown`}</Kicker>
          <Txt accessibilityRole="header" style={{ fontFamily: fonts.display, fontSize: 34, lineHeight: 40, textAlign: "center" }}>You took the Crown</Txt>
          <Txt style={{ textAlign: "center" }}>
            {w.visits} scans at {w.club}
            {w.runner_up ? `, ${w.margin} ahead of ${w.runner_up}` : ""}.
            {w.wins_here > 1 ? ` That's ${w.wins_here} Crowns here.` : ""}
          </Txt>

          {w.prize ? (
            <View style={s.prize}>
              <Kicker style={{ color: GOLD }}>Your prize from the club</Kicker>
              <Txt style={{ fontFamily: fonts.bodyBold, fontSize: 18 }}>{w.prize.title}</Txt>
              {w.prize.details ? <Txt v="small">{w.prize.details}</Txt> : null}
              <Txt v="small">
                {w.prize_given_at
                  ? "The club has marked this as given."
                  : `Show the pass in Rewards at the desk${w.prize_until ? ` by ${new Date(w.prize_until).toLocaleDateString("en-GB", { day: "numeric", month: "long" })}` : ""}.`}
              </Txt>
              {!w.prize_given_at ? <Button style={{ marginTop: 6 }} label="Open my pass" onPress={() => router.replace("/rewards")} /> : null}
            </View>
          ) : null}

          <View style={{ flexDirection: "row", gap: 10, alignSelf: "stretch", marginTop: 6 }}>
            <Button kind="secondary" style={{ flex: 1 }} label="Share"
              onPress={() => Share.share({ message: `I won the ${monthName(w.month)} Club Crown at ${w.club} on PadelHunt 👑 ${env.siteUrl}/clubs/${w.slug}` }).catch(() => {})} />
            <Button style={{ flex: 1 }} label="See the board" onPress={() => router.replace(`/club/${w.slug}/crown` as never)} />
          </View>
        </ScrollView>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  close: { position: "absolute", right: 16, zIndex: 3, width: 44, height: 44, borderRadius: 22, backgroundColor: "rgba(0,0,0,0.5)", alignItems: "center", justifyContent: "center" },
  coin: { width: 200, height: 200, borderRadius: 100, overflow: "hidden", alignItems: "center", justifyContent: "center", gap: 4, borderWidth: 3, borderColor: "#8A6212" },
  prize: { alignSelf: "stretch", padding: 16, gap: 6, borderRadius: 20, borderWidth: 1.5, borderColor: GOLD, backgroundColor: "rgba(242,193,78,0.08)", marginTop: 8 },
});
