import { LinearGradient } from "expo-linear-gradient";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { boostNow, getBoosts, getProMultiplier, timesLabel, useLoad, type Club } from "@/lib/data";
import { countdown } from "@/lib/hours";
import { GOLD, openDirections } from "@/ui/club";
import { ClubPage } from "@/ui/club-page";
import { Button, Kicker, Txt } from "@/ui/kit";
import { colors, fonts } from "@/theme";

/** A Gold club's Double XP week: how long is left and what pays double. */
export default function DoubleXpScreen() {
  return <ClubPage gold close>{(c) => <Sheet c={c} />}</ClubPage>;
}

function Sheet({ c }: { c: Club }) {
  const insets = useSafeAreaInsets();
  const boosts = useLoad(getBoosts, []);
  const proX = useLoad(getProMultiplier, []);
  const boost = boostNow(boosts.data, c.slug);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(t);
  }, []);
  if (!boost)
    return (
      <View style={{ padding: 20, gap: 12 }}>
        <Txt v="title">No Double XP right now</Txt>
        <Txt v="small">{boosts.loading ? "Checking…" : "This club's Double XP week has ended. Gold clubs run a few each year, so keep an eye on the map."}</Txt>
      </View>
    );
  const left = countdown(boost.endsAt, now);
  const x = `${boost.multiplier}×`;
  const rows = [
    ["First scan here", "Bags the club"],
    ["Repeat visit", "Once a day"],
    ["Crown race", "Each day still counts once"],
  ];
  return (
    <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: insets.bottom + 24, gap: 18 }}>
      <LinearGradient colors={[colors.red, colors.orangeHot]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ borderRadius: 24, padding: 22, gap: 6 }}>
        <Kicker style={{ color: colors.black }}>Double XP week</Kicker>
        <Txt accessibilityRole="header" style={{ fontFamily: fonts.display, fontSize: 72, lineHeight: 80, color: GOLD, textShadowColor: "rgba(0,0,0,0.55)", textShadowOffset: { width: 0, height: 3 }, textShadowRadius: 0 }}>{x}</Txt>
        <Txt style={{ fontFamily: fonts.bodyBold, color: colors.black, fontSize: 17 }}>Every scan at {c.name} pays {boost.multiplier === 2 ? "double" : x} XP</Txt>
        <View style={{ flexDirection: "row", gap: 8, marginTop: 10 }} accessible accessibilityLabel={`Ends in ${left.d} days, ${left.h} hours, ${left.m} minutes`}>
          {[[left.d, "days"], [left.h, "hrs"], [left.m, "mins"]].map(([n, u]) => (
            <View key={u} style={{ minWidth: 64, alignItems: "center", paddingVertical: 8, borderRadius: 12, backgroundColor: "rgba(0,0,0,0.75)" }}>
              <Txt style={{ fontFamily: fonts.display, fontSize: 22 }}>{String(n).padStart(2, "0")}</Txt>
              <Txt v="mono" style={{ fontSize: 11 }}>{u}</Txt>
            </View>
          ))}
        </View>
      </LinearGradient>
      <View style={{ borderRadius: 20, backgroundColor: "#111", borderWidth: 1, borderColor: "#262626" }}>
        {rows.map(([a, b], i) => (
          <View key={a} style={{ flexDirection: "row", alignItems: "center", padding: 16, borderTopWidth: i ? 1 : 0, borderTopColor: colors.line }}>
            <View style={{ flex: 1 }}>
              <Txt style={{ fontFamily: fonts.bodySemi }}>{a}</Txt>
              <Txt v="small">{b}</Txt>
            </View>
            <Txt style={{ fontFamily: fonts.display, fontSize: 20, color: i === 2 ? colors.grey : GOLD }}>{i === 2 ? "1×" : x} XP</Txt>
          </View>
        ))}
      </View>
      <Txt v="small">Ends {new Date(boost.endsAt).toLocaleString("en-GB", { weekday: "long", hour: "2-digit", minute: "2-digit", timeZone: "Europe/London" })}. Hunter Pro&apos;s {timesLabel(proX.data ?? 2)} stacks on top.</Txt>
      <View style={{ flexDirection: "row", gap: 10 }}>
        <Button kind="secondary" style={{ flex: 1 }} label="Directions" onPress={() => openDirections(c)} />
        <Button style={{ flex: 1 }} label="Scan" onPress={() => router.push("/scan")} />
      </View>
    </ScrollView>
  );
}
