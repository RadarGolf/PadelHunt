import { Pressable, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { colors, fonts } from "@/theme";
import { Txt } from "./kit";

/** Welcome steps after the photo: card, scan, win, map, account, home town, hunter, Free or Pro. */
export const WALK_STEPS = 8;

/** How far through the welcome you are, with Skip on the pages before sign-up. */
export function Steps({ at, onSkip }: { at: number; onSkip?: () => void }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[s.top, { paddingTop: insets.top + 6 }]} pointerEvents="box-none">
      <View style={s.bar} accessible accessibilityRole="progressbar" accessibilityLabel={`Step ${at} of ${WALK_STEPS}`}>
        {Array.from({ length: WALK_STEPS }, (_, i) => (
          <View key={i} style={[s.pip, i < at && { backgroundColor: colors.white }]} />
        ))}
      </View>
      {onSkip ? (
        <Pressable onPress={onSkip} accessibilityRole="button" accessibilityLabel="Skip to sign-up" style={s.skip}>
          <Txt style={{ fontFamily: fonts.bodySemi }}>Skip</Txt>
        </Pressable>
      ) : null}
    </View>
  );
}

const s = StyleSheet.create({
  top: { position: "absolute", top: 0, left: 0, right: 0, zIndex: 4, flexDirection: "row", paddingLeft: 24 },
  bar: { flex: 1, maxWidth: 280, height: 44, flexDirection: "row", alignItems: "center", gap: 5 },
  pip: { flex: 1, height: 4, borderRadius: 2, backgroundColor: "rgba(255,255,255,0.24)" },
  skip: { height: 44, marginLeft: "auto", paddingLeft: 18, paddingRight: 24, justifyContent: "center" },
});
