import type { ComponentRef, Ref } from "react";
import { StyleSheet, TextInput, View, type TextInputProps } from "react-native";
import { colors, fonts, radius } from "@/theme";
import { Kicker } from "./kit";

export type InputRef = ComponentRef<typeof TextInput>;

export function Field({ label, style, inputRef, ...rest }: TextInputProps & { label: string; inputRef?: Ref<InputRef> }) {
  return (
    <View style={{ gap: 6 }}>
      <Kicker style={{ color: colors.grey }}>{label}</Kicker>
      <TextInput ref={inputRef} placeholderTextColor={colors.greyDim} accessibilityLabel={label} {...rest} style={[s.input, style]} />
    </View>
  );
}

const s = StyleSheet.create({
  input: {
    height: 56,
    borderRadius: radius.md,
    backgroundColor: colors.panel2,
    borderWidth: 1,
    borderColor: "rgba(249,249,249,0.14)",
    color: colors.white,
    paddingHorizontal: 16,
    fontFamily: fonts.body,
    fontSize: 17,
  },
});
