import { Image, View } from "react-native";

/** PADELHUNT in the logo's lettering. The full mark is 1924 x 159. */
export function Wordmark({ width = 184 }: { width?: number }) {
  const h = (width * 159) / 1924;
  return (
    <View style={{ flexDirection: "row", width, height: h }} accessible accessibilityRole="image" accessibilityLabel="PadelHunt">
      <Image source={require("../../assets/wordmark-padel.png")} style={{ width: h * (1053 / 159), height: h }} alt="" />
      <Image source={require("../../assets/wordmark-hunt.png")} style={{ width: h * (871 / 159), height: h }} alt="" />
    </View>
  );
}
