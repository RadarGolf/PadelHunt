import { LinearGradient } from "expo-linear-gradient";
import { router, type Href } from "expo-router";
import type { ReactNode } from "react";
import { Pressable, ScrollView, StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { colors, fonts, TAB_SPACE } from "@/theme";
import { GlassButton, PinnedBar } from "./club";
import { GamePhoto } from "./game";
import { ChevronLeft } from "./icons";
import { Txt, tap } from "./kit";
import { Ember } from "./light";
import { SAND, SOFT } from "./plan";
import { noWidow } from "./quest";


export const goBack = (home: Href) => (router.canGoBack() ? router.back() : router.replace(home));

export const BackGlass = ({ to }: { to: Href }) => (
  <GlassButton label="Back" onPress={() => goBack(to)}>
    <ChevronLeft color={colors.white} size={23} />
  </GlassButton>
);

/** Whatever a page has at its foot: something to say, then its buttons. */
function Foot({ said, children }: { said?: string | null; children: ReactNode }) {
  return (
    <PinnedBar>
      <View style={{ flex: 1, gap: 10 }}>
        {said ? (
          <Txt accessibilityRole="alert" style={{ textAlign: "center" }}>
            {noWidow(said)}
          </Txt>
        ) : null}
        {children}
      </View>
    </PinnedBar>
  );
}

/** A page with a title beside the back button, and maybe buttons held at the bottom. `tab` leaves room for the bottom bar. */
export function Page({ title, sub, home, right, bar, said, tall, tab, children }: { title: string; sub?: string; /** Where back goes when there's nothing behind it. */ home: Href; right?: ReactNode; bar?: ReactNode; said?: string | null; /** Two buttons in the bar. */ tall?: boolean; tab?: boolean; children: ReactNode }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={{ flex: 1, backgroundColor: colors.black }}>
      <Ember shift={110} />
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingTop: insets.top + 10, paddingHorizontal: 16, paddingBottom: insets.bottom + (tab ? TAB_SPACE + 24 : bar ? (tall ? 180 : 120) : 30) }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 14, marginBottom: sub ? 12 : 16 }}>
          <BackGlass to={home} />
          <Txt v="display" style={{ flex: 1, fontSize: 28, lineHeight: 33 }} numberOfLines={1} adjustsFontSizeToFit accessibilityRole="header">
            {title}
          </Txt>
          {right}
        </View>
        {sub ? <Txt style={{ color: SOFT, marginBottom: 18 }}>{noWidow(sub)}</Txt> : null}
        {children}
      </ScrollView>
      {bar ? <Foot said={said}>{bar}</Foot> : null}
    </View>
  );
}

/** A page under a club's photo, with the when over the what. */
export function PhotoPage({ photo, over, title, facts = [], sub, home, right, bar, said, tall, dim, children }: { photo: string | null; over?: string | null; title: string; facts?: (string | null)[]; /** One line under the title, such as the club. */ sub?: ReactNode; home: Href; right?: ReactNode; bar?: ReactNode; said?: string | null; tall?: boolean; /** It's been called off. */ dim?: boolean; children: ReactNode }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={{ flex: 1, backgroundColor: colors.black }}>
      <GamePhoto photo={photo} height={insets.top + 330} />
      {dim ? <View pointerEvents="none" style={{ position: "absolute", left: 0, right: 0, top: 0, height: insets.top + 330, backgroundColor: "rgba(8,6,6,0.62)" }} /> : null}
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingTop: insets.top + 172, paddingHorizontal: 16, paddingBottom: insets.bottom + (bar ? (tall ? 180 : 120) : 30) }}>
        {over ? <Txt style={{ fontFamily: fonts.bodySemi }}>{over}</Txt> : null}
        <Txt v="display" style={{ fontSize: 36, lineHeight: 41, marginTop: 2 }} accessibilityRole="header">
          {noWidow(title)}
        </Txt>
        {sub}
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 7, marginTop: facts.length ? 12 : 0, marginBottom: facts.length ? 26 : 18 }}>
          {facts.filter((f): f is string => !!f).map((f) => (
            <View key={f} style={[s.fact, dim && { backgroundColor: colors.white }]}>
              <Txt style={{ fontFamily: fonts.bodySemi, fontSize: 14, color: dim ? colors.black : colors.white }}>{f}</Txt>
            </View>
          ))}
        </View>
        {children}
      </ScrollView>
      {bar ? <Foot said={said}>{bar}</Foot> : null}
      <View pointerEvents="box-none" style={{ position: "absolute", top: insets.top + 10, left: 16, right: 16, flexDirection: "row", justifyContent: "space-between" }}>
        <BackGlass to={home} />
        {right}
      </View>
    </View>
  );
}

