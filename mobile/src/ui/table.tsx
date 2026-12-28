import { Pressable, StyleSheet, View } from "react-native";
import { colors, fonts } from "@/theme";
import { Face } from "./club";
import { Txt, tap } from "./kit";
import { Hot } from "./Page";
import { SAND } from "./plan";

type Row = { key: string; rank: number; name: string; head: string | null; ours: boolean; w: number; d: number; l: number; pts: number; onPress?: () => void };

/** A league table: place, who, won, drawn, lost and points. Yours is the hot row. */
export function Table({ who, rows }: { who: "Hunter" | "Crew"; rows: Row[] }) {
  return (
    <View style={s.table}>
      <View style={s.head} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <Txt style={[s.th, { flex: 1, textAlign: "left", paddingLeft: 32 }]}>{who}</Txt>
        <Txt style={s.th}>W</Txt>
        <Txt style={s.th}>D</Txt>
        <Txt style={s.th}>L</Txt>
        <Txt style={[s.th, s.pts]}>Pts</Txt>
      </View>
      {rows.map((r) => {
        const inside = (
          <>
            <Txt style={s.rank}>{r.rank}</Txt>
            <Face handle={r.name} head={r.head} size={34} ground="#7A3216" />
            <Txt style={{ flex: 1, fontFamily: fonts.bodySemi, fontSize: 15.5, lineHeight: 20 }} numberOfLines={2}>
              {r.name}
            </Txt>
            <Txt style={s.n}>{r.w}</Txt>
            <Txt style={s.n}>{r.d}</Txt>
            <Txt style={s.n}>{r.l}</Txt>
            <Txt style={[s.n, s.pts, { fontFamily: fonts.bodyBold, fontSize: 20 }]}>{r.pts}</Txt>
          </>
        );
        const label = `${r.rank}. ${r.name}. Won ${r.w}, drawn ${r.d}, lost ${r.l}. ${r.pts} points`;
        const row = r.ours ? <Hot style={[s.row, { borderRadius: 20 }]}>{inside}</Hot> : <View style={s.row}>{inside}</View>;
        return r.onPress ? (
          <Pressable
            key={r.key}
            onPress={() => {
              tap();
              r.onPress!();
            }}
            accessibilityRole="button"
            accessibilityLabel={label}
            style={({ pressed }) => ({ opacity: pressed ? 0.8 : 1 })}
          >
            {row}
          </Pressable>
        ) : (
          <View key={r.key} accessible accessibilityLabel={label}>
            {row}
          </View>
        );
      })}
    </View>
  );
}

const s = StyleSheet.create({
  table: { padding: 8, borderRadius: 30, backgroundColor: "rgba(12,5,3,0.86)" },
  head: { flexDirection: "row", alignItems: "center", gap: 8, height: 36, paddingLeft: 12, paddingRight: 14 },
  th: { width: 21, textAlign: "center", fontSize: 14, color: SAND },
  row: { flexDirection: "row", alignItems: "center", gap: 8, minHeight: 62, paddingVertical: 8, paddingLeft: 12, paddingRight: 14 },
  rank: { width: 16, textAlign: "center", fontFamily: fonts.bodySemi, fontSize: 17 },
  n: { width: 21, textAlign: "center", fontFamily: fonts.bodyMedium, fontSize: 16, color: colors.white },
  pts: { width: 38, textAlign: "right" },
});
