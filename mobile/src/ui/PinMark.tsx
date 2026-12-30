import { StyleSheet, Text, View } from "react-native";
import { colors, fonts } from "@/theme";
import type { PinKind, PinNote } from "./clubmap-types";
import { Face } from "./club";
import { MetalCoin, initialsOf } from "./coin";

/** How big each pin's box is, halo included. */
export const PIN = { club: 40, other: 12, coin: 64 };

export const noteKey = (n: PinNote | undefined) => (!n ? "" : n.kind === "game" ? `${n.day}${n.time}` : n.handle);
export const noteWords = (n: PinNote | undefined, club: string) => (!n ? club : n.kind === "game" ? `${club}. You're playing here, ${n.day} at ${n.time}` : `${club}. ${n.handle} is playing here`);

/**
 * Map pin. Clubs you can collect are small lights: orange, or gold for Gold clubs. Bagged ones carry
 * a tick, everything else is a grey dot. The chosen club shows its coin.
 */
export function PinMark({ kind, selected, name, slug, tier, note }: { kind: PinKind; slug: string; selected?: boolean; name: string; tier: "bronze" | "silver" | "gold" | null; note?: PinNote }) {
  if (selected) return <MetalCoin size={PIN.coin} tier={tier} initials={initialsOf(name)} club={slug} />;
  if (note?.kind === "game")
    return (
      <View style={s.game}>
        <Text style={s.gameDay}>{note.day}</Text>
        <Text style={s.gameTime}>{note.time}</Text>
      </View>
    );
  if (note)
    return (
      <View style={s.friend}>
        <Face handle={note.handle} head={note.head} size={42} ground="#7A3216" />
      </View>
    );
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
  game: { width: 60, height: 60, borderRadius: 30, backgroundColor: colors.white, borderWidth: 4, borderColor: "rgba(241,96,1,0.55)", alignItems: "center", justifyContent: "center" },
  gameDay: { fontFamily: fonts.bodyMedium, fontSize: 12, lineHeight: 15, color: "#333" },
  gameTime: { fontFamily: fonts.bodySemi, fontSize: 15, lineHeight: 18, letterSpacing: -0.3, color: colors.black },
  friend: { width: 48, height: 48, borderRadius: 24, backgroundColor: colors.white, alignItems: "center", justifyContent: "center" },
  dot: { width: 10, height: 10, borderRadius: 5, backgroundColor: "#8C8480", borderWidth: 1.5, borderColor: "#1D1D1D" },
});