/** The app's one hot surface: for the thing that has just happened, or is about to. */
export function Hot({ style, children }: { style?: StyleProp<ViewStyle>; children: ReactNode }) {
  return (
    <View style={[{ borderRadius: 28, overflow: "hidden" }, style]}>
      <LinearGradient colors={["#C10801", "#D94A00"]} style={[StyleSheet.absoluteFill, { zIndex: -1 }]} />
      {children}
    </View>
  );
}

/** A dark card that holds rows. */
export const Card = ({ style, children }: { style?: StyleProp<ViewStyle>; children: ReactNode }) => <View style={[s.card, style]}>{children}</View>;
export const Rule = () => <View style={{ height: 1, backgroundColor: "#2C2320" }} />;

/** One line inside a card: an icon or a face, what it is, and what you can do about it. */
export function Row({ front, title, line, right, onPress, hint }: { front?: ReactNode; title: string; line?: string | null; right?: ReactNode; onPress?: () => void; hint?: string }) {
  const inside = (
    <>
      {front}
      <View style={{ flex: 1 }}>
        <Txt style={{ fontFamily: fonts.bodySemi, fontSize: 16.5 }} numberOfLines={2}>
          {title}
        </Txt>
        {line ? <Txt style={{ fontSize: 14.5, color: SAND }}>{line}</Txt> : null}
      </View>
      {right}
    </>
  );
  if (!onPress) return <View style={s.row}>{inside}</View>;
  return (
    <Pressable
      onPress={() => {
        tap();
        onPress();
      }}
      accessibilityRole="button"
      accessibilityLabel={[title, line].filter(Boolean).join(". ")}
      accessibilityHint={hint}
      style={({ pressed }) => [s.row, { opacity: pressed ? 0.75 : 1 }]}
    >
      {inside}
    </Pressable>
  );
}

/** An icon in a dark circle, at the front of a row. */
export const RoundIcon = ({ hot, size = 46, children }: { hot?: boolean; size?: number; children: ReactNode }) =>
  hot ? (
    <Hot style={{ width: size, height: size, borderRadius: size / 2, alignItems: "center", justifyContent: "center" }}>{children}</Hot>
  ) : (
    <View style={{ width: size, height: size, borderRadius: size / 2, alignItems: "center", justifyContent: "center", backgroundColor: "#2A211E" }}>{children}</View>
  );

export const Label = ({ children, style }: { children: string; style?: StyleProp<ViewStyle> }) => (
  <View style={[{ marginTop: 24, marginBottom: 10 }, style]}>
    <Txt style={{ fontFamily: fonts.bodySemi, fontSize: 15 }} accessibilityRole="header">
      {children}
    </Txt>
  </View>
);
/** A quiet line of small print. */
export const Small = ({ children, left }: { children: string; left?: boolean }) => (
  <Txt style={{ fontSize: 14.5, lineHeight: 21, color: SAND, textAlign: left ? "left" : "center", marginTop: 18, paddingHorizontal: left ? 4 : 24 }}>{noWidow(children)}</Txt>
);

/** Two buttons side by side, or one on its own, sharing the width. */
export const Pair = ({ children }: { children: ReactNode }) => <View style={{ flexDirection: "row", gap: 10 }}>{children}</View>;

const s = StyleSheet.create({
  fact: { height: 32, paddingHorizontal: 13, borderRadius: 16, justifyContent: "center", backgroundColor: "#2A211E" },
  card: { borderRadius: 26, backgroundColor: colors.card, paddingHorizontal: 18, paddingVertical: 4 },
  row: { flexDirection: "row", alignItems: "center", gap: 14, minHeight: 68, paddingVertical: 10 },
});
