import { LinearGradient } from "expo-linear-gradient";
import { Image, Pressable, View } from "react-native";
import Svg, { Circle, Defs, LinearGradient as SvgGradient, Path, Stop } from "react-native-svg";
import type { CrownRow, Figure as FigureArt } from "@/lib/data";
import { Bob, GOLD } from "@/ui/club";
import { Txt } from "@/ui/kit";
import { colors, fonts } from "@/theme";
import { openHunter } from "@/lib/hunter";

/** Saved character pictures are 576 × 1024. */
const ART = 576 / 1024;

const STEP = {
  1: { face: [GOLD, "#B8860B"], text: "#2A1C02", h: 1 },
  2: { face: ["#E4E7EC", "#8E949C"], text: "#1A1A1A", h: 0.72 },
  3: { face: ["#D9A273", "#8A5530"], text: "#24140A", h: 0.56 },
} as const;

/** A hunter on the podium: their saved character, or a big initial when they haven't made one. */
function Hunter({ handle, full, height }: { handle: string; full: string | null; height: number }) {
  if (full)
    return <Image source={{ uri: full }} style={{ height, width: height * ART }} resizeMode="contain" accessibilityIgnoresInvertColors />;
  return (
    <View style={{ height, width: height * ART, alignItems: "center", justifyContent: "flex-end", paddingBottom: 8 }}>
      <View style={{ width: height * 0.36, height: height * 0.36, borderRadius: height, backgroundColor: colors.panel2, borderWidth: 2, borderColor: colors.greyDark, alignItems: "center", justifyContent: "center" }}>
        <Txt style={{ fontFamily: fonts.display, fontSize: height * 0.16 }}>{handle.slice(0, 1).toUpperCase()}</Txt>
      </View>
    </View>
  );
}

/**
 * The top three standing on a gold, silver and bronze podium (2nd left, 1st centre, 3rd right),
 * with a crown bobbing over the leader. `size` scales the whole thing (1 = full Crown page).
 */
export function Podium({ rows, figures, size = 1, min }: { rows: CrownRow[]; figures: Map<string, FigureArt>; size?: number; min: number }) {
  const order = [rows[1], rows[0], rows[2]];
  const block = 120 * size;
  return (
    <View style={{ flexDirection: "row", alignItems: "flex-end", justifyContent: "center", gap: 4 * size }} accessible
      accessibilityLabel={rows.slice(0, 3).map((r) => `${r.rank}: ${r.me ? "you" : r.handle}, ${r.visits} scans`).join(". ")}>
      {order.map((r, i) => {
        const place = (i === 1 ? 1 : i === 0 ? 2 : 3) as 1 | 2 | 3;
        const st = STEP[place];
        const figH = (place === 1 ? 250 : place === 2 ? 210 : 200) * size;
        return (
          <View key={place} style={{ alignItems: "center", width: (place === 1 ? 128 : 112) * size }}>
            {r ? (
              <View style={{ alignItems: "center" }}>
                {place === 1 && r.visits >= min ? (
                  <Bob style={{ position: "absolute", top: -26 * size, zIndex: 2 }}>
                    <Crown size={40 * size} />
                  </Bob>
                ) : null}
                {place === 1 ? (
                  <View pointerEvents="none" style={{ position: "absolute", bottom: 0, width: figH * 0.9, height: figH * 0.9, borderRadius: figH, backgroundColor: "rgba(242,193,78,0.22)" }} />
                ) : null}
                <Pressable onPress={() => openHunter(r.handle, r.me)} accessibilityRole="button" accessibilityLabel={r.me ? "You" : `@${r.handle}'s profile`}>
                  <Hunter handle={r.handle} full={figures.get(r.handle)?.full ?? null} height={figH} />
                </Pressable>
              </View>
            ) : (
              <View style={{ height: figH * 0.4 }} />
            )}
            <LinearGradient colors={[...st.face]} style={{ width: "100%", height: block * st.h, borderTopLeftRadius: 10 * size, borderTopRightRadius: 10 * size, alignItems: "center", paddingTop: 8 * size, gap: 2 }}>
              <Txt style={{ fontFamily: fonts.display, fontSize: 30 * size, color: st.text }}>{place}</Txt>
              {r && size >= 0.8 ? (
                <>
                  <Txt style={{ fontFamily: fonts.bodyBold, fontSize: 13, color: st.text }} numberOfLines={1}>{r.me ? "you" : r.handle}</Txt>
                  <Txt style={{ fontFamily: fonts.bodyMedium, fontSize: 11, color: st.text }}>{r.visits} scans</Txt>
                </>
              ) : null}
            </LinearGradient>
          </View>
        );
      })}
    </View>
  );
}

/** A filled gold crown. */
export function Crown({ size = 40 }: { size?: number }) {
  return (
    <Svg width={size} height={size * 0.8} viewBox="0 0 40 32">
      <Defs>
        <SvgGradient id="crown" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor="#FFE7A3" />
          <Stop offset="0.55" stopColor={GOLD} />
          <Stop offset="1" stopColor="#C8901E" />
        </SvgGradient>
      </Defs>
      <Path d="M2 8l9 8 9-14 9 14 9-8-4 22H6z" fill="url(#crown)" stroke="#8A6212" strokeWidth={1.2} strokeLinejoin="round" />
      <Circle cx="20" cy="22" r="2.6" fill={colors.red} />
    </Svg>
  );
}
