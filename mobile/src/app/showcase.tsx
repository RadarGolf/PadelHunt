import { router } from "expo-router";
import { useLayoutEffect, useRef, useState, type ComponentRef } from "react";
import { Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from "react-native";
import Animated, { LinearTransition, ReduceMotion, runOnJS, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { getEarnedBadges, getShowcase, saveShowcase, useLoad, type EarnedBadge } from "@/lib/data";
import { openTab } from "@/lib/nav";
import { BackButton, Head, PinnedBar } from "@/ui/club";
import { useTopRoom } from "@/ui/club-page";
import { QuestCoin, initialsOf } from "@/ui/coin";
import { measureOnScreen } from "@/ui/grow";
import { Button, ErrorNote, Loading, Txt, tap } from "@/ui/kit";
import { Ember, Grain } from "@/ui/light";
import { EASE } from "@/ui/motion";
import { Rising, noWidow } from "@/ui/quest";
import { colors } from "@/theme";

const MAX = 6;
const FLY = 460;
const glide = LinearTransition.duration(FLY).easing(EASE).reduceMotion(ReduceMotion.System);
const TRAY = { light: "#FFC08A", mid: "#F16001", deep: "#8F1503" };
type Box = { x: number; y: number; w: number };
/** One coin on its way between the tray and the grid. */
type Flight = { badge: EarnedBadge; from: Box; to: Box | null };

/** The six quest coins on your profile. Tap one and it flies into the tray, or back out of it. */
export default function Favourites() {
  const insets = useSafeAreaInsets();
  const top = useTopRoom();
  const reduce = useReducedMotion();
  const { width: W } = useWindowDimensions();
  const slot = Math.min(118, (W - 32 - 20) / 3 - 8);
  const small = Math.min(92, (W - 32) / 4 - 8);
  const earned = useLoad(getEarnedBadges);
  const current = useLoad(getShowcase);
  const [picked, setPicked] = useState<number[] | null>(null);
  const [flight, setFlight] = useState<Flight | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [full, setFull] = useState(false);
  const spots = useRef(new Map<number, ComponentRef<typeof View>>());

  const badges = earned.data ?? [];
  // Start from what's showing now.
  const chosen = (picked ?? (current.data ?? []).map((b) => b.id).slice(0, MAX)).filter((id) => badges.some((b) => b.id === id));
  const rest = badges.filter((b) => !chosen.includes(b.id));

  const measure = (id: number, done: (b: Box | null) => void) => measureOnScreen({ current: spots.current.get(id) ?? null }, done);
  const move = (b: EarnedBadge) => {
    if (flight) return;
    const on = chosen.includes(b.id);
    if (!on && chosen.length >= MAX) return setFull(true);
    tap();
    setFull(false);
    const next = on ? chosen.filter((x) => x !== b.id) : [...chosen, b.id];
    if (reduce) return setPicked(next);
    measure(b.id, (from) => {
      if (from) setFlight({ badge: b, from, to: null });
      setPicked(next);
    });
  };
  // Once the coin has its new place, find out where that is and send it there.
  const waiting = flight && !flight.to ? flight : null;
  useLayoutEffect(() => {
    if (!waiting) return;
    const f = requestAnimationFrame(() => measureOnScreen({ current: spots.current.get(waiting.badge.id) ?? null }, (to) => setFlight(to ? { ...waiting, to } : null)));
    return () => cancelAnimationFrame(f);
  }, [waiting]);

  const save = async () => {
    setBusy(true);
    setErr(null);
    try {
      await saveShowcase(chosen);
      tap("success");
      router.back();
    } catch {
      setErr("Couldn't save. Check your signal and try again.");
    } finally {
      setBusy(false);
    }
  };

  const coin = (b: EarnedBadge, size: number, on: boolean) => (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked: on }}
      accessibilityLabel={b.name}
      accessibilityHint={on ? "Takes it off your profile" : "Shows it on your profile"}
      onPress={() => move(b)}
      style={({ pressed }) => ({ transform: [{ scale: pressed ? 0.95 : 1 }] })}
    >
      <View
        ref={(v) => {
          if (v) spots.current.set(b.id, v);
          else spots.current.delete(b.id);
        }}
        collapsable={false}
        style={{ opacity: flight?.badge.id === b.id ? 0 : 1 }}
      >
        <QuestCoin slug={b.slug} size={size} label={initialsOf(b.name)} />
      </View>
    </Pressable>
  );

  const ready = !!earned.data && !!current.data;
  return (
    <View style={{ flex: 1, backgroundColor: colors.black }}>
      <Ember />
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingTop: top, paddingHorizontal: 16, paddingBottom: insets.bottom + 120 }}>
        <Txt v="display" accessibilityRole="header">
          Your favourites
        </Txt>
        <Txt style={s.lead} accessibilityLiveRegion="polite">
          {noWidow(full ? "That's all six. Take one out to make room." : "Six coins that everyone sees on your profile.")}
        </Txt>
        {earned.error ? <ErrorNote message={earned.error} onRetry={earned.reload} /> : !ready ? <Loading /> : null}
        {ready ? (
          <View style={s.tray}>
            <Rising fill={0.92} tint={TRAY} />
            <Grain opacity={0.1} />
            <View style={StyleSheet.absoluteFill} pointerEvents="none">
              <View style={[s.grid, { padding: 10 }]}>
                {Array.from({ length: MAX }, (_, i) => (
                  <View key={i} style={[s.slot, { height: slot + 6 }]}>
                    <View style={{ width: slot * 0.72, height: slot * 0.72, borderRadius: slot, backgroundColor: "rgba(20,5,0,0.36)" }} />
                  </View>
                ))}
              </View>
            </View>
            <View style={[s.grid, { minHeight: (slot + 6) * 2 }]}>
              {chosen.map((id) => (
                <Animated.View key={id} layout={glide} style={[s.slot, { height: slot + 6 }]}>
                  {coin(badges.find((b) => b.id === id)!, slot, true)}
                </Animated.View>
              ))}
            </View>
          </View>
        ) : null}
        {rest.length ? (
          <>
            <Head style={{ marginTop: 28 }}>{chosen.length ? "The rest of your coins" : "Your quest coins"}</Head>
            <View style={s.grid}>
              {rest.map((b) => (
                <Animated.View key={b.id} layout={glide} style={{ width: "25%", alignItems: "center", paddingVertical: 5 }}>
                  {coin(b, small, false)}
                </Animated.View>
              ))}
            </View>
          </>
        ) : null}
        {ready && !badges.length ? (
          <View style={{ alignItems: "center", marginTop: 32 }}>
            <Txt style={{ textAlign: "center", fontSize: 17, lineHeight: 24, color: "#EBD9CD", marginBottom: 20 }}>{noWidow("Every quest you finish gives you a coin to put here.")}</Txt>
            <Button label="See the quests" onPress={() => openTab("/quests")} style={{ alignSelf: "stretch" }} />
          </View>
        ) : null}
      </ScrollView>
      {badges.length ? (
        <PinnedBar>
          <View style={{ flex: 1, gap: 8 }}>
            {err ? (
              <Txt accessibilityRole="alert" style={{ textAlign: "center" }}>
                {err}
              </Txt>
            ) : null}
            <Button label="Save" busy={busy} disabled={picked === null} onPress={save} style={{ borderRadius: 28 }} />
          </View>
        </PinnedBar>
      ) : null}
      {flight?.to ? <Flying key={flight.badge.id} {...flight} to={flight.to} onDone={() => setFlight(null)} /> : flight ? <Still {...flight} /> : null}
      <BackButton onPress={() => (router.canGoBack() ? router.back() : router.replace("/me"))} />
    </View>
  );
}

