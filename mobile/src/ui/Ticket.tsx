import type { ReactNode } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { colors, fonts } from "@/theme";
import { Txt, tap } from "./kit";
import { noWidow } from "./quest";

const STUB = 100;

/** Something you've won and can use, torn from a roll: the prize, who it's from, and one thing to do with it. */
export function Ticket({ title, from, action, onPress, held, ground = "#0B0706", right, children }: { title: string; from: string; action?: string; onPress?: () => void; /** Not yours to use yet, so it stays dark. */ held?: boolean; /** The colour behind it, for the two notches. */ ground?: string; /** A picture at the end, in place of an action. */ right?: ReactNode; children?: ReactNode }) {
  const ink = held ? colors.white : "#1A0C04";
  return (
    <Pressable
      disabled={!onPress}
      onPress={() => {
        tap();
        onPress?.();
      }}
      accessibilityRole={onPress ? "button" : undefined}
      accessibilityLabel={[title, from, action].filter(Boolean).join(". ")}
      style={({ pressed }) => [s.ticket, { backgroundColor: held ? "#2A2320" : colors.sand, transform: [{ scale: pressed ? 0.98 : 1 }] }]}
    >
      <View style={{ flex: 1, paddingVertical: 14, gap: 2 }}>
        <Txt style={{ fontFamily: fonts.bodySemi, fontSize: 19, lineHeight: 23, letterSpacing: -0.4, color: ink }} numberOfLines={3}>{noWidow(title)}</Txt>
        <Txt style={{ fontSize: 15, lineHeight: 20, color: held ? "#D9CDC5" : ink }} numberOfLines={2}>{noWidow(from)}</Txt>
        {children}
      </View>
      {right && !action ? <View style={{ paddingRight: 14, paddingLeft: 8 }}>{right}</View> : null}
      {action ? (
        <View style={[s.stub, { borderColor: held ? "rgba(255,255,255,0.3)" : "rgba(26,12,4,0.35)" }]}>
          <Txt style={{ fontFamily: fonts.bodySemi, fontSize: 15, color: ink }} numberOfLines={1}>{action}</Txt>
        </View>
      ) : null}
      {action ? <View style={[s.notch, { top: -9, backgroundColor: ground }]} /> : null}
      {action ? <View style={[s.notch, { bottom: -9, backgroundColor: ground }]} /> : null}
    </Pressable>
  );
}

const s = StyleSheet.create({
  ticket: { flexDirection: "row", alignItems: "center", borderRadius: 22, paddingLeft: 18, minHeight: 76, overflow: "hidden" },
  stub: { width: STUB, alignSelf: "stretch", marginVertical: 12, marginLeft: 12, borderLeftWidth: 2, borderStyle: "dashed", alignItems: "center", justifyContent: "center", paddingHorizontal: 8 },
  notch: { position: "absolute", right: STUB - 10, width: 18, height: 18, borderRadius: 9 },
});
