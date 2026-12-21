import { Pressable, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { colors, fonts } from "@/theme";
import { Txt } from "./kit";

/** Walkthrough steps after the splash: map, practice, reveal, how it works, account, about you, hunter, Pro. */
export const WALK_STEPS = 8;

/** The walkthrough's progress dots, with Skip on the screens before sign-up. */
export function Steps({ at, onSkip }: { at: number; onSkip?: () => void }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[s.top, { paddingTop: insets.top + 10 }]} accessibilityLabel={`Step ${at} of ${WALK_STEPS}`}>
      <View style={{ flexDirection: "row", gap: 6 }}>
        {Array.from({ length: WALK_STEPS }, (_, i) => i + 1).map((i) => (
          <View key={i} style={[s.pip, i <= at && s.pipOn, i === at && { width: 22 }]} />
        ))}
      </View>
      {onSkip ? (
        <Pressable onPress={onSkip} accessibilityRole="button" accessibilityLabel="Skip to sign-up" hitSlop={12}>
          <Txt style={{ fontFamily: fonts.bodySemi, color: colors.grey }}>Skip</Txt>
        </Pressable>
      ) : null}
    </View>
  );
}

const s = StyleSheet.create({
  top: { position: "absolute", top: 0, left: 0, right: 0, zIndex: 2, flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingHorizontal: 20 },
  pip: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.greyDark },
  pipOn: { backgroundColor: colors.orange },
});
