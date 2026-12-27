import { router } from "expo-router";
import type { ReactNode } from "react";
import { Pressable, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { colors } from "@/theme";
import { ChevronLeft } from "./icons";
import { Txt } from "./kit";

export function BackHeader({ title, right, clear }: { title?: string; right?: ReactNode; /** Lets the screen's own light show through. */ clear?: boolean }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={{ paddingTop: insets.top + 6, paddingHorizontal: 12, paddingBottom: 6, flexDirection: "row", alignItems: "center", gap: 6, backgroundColor: clear ? undefined : colors.black }}>
      <Pressable
        onPress={() => (router.canGoBack() ? router.back() : router.replace("/home"))}
        accessibilityRole="button"
        accessibilityLabel="Back"
        hitSlop={12}
        style={{ width: 44, height: 44, alignItems: "center", justifyContent: "center" }}
      >
        <ChevronLeft color={colors.white} size={26} />
      </Pressable>
      {title ? <Txt v="h2">{title}</Txt> : null}
      {right ? <View style={{ marginLeft: "auto", paddingRight: 4 }}>{right}</View> : null}
    </View>
  );
}