/** Holds the coin where it was for the moment it takes to measure where it's going. */
const Still = ({ badge, from }: Flight) => (
  <View pointerEvents="none" style={{ position: "absolute", left: from.x, top: from.y }}>
    <QuestCoin slug={badge.slug} size={from.w} label={initialsOf(badge.name)} />
  </View>
);

function Flying({ badge, from, to, onDone }: Flight & { to: Box; onDone: () => void }) {
  const v = useSharedValue(0);
  const size = Math.max(from.w, to.w);
  useLayoutEffect(() => {
    v.set(
      withTiming(1, { duration: FLY, easing: EASE }, (ok) => {
        if (ok) runOnJS(onDone)();
      }),
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const st = useAnimatedStyle(() => {
    const mix = (a: number, b: number) => a + (b - a) * v.value;
    const k = mix(from.w, to.w) / size;
    const off = (size * (1 - k)) / 2;
    return { transform: [{ translateX: mix(from.x, to.x) - off }, { translateY: mix(from.y, to.y) - off }, { scale: k }] };
  });
  return (
    <Animated.View pointerEvents="none" style={[{ position: "absolute", left: 0, top: 0 }, st]}>
      <QuestCoin slug={badge.slug} size={size} label={initialsOf(badge.name)} />
    </Animated.View>
  );
}

const s = StyleSheet.create({
  lead: { fontSize: 17, lineHeight: 24, color: "#EBD9CD", marginTop: 6, marginBottom: 18 },
  tray: { borderRadius: 36, overflow: "hidden", backgroundColor: "#1C0703", padding: 10 },
  grid: { flexDirection: "row", flexWrap: "wrap" },
  slot: { width: "33.333%", alignItems: "center", justifyContent: "center" },
});
