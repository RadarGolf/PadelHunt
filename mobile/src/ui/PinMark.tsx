import { StyleSheet, Text, View } from "react-native";
import { colors, fonts } from "@/theme";
import type { PinKind } from "./clubmap-types";
import { MetalCoin, initialsOf } from "./coin";

/** How big each pin's box is, halo included. */
export const PIN = { club: 40, other: 12, coin: 64 };

/**
 * Map pin. Clubs you can collect are small lights: orange, or gold for Gold clubs. Bagged ones carry
 * a tick, everything else is a grey dot. The chosen club shows its coin.
 */
export function PinMark({ kind, selected, name, tier }: { kind: PinKind; selected?: boolean; name: string; tier: "bronze" | "silver" | "gold" | null }) {
  if (selected) return <MetalCoin size={PIN.coin} tier={tier} initials={initialsOf(name)} />;
  if (kind === "other") return <View style={s.dot} />;
  const gold = kind === "gold";
  return (
    <View style={s.box}>
      <View style={[s.ring, { width: 40, height: 40, backgroundColor: gold ? "rgba(242,193,78,0.10)" : "rgba(241,96,1,0.12)" }]} />
      <View style={[s.ring, { width: 28, height: 28, backgroundColor: gold ? "rgba(242,193,78,0.26)" : "rgba(241,96,1,0.30)" }]} />
      {kind === "bagged" ? (
        <View style={s.bagged}>
          <Text style={s.tick}>✓</Text>
        </View>
      ) : (
        <View style={[s.core, { backgroundColor: gold ? "#FFD877" : "#FF7A2B" }]} />
      )}
    </View>
  );
}

const s = StyleSheet.create({
  box: { width: PIN.club, height: PIN.club, alignItems: "center", justifyContent: "center" },
  ring: { position: "absolute", borderRadius: 20 },
  core: { width: 14, height: 14, borderRadius: 7 },
  bagged: { width: 22, height: 22, borderRadius: 11, backgroundColor: colors.orangeHot, alignItems: "center", justifyContent: "center" },
  tick: { color: colors.black, fontFamily: fonts.bodyBold, fontSize: 13, lineHeight: 17 },
  dot: { width: 10, height: 10, borderRadius: 5, backgroundColor: "#8C8480", borderWidth: 1.5, borderColor: "#1D1D1D" },
});
