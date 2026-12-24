import { LinearGradient } from "expo-linear-gradient";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAuth } from "@/lib/auth";
import { getPasses, monthName, useLoad, type Pass as PassData } from "@/lib/data";
import { openTab } from "@/lib/nav";
import { BackHeader } from "@/ui/Header";
import { Button, ErrorNote, Loading, Txt, tap } from "@/ui/kit";
import { Ember } from "@/ui/light";
import { EASE } from "@/ui/motion";
import { PASS_H, PASS_TOP, Pass, passColour } from "@/ui/Pass";
import { noWidow } from "@/ui/quest";
import { colors, radius } from "@/theme";

const TUCK = 46; // how far each waiting pass peeks out below the one you're showing
const GAP = 32;
const LAST = 104; // how much of the last waiting pass shows before it fades out
const HEADER = 56;

const noteFor = (p: PassData) =>
  p.kind === "crown" ? (p.until ? `Until ${new Date(p.until).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}` : p.month ? monthName(p.month) : "Crown") : "Today";
const keyOf = (p: PassData) => `${p.kind}-${p.slug}-${p.id ?? ""}`;

/** Pass wallet (Sam, 21 Dec): your live passes stacked like cards. Tap one and it comes to the front, ready to show. */
export default function Passes() {
  const insets = useSafeAreaInsets();
  const { session } = useAuth();
  const passes = useLoad(() => (session ? getPasses() : Promise.resolve({ ready: [], later: [] })), [session?.user.id]);
  const [picked, setPicked] = useState<string | null>(null);
  // The newest pass sits at the front of the pile, where all of it can be read.
  const live = [...(passes.data?.ready ?? [])].reverse();
  const later = passes.data?.later ?? [];
  // A lone pass is always the one you're showing.
  const front = live.length === 1 ? 0 : live.findIndex((p) => keyOf(p) === picked);
  const n = live.length;
  const height = n === 0 ? 0 : front < 0 ? (n - 1) * PASS_TOP + PASS_H : n === 1 ? PASS_H : PASS_H + GAP + (n - 2) * TUCK + LAST;

  return (
    <View style={{ flex: 1, backgroundColor: colors.black }}>
      <Ember shift={60} strength={0.8} />
      <BackHeader clear />
      <ScrollView contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: insets.bottom + 32 }}>
        <Txt v="display" accessibilityRole="header" style={{ height: HEADER, marginLeft: 4 }}>
          Passes
        </Txt>
        {passes.error ? <ErrorNote message={passes.error} onRetry={passes.reload} /> : null}
        {passes.loading && !passes.data ? <Loading /> : null}

        {n ? (
          <>
            <View style={{ height, overflow: "hidden" }}>
              {live.map((p, i) => (
                <Card
                  key={keyOf(p)}
                  p={p}
                  i={i}
                  y={front < 0 ? i * PASS_TOP : i === front ? 0 : PASS_H + GAP + (i < front ? i : i - 1) * TUCK}
                  scale={front < 0 || i === front ? 1 : 0.94 + (i < front ? i : i - 1) * 0.02}
                  moving={front < 0 ? i === n - 1 : i === front}
                  only={n === 1}
                  onPress={() => {
                    tap();
                    setPicked(i === front ? null : keyOf(p));
                  }}
                />
              ))}
              {front >= 0 && n > 1 ? <LinearGradient pointerEvents="none" colors={["rgba(5,4,4,0)", colors.black]} style={s.fade} /> : null}
            </View>
            <Txt style={{ color: colors.sand, textAlign: "center", marginTop: 20, paddingHorizontal: 20 }}>
              {n > 1 && front < 0 ? "Tap a pass to bring it to the front." : "Show this at the desk. The clock keeps ticking so staff can see it’s live."}
            </Txt>
          </>
        ) : null}

        {!passes.loading && !passes.error && !n ? (
          <View style={s.none}>
            <Txt v="title">No passes today</Txt>
            <Txt style={{ color: colors.sand }}>{noWidow("Scan at a club with a perk and its pass goes live here until midnight.")}</Txt>
            <Button label="Find a club" onPress={() => openTab("/map")} style={{ marginTop: 10 }} />
          </View>
        ) : null}

        {later.length ? (
          <View style={{ marginTop: 36, gap: 10 }}>
            <Txt v="h2" style={{ marginLeft: 4 }}>
              Next time you visit
            </Txt>
            {later.map((p) => (
              <Pressable
                key={p.slug}
                accessibilityRole="button"
                accessibilityLabel={`${p.title} at ${p.club}. Scan there to switch it on`}
                onPress={() => router.push({ pathname: "/club/[slug]/perk", params: { slug: p.slug } })}
                style={({ pressed }) => [s.later, { transform: [{ scale: pressed ? 0.98 : 1 }] }]}
              >
                <Txt v="h2">{p.title}</Txt>
                <Txt v="small">{p.club}</Txt>
              </Pressable>
            ))}
          </View>
        ) : null}
      </ScrollView>
    </View>
  );
}

function Card({ p, i, y, scale, moving, only, onPress }: { p: PassData; i: number; y: number; scale: number; moving: boolean; only: boolean; onPress: () => void }) {
  const reduce = useReducedMotion();
  const ty = useSharedValue(y);
  const sc = useSharedValue(scale);
  useEffect(() => {
    const t = { duration: reduce ? 0 : 520, easing: EASE };
    ty.set(withTiming(y, t));
    sc.set(withTiming(scale, t));
  }, [y, scale, reduce, ty, sc]);
  const place = useAnimatedStyle(() => ({ transform: [{ translateY: ty.value }, { scale: sc.value }] }));
  const note = noteFor(p);
  return (
    <Animated.View style={[s.card, { zIndex: i }, place]}>
      <Pressable
        disabled={only}
        onPress={onPress}
        accessibilityRole={only ? undefined : "button"}
        accessibilityLabel={`${p.title}${p.details ? `, ${p.details}` : ""}, at ${p.club}. ${note}. Live pass, show at the desk`}
      >
        <Pass title={p.title} details={p.details} club={p.club} note={note} colour={passColour(p.kind, i)} moving={moving} />
      </Pressable>
    </Animated.View>
  );
}

const s = StyleSheet.create({
  card: { position: "absolute", left: 0, right: 0, top: 0, transformOrigin: "50% 0%" },
  fade: { position: "absolute", left: 0, right: 0, bottom: 0, height: 52, zIndex: 99 },
  none: { backgroundColor: colors.card, borderRadius: radius.xl, padding: 24, gap: 8 },
  later: { backgroundColor: colors.card, borderRadius: 24, paddingHorizontal: 22, paddingVertical: 16, gap: 2 },
});
