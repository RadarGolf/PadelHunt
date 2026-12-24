import type { ComponentRef, ReactNode, Ref } from "react";
import { StyleSheet, TextInput, View, type TextInputProps } from "react-native";
import { colors, fonts } from "@/theme";
import { Kicker } from "./kit";

export type InputRef = ComponentRef<typeof TextInput>;

export function Field({ label, style, inputRef, beside, ...rest }: TextInputProps & { label: string; inputRef?: Ref<InputRef>; /** Something small to the right of the box. */ beside?: ReactNode }) {
  const box = <TextInput ref={inputRef} placeholderTextColor={colors.grey} accessibilityLabel={label} {...rest} style={[s.input, beside ? { flex: 1 } : null, style]} />;
  return (
    <View style={{ gap: 6 }}>
      <Kicker style={{ color: "#CBBFB8" }}>{label}</Kicker>
      {beside ? (
        <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
          {box}
          {beside}
        </View>
      ) : (
        box
      )}
    </View>
  );
}

const s = StyleSheet.create({
  input: {
    height: 58,
    borderRadius: 20,
    backgroundColor: "rgba(255,255,255,0.09)",
    color: colors.white,
    paddingHorizontal: 16,
    fontFamily: fonts.bodyMedium,
    fontSize: 17,
  },
});
