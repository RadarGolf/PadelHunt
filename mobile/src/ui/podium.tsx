import { LinearGradient } from "expo-linear-gradient";
import { Image, Pressable, View } from "react-native";
import Animated from "react-native-reanimated";
import Svg, { Defs, LinearGradient as SvgGradient, Path, Stop } from "react-native-svg";
import type { CrownRow, Figure as FigureArt } from "@/lib/data";
import { Bob, GOLD } from "@/ui/club";
import { rise } from "@/ui/motion";
import { Txt } from "@/ui/kit";
import { colors, fonts } from "@/theme";
import { openHunter } from "@/lib/hunter";

/** Saved character pictures are 576 × 1024. */
export const ART = 576 / 1024;

/** How tall each step stands, and the hunter on it. */
const STEP = { 1: { step: 122, hunter: 236 }, 2: { step: 72, hunter: 196 }, 3: { step: 54, hunter: 190 } } as const;

/** A hunter on the podium: their saved character, or a big initial when they haven't made one. */
export function Hunter({ handle, full, height }: { handle: string; full: string | null; height: number }) {
  if (full) return <Image source={{ uri: full }} style={{ height, width: height * ART }} resizeMode="contain" accessibilityIgnoresInvertColors />;
  return (
    <View style={{ height, width: height * ART, alignItems: "center", justifyContent: "flex-end", paddingBottom: 8 }}>
      <View
        style={{
          width: height * 0.36,
          height: height * 0.36,
          borderRadius: height,
          backgroundColor: colors.panel2,
          borderWidth: 2,
          borderColor: colors.greyDark,
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <Txt style={{ fontFamily: fonts.display, fontSize: height * 0.16 }}>{handle.slice(0, 1).toUpperCase()}</Txt>
      </View>
    </View>
  );
}

/**
 * The top three standing on gold steps (2nd left, 1st centre, 3rd right), with a crown bobbing over
 * the leader once they've enough visits to take it. `size` scales the whole thing.
 */
export function Podium({ rows, figures, size = 1, min }: { rows: CrownRow[]; figures: Map<string, FigureArt>; size?: number; min: number }) {
  const order = [rows[1], rows[0], rows[2]];
  return (
    <View style={{ flexDirection: "row", alignItems: "flex-end", justifyContent: "center", gap: 5 }}>
      {order.map((r, i) => {
        const place = (i === 1 ? 1 : i === 0 ? 2 : 3) as 1 | 2 | 3;
        const st = STEP[place];
        const leads = place === 1 && !!r && r.visits >= min;
        return (
          <Animated.View key={place} entering={rise(place * 90, 700)} style={{ alignItems: "center", width: 118 * size }}>
            {r ? (
              <Pressable
                onPress={() => openHunter(r.handle, r.me)}
                accessibilityRole="button"
                accessibilityLabel={`${place}. ${r.me ? "You" : r.handle}, ${r.visits} visits`}
                style={{ alignItems: "center", zIndex: 1, marginBottom: -10 * size }}
              >
                {leads ? (
                  <Bob style={{ marginBottom: -14 * size, zIndex: 2 }}>
                    <Crown size={46 * size} />
                  </Bob>
                ) : null}
                <Hunter handle={r.handle} full={figures.get(r.handle)?.full ?? null} height={st.hunter * size} />
              </Pressable>
            ) : null}
            <LinearGradient
              colors={["#FFE6A6", "#C98B25", "#8B5A14"]}
              locations={[0, 0.7, 1]}
              style={{
                width: "100%",
                height: st.step * size,
                borderRadius: 22 * size,
                borderBottomLeftRadius: 8,
                borderBottomRightRadius: 8,
                alignItems: "center",
                paddingTop: (place === 3 ? 6 : 14) * size,
              }}
            >
              <Txt style={{ fontFamily: fonts.bodySemi, fontSize: (place === 3 ? 20 : 26) * size, lineHeight: (place === 3 ? 22 : 28) * size, color: "#2B1804" }}>{place}</Txt>
              {r ? (
                <Txt style={{ fontFamily: fonts.bodyMedium, fontSize: 14, lineHeight: 18, color: "#2B1804" }}>{`${r.visits} ${r.visits === 1 ? "visit" : "visits"}`}</Txt>
              ) : null}
            </LinearGradient>
            <Txt style={{ fontFamily: fonts.bodySemi, fontSize: 15, lineHeight: 20, marginTop: 6 }} numberOfLines={1}>
              {r ? (r.me ? "You" : r.handle) : " "}
            </Txt>
          </Animated.View>
        );
      })}
    </View>
  );
}

/** A filled gold crown. */
export function Crown({ size = 40 }: { size?: number }) {
  return (
    <Svg width={size} height={(size * 40) / 48} viewBox="0 0 48 40">
      <Defs>
        <SvgGradient id="crown" x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0" stopColor="#FFF0BE" />
          <Stop offset="0.45" stopColor={GOLD} />
          <Stop offset="1" stopColor="#A86A12" />
        </SvgGradient>
      </Defs>
      <Path fill="url(#crown)" d="M5 34 2 11.5a2 2 0 0 1 3.2-1.9L14 16.5 22.2 3.2a2.1 2.1 0 0 1 3.6 0L34 16.5l8.8-6.9A2 2 0 0 1 46 11.5L43 34a3 3 0 0 1-3 2.6H8A3 3 0 0 1 5 34Z" />
    </Svg>
  );
}
