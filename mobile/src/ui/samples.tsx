import { Image, View, type StyleProp, type ViewStyle } from "react-native";

/** Four hunters for pages that explain things before there's anyone real to show. */
const FULL = {
  amy: require("../../assets/hunters/h-amy.webp"),
  you: require("../../assets/hunters/h-you.webp"),
  jon: require("../../assets/hunters/h-jon.webp"),
  zoe: require("../../assets/hunters/h-zoe.webp"),
} as const;
const HEADS = [require("../../assets/hunters/f-amy.webp"), require("../../assets/hunters/f-jon.webp"), require("../../assets/hunters/f-gin.webp")];
export type Sample = keyof typeof FULL;
const RATIO = 457 / 797;

export const SampleHunter = ({ who, height, style }: { who: Sample; height: number; style?: StyleProp<ViewStyle> }) => (
  <View style={[{ width: height * RATIO, height }, style]} pointerEvents="none">
    <Image source={FULL[who]} style={{ width: "100%", height: "100%" }} resizeMode="contain" alt="" />
  </View>
);

/** Side by side, all the same height. */
export function SampleRow({ who, height, step }: { who: Sample[]; height: number; step: number }) {
  const w = height * RATIO;
  return (
    <View style={{ height, width: w + step * (who.length - 1), alignSelf: "center" }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {who.map((p, i) => (
        <SampleHunter key={p} who={p} height={height} style={{ position: "absolute", left: i * step, zIndex: i }} />
      ))}
    </View>
  );
}

export const SampleFaces = ({ ring }: { ring: string }) => (
  <View style={{ flexDirection: "row", justifyContent: "center" }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
    {HEADS.map((h, i) => (
      <View key={i} style={{ width: 52, height: 52, borderRadius: 26, marginLeft: i ? -12 : 0, borderWidth: 2, borderColor: ring, backgroundColor: "#7A3216", overflow: "hidden" }}>
        <Image source={h} style={{ width: 48, height: 48 }} alt="" />
      </View>
    ))}
  </View>
);
