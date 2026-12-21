import { LinearGradient } from "expo-linear-gradient";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAuth } from "@/lib/auth";
import { getPasses, useLoad, type Club } from "@/lib/data";
import { ClubLogo, GOLD, PinnedBar } from "@/ui/club";
import { GiftIcon } from "@/ui/club-icons";
import { ClubPage } from "@/ui/club-page";
import { LockIcon } from "@/ui/icons";
import { Button, Kicker, Loading, Txt } from "@/ui/kit";
import { Settle } from "@/ui/motion";
import { colors, fonts } from "@/theme";

/**
 * The club perk as a pass to show at the desk. It's live on the day you scan here, with a ticking clock
 * so staff can see it isn't a screenshot.
 */
export default function PerkScreen() {
  return <ClubPage plan>{(c) => <Perk c={c} />}</ClubPage>;
}

function Perk({ c }: { c: Club }) {
  const insets = useSafeAreaInsets();
  const { session } = useAuth();
  const passes = useLoad(async () => (session ? getPasses() : null), [session?.user.id]);
  if (!c.perk) return <Txt style={{ padding: 20 }}>This club doesn&apos;t have a perk right now.</Txt>;
  if (passes.loading && !passes.data) return <Loading />;
  const live = passes.data?.ready.find((p) => p.kind === "perk" && p.slug === c.slug) ?? null;
  const gold = c.plan === "gold";
  const accent = gold ? GOLD : colors.orange;

  return (
    <View style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: insets.bottom + 120, gap: 18 }}>
        <Settle>
          <View style={[s.pass, { borderColor: live ? accent : colors.greyDark }]}>
            <LinearGradient colors={live ? (gold ? ["#3A2A06", "#111"] : ["#3A1400", "#111"]) : ["#161616", "#0B0B0B"]} style={StyleSheet.absoluteFill} />
            <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
              <ClubLogo name={c.name} uri={c.logoUri} size={48} ring={accent} />
              <View style={{ flex: 1 }}>
                <Kicker style={{ color: accent }}>Club perk pass</Kicker>
                <Txt style={{ fontFamily: fonts.bodyBold }} numberOfLines={1}>{c.name}</Txt>
              </View>
            </View>
            <View style={{ alignItems: "center", gap: 8, paddingVertical: 26 }}>
              <GiftIcon size={44} color={live ? accent : colors.greyDim} />
              <Txt accessibilityRole="header" style={{ fontFamily: fonts.display, fontSize: 28, lineHeight: 34, textAlign: "center", color: live ? colors.white : colors.grey }}>{c.perk.title}</Txt>
              {c.perk.details ? <Txt v="small" style={{ textAlign: "center" }}>{c.perk.details}</Txt> : null}
            </View>
            <View style={s.tear} />
            {live ? <LiveClock accent={accent} /> : (
              <View style={{ flexDirection: "row", gap: 10, alignItems: "center", paddingTop: 14 }}>
                <LockIcon color={colors.grey} />
                <Txt style={{ flex: 1, color: colors.grey }}>
                  {c.perk.first_scan_only ? "Unlocks on the day you first bag this club." : "Scan here today to switch this pass on."}
                </Txt>
              </View>
            )}
          </View>
        </Settle>
        <Txt v="small" style={{ textAlign: "center" }}>
          {live ? "Show this screen at the desk. The clock keeps ticking so staff know it's live." : "Passes last for the day you scan, until midnight."}
        </Txt>
      </ScrollView>
      {!live ? (
        <PinnedBar>
          <Button style={{ flex: 1 }} label="Scan at this club" onPress={() => router.push("/scan")} />
        </PinnedBar>
      ) : null}
    </View>
  );
}

function LiveClock({ accent }: { accent: string }) {
  const [now, setNow] = useState(new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(t);
  }, []);
  const time = now.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", second: "2-digit", timeZone: "Europe/London" });
  const day = now.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "Europe/London" });
  return (
    <View style={{ alignItems: "center", paddingTop: 14, gap: 4 }} accessible accessibilityLabel={`Live pass, ${day}`}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
        <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: colors.success }} />
        <Txt style={{ fontFamily: fonts.bodyBold, color: colors.success }}>Valid today</Txt>
      </View>
      <Txt style={{ fontFamily: fonts.monoMedium, fontSize: 34, color: accent }}>{time}</Txt>
      <Txt v="small">{day}</Txt>
    </View>
  );
}

const s = StyleSheet.create({
  pass: { borderRadius: 26, borderWidth: 2, padding: 18, overflow: "hidden" },
  tear: { borderTopWidth: 2, borderStyle: "dashed", borderColor: "rgba(249,249,249,0.18)", marginHorizontal: -4 },
});
