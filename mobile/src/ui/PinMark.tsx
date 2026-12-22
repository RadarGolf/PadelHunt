import { StyleSheet, Text, View } from "react-native";
import { colors, fonts } from "@/theme";

/** Map pin. Partner clubs are dark coins with an orange ring; bagged ones are solid orange; others are small grey dots. */
export function PinMark({ kind, selected }: { kind: "bagged" | "partner" | "other"; selected?: boolean }) {
  if (kind === "other")
    return <View style={[s.dot, selected && { transform: [{ scale: 1.6 }], borderColor: colors.white }]} />;
  return (
    <View style={[s.coin, kind === "bagged" ? s.bagged : s.partner, selected && s.sel]}>
      {kind === "bagged" ? <Text style={s.tick}>✓</Text> : <View style={s.core} />}
    </View>
  );
}

const s = StyleSheet.create({
  dot: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.greyDim, borderWidth: 1.5, borderColor: "#1d1d1d" },
  coin: { width: 26, height: 26, borderRadius: 13, alignItems: "center", justifyContent: "center", borderWidth: 2.5 },
  partner: { backgroundColor: colors.panel2, borderColor: colors.orange },
  bagged: { backgroundColor: colors.orange, borderColor: colors.sand },
  sel: { transform: [{ scale: 1.3 }], borderColor: colors.white },
  core: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.orange },
  tick: { color: colors.black, fontFamily: fonts.bodyBold, fontSize: 13, marginTop: -1 },
});
