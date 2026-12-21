import { LinearGradient } from "expo-linear-gradient";
import { router } from "expo-router";
import { ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAuth } from "@/lib/auth";
import { getCollection, getCrownCoins, monthName, useLoad, type Club } from "@/lib/data";
import { GOLD, PinnedBar, Section } from "@/ui/club";
import { ShareIcon } from "@/ui/club-icons";
import { ClubPage } from "@/ui/club-page";
import { MetalCoin, initialsOf } from "@/ui/coin";
import { Button, Kicker, Loading, Txt } from "@/ui/kit";
import { Settle } from "@/ui/motion";
import { Crown } from "@/ui/podium";
import { colors, fonts, tierColor } from "@/theme";

const TIERS = [
  { tier: "bronze", at: 1 },
  { tier: "silver", at: 3 },
  { tier: "gold", at: 5 },
] as const;
const cap = (t: string) => t[0]!.toUpperCase() + t.slice(1);

/** Your coin at one club: the tier you've reached, the track to gold, and any Crowns you've won here. */
export default function CoinScreen() {
  return <ClubPage plan>{(c) => <Coin c={c} />}</ClubPage>;
}

function Coin({ c }: { c: Club }) {
  const insets = useSafeAreaInsets();
  const { session } = useAuth();
  const mine = useLoad(async () => (session ? (await getCollection()).find((x) => x.slug === c.slug) ?? null : null), [c.slug, session?.user.id]);
  const crowns = useLoad(async () => (session ? (await getCrownCoins()).find((x) => x.slug === c.slug) ?? null : null), [c.slug, session?.user.id]);
  if (mine.loading && !mine.data) return <Loading />;
  const v = mine.data;
  const tier = v?.tier ?? null;
  const visits = v?.visits ?? 0;
  const next = TIERS.find((t) => visits < t.at);
  const glow = tier ? tierColor(tier) : colors.greyDim;

  return (
    <View style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + 120 }}>
        <View style={{ alignItems: "center", paddingTop: 30, paddingBottom: 24, gap: 14 }}>
          <LinearGradient colors={[`${glow}33`, colors.black]} style={StyleSheet.absoluteFill} />
          <Settle>
            <MetalCoin size={200} tier={tier} initials={initialsOf(c.name)} />
          </Settle>
          <Kicker style={{ color: glow }}>{tier ? `${cap(tier)} coin` : "Not bagged yet"}</Kicker>
          <Txt accessibilityRole="header" style={{ fontFamily: fonts.display, fontSize: 28, lineHeight: 34, textAlign: "center", paddingHorizontal: 24 }}>{c.name}</Txt>
          <Txt v="small">
            {v?.first ? `Bagged ${new Date(v.first).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })} · ` : ""}
            {visits} {visits === 1 ? "visit" : "visits"}
          </Txt>
        </View>

        <View style={{ paddingHorizontal: 20, gap: 16 }}>
          <View style={s.card}>
            <Section>Your track</Section>
            <View style={{ gap: 12, marginTop: 12 }}>
              {TIERS.map((t) => {
                const done = visits >= t.at;
                return (
                  <View key={t.tier} style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
                    <MetalCoin size={40} tier={done ? t.tier : null} />
                    <View style={{ flex: 1 }}>
                      <Txt style={{ fontFamily: fonts.bodyBold, color: done ? tierColor(t.tier) : colors.white }}>{cap(t.tier)}</Txt>
                      <Txt v="small">{t.at === 1 ? "Your first visit" : `Visit ${t.at} times`}</Txt>
                    </View>
                    <Txt v="mono" style={{ color: done ? tierColor(t.tier) : colors.grey }}>{done ? "Done" : `${t.at - visits} to go`}</Txt>
                  </View>
                );
              })}
            </View>
            <Txt v="small" style={{ marginTop: 12 }}>
              {!tier ? "Scan the QR at the desk to bag this club." : next ? `${next.at - visits} more ${next.at - visits === 1 ? "visit" : "visits"} for ${next.tier}. One visit counts each day.` : "You've reached gold here. Every visit still counts for the Club Crown."}
            </Txt>
          </View>

          {crowns.data ? (
            <View style={[s.card, { borderColor: GOLD, flexDirection: "row", alignItems: "center", gap: 14 }]}>
              <Crown size={44} />
              <View style={{ flex: 1 }}>
                <Txt style={{ fontFamily: fonts.bodyBold, color: GOLD }}>
                  {crowns.data.wins}× Club Crown winner
                </Txt>
                <Txt v="small">Last won in {monthName(crowns.data.last_month)}</Txt>
              </View>
            </View>
          ) : null}
        </View>
      </ScrollView>
      {tier ? (
        <PinnedBar>
          <Button style={{ flex: 1 }} label="Share to Instagram" icon={<ShareIcon color={colors.black} />} onPress={() => router.push(`/club/${c.slug}/share` as never)} />
        </PinnedBar>
      ) : (
        <PinnedBar>
          <Button style={{ flex: 1 }} label="Scan to bag it" onPress={() => router.push("/scan")} />
        </PinnedBar>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  card: { padding: 16, borderRadius: 20, backgroundColor: "#111", borderWidth: 1, borderColor: "#262626" },
});
