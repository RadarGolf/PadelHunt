import { router } from "expo-router";
import { useEffect, useState } from "react";
import { ScrollView, Share, StyleSheet, View } from "react-native";
import Animated, {
  Easing,
  FadeIn,
  FadeInDown,
  ZoomIn,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSequence,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { describeScan } from "@/lib/scan-result";
import { takeReveal } from "@/lib/scanflow";
import { GlassCoin, MetalCoin, initialsOf } from "@/ui/coin";
import { Glow, PulseRing, Rays } from "@/ui/fx";
import { Button, Kicker, Panel, Txt, tap } from "@/ui/kit";
import { colors, fonts, radius, tierColor } from "@/theme";

/** Counts a number up, like an odometer. */
function useCount(to: number, start: boolean, ms = 900) {
  const [n, set] = useState(0);
  useEffect(() => {
    if (!start || to <= 0) return;
    const t0 = Date.now();
    const id = setInterval(() => {
      const k = Math.min(1, (Date.now() - t0) / ms);
      set(Math.round(to * (1 - Math.pow(1 - k, 3))));
      if (k >= 1) clearInterval(id);
    }, 30);
    return () => clearInterval(id);
  }, [to, start, ms]);
  return start ? n : 0;
}

export default function RevealScreen() {
  const insets = useSafeAreaInsets();
  const reduce = useReducedMotion();
  const reveal = takeReveal();
  const r = reveal?.result;
  const msg = r ? describeScan(r) : null;
  const win = r?.result === "collected" || r?.result === "visited";

  // coin drop
  const drop = useSharedValue(reduce ? 1 : 0);
  const [landed, setLanded] = useState(!!reduce);
  useEffect(() => {
    if (!win || reduce) return;
    drop.set(withDelay(150, withSpring(1, { damping: 11, stiffness: 120 })));
    const t = setTimeout(() => {
      setLanded(true);
      tap("success");
    }, 650);
    return () => clearTimeout(t);
  }, [win, reduce, drop]);
  const coinStyle = useAnimatedStyle(() => ({
    opacity: Math.min(1, drop.value * 2),
    transform: [{ translateY: (1 - drop.value) * -260 }, { scale: 0.6 + drop.value * 0.4 }, { rotate: `${(1 - drop.value) * -25}deg` }],
  }));

  const stamp = useSharedValue(0);
  useEffect(() => {
    if (landed) stamp.set(withSequence(withTiming(1.25, { duration: 120, easing: Easing.out(Easing.quad) }), withSpring(1, { damping: 8 })));
  }, [landed, stamp]);
  const stampStyle = useAnimatedStyle(() => ({ opacity: stamp.value ? 1 : 0, transform: [{ scale: stamp.value || 1 }, { rotate: "-6deg" }] }));

  const xpTo = win && r && "xp" in r ? (r.xp ?? 0) : 0;
  const xp = useCount(xpTo, landed);

  const done = () => router.replace("/map");

  if (!r || !msg) {
    return (
      <View style={[s.fill, s.center]}>
        <Txt v="h2">Nothing to show</Txt>
        <Button label="Back to the map" onPress={done} style={{ marginTop: 16 }} />
      </View>
    );
  }

  if (!win) {
    return (
      <View style={[s.fill, { paddingTop: insets.top + 60, paddingHorizontal: 20, paddingBottom: insets.bottom + 20 }]}>
        <View style={{ flex: 1, alignItems: "center", gap: 16 }}>
          {msg.tone === "desk" ? <Glow size={360} opacity={0.35} style={{ top: -40 }} /> : null}
          <GlassCoin size={110} locked={msg.tone === "error"} label={msg.tone === "desk" ? "!" : msg.tone === "error" ? "×" : "✓"} />
          <Txt v="title" style={{ textAlign: "center" }}>
            {msg.title}
          </Txt>
          <Txt style={{ textAlign: "center", color: colors.grey }}>{msg.body}</Txt>
          {msg.code ? (
            <Animated.View entering={ZoomIn.springify()} style={s.deskCode}>
              <Kicker>Desk code</Kicker>
              <Txt style={{ fontFamily: fonts.display, fontSize: 56, letterSpacing: 10, color: colors.black }}>{msg.code}</Txt>
            </Animated.View>
          ) : null}
        </View>
        <Button label={msg.tone === "error" ? "Try again" : "Done"} onPress={msg.tone === "error" ? () => router.replace("/scan") : done} />
        {msg.tone === "error" ? <Button kind="ghost" label="Back to the map" onPress={done} /> : null}
      </View>
    );
  }

  const first = r.result === "collected";
  const tier = "bronze" as const;
  const lvl = r.level_up ? { level: r.level_up, coins: r.coins ?? 0 } : null;
  const after = reduce ? 0 : 900;

  return (
    <View style={s.fill}>
      <ScrollView contentContainerStyle={{ paddingTop: insets.top + 24, paddingBottom: insets.bottom + 140, paddingHorizontal: 20, alignItems: "center", gap: 18 }}>
        <View style={{ width: "100%", height: 280, alignItems: "center", justifyContent: "center" }}>
          {landed ? <Rays size={560} opacity={0.18} style={{ top: -140 }} /> : null}
          {landed ? <Glow size={340} opacity={0.45} style={{ top: -30 }} /> : null}
          <Animated.View style={coinStyle}>
            {landed ? <PulseRing size={200} /> : null}
            <MetalCoin size={200} tier={tier} initials={initialsOf(r.club)} />
          </Animated.View>
          <Animated.View style={[s.stamp, stampStyle]}>
            <Txt style={{ fontFamily: fonts.display, fontSize: 18, color: colors.black }}>{first ? "BAGGED" : "VISIT LOGGED"}</Txt>
          </Animated.View>
        </View>

        {landed ? (
          <>
            <Animated.View entering={FadeInDown.delay(50)} style={{ alignItems: "center", gap: 6 }}>
              <Kicker>{first ? `Club ${r.collection_count}` : "Welcome back"}</Kicker>
              <Txt v="display" style={{ textAlign: "center" }}>
                {r.club}
              </Txt>
              {xpTo > 0 ? (
                <Txt style={{ fontFamily: fonts.display, fontSize: 30, color: colors.orange }} accessibilityLabel={`Plus ${xpTo} XP`}>
                  +{xp}&nbsp;XP
                </Txt>
              ) : null}
              {r.flagged ? <Txt v="small" style={{ textAlign: "center" }}>We&apos;ll double-check this one, as you got here very fast.</Txt> : null}
            </Animated.View>

            {lvl ? (
              <Animated.View entering={ZoomIn.delay(after).springify()} style={{ width: "100%" }}>
                <Panel glow style={{ alignItems: "center", gap: 4 }}>
                  <Kicker>Level up</Kicker>
                  <Txt v="display">Level {lvl.level}</Txt>
                  {lvl.coins ? <Txt v="small" style={{ color: colors.white }}>+{lvl.coins} coins to spend</Txt> : null}
                </Panel>
              </Animated.View>
            ) : null}

            {(msg.completed?.length || msg.steps?.length) ? (
              <Animated.View entering={FadeInDown.delay(after + 250)} style={{ width: "100%", gap: 8 }}>
                <Kicker>Quests</Kicker>
                {msg.steps?.map((q, i) => (
                  <Panel key={`s${i}`} style={s.qrow}>
                    <GlassCoin size={44} glow={false} label="✓" />
                    <View style={{ flex: 1 }}>
                      <Txt v="h2" style={{ fontSize: 16 }}>{q.title}</Txt>
                      <Txt v="small" style={{ color: tierColor(q.tier) }}>{q.tier.toUpperCase()} reached</Txt>
                    </View>
                  </Panel>
                ))}
                {msg.completed?.map((q, i) => (
                  <Panel key={`c${i}`} glow style={s.qrow}>
                    <GlassCoin size={44} label="✓" />
                    <View style={{ flex: 1 }}>
                      <Txt v="h2" style={{ fontSize: 16 }}>{q.title}</Txt>
                      <Txt v="small">{[q.badge ? `Badge: ${q.badge}` : null, q.reward].filter(Boolean).join(" · ") || "Complete"}</Txt>
                    </View>
                  </Panel>
                ))}
              </Animated.View>
            ) : null}

            {msg.perk ? (
              <Animated.View entering={FadeInDown.delay(after + 450)} style={s.ticket}>
                <View style={{ flex: 1, padding: 16, gap: 4 }}>
                  <Kicker style={{ color: colors.black }}>Club perk</Kicker>
                  <Txt style={{ fontFamily: fonts.display, fontSize: 20, color: colors.black }}>{msg.perk.title}</Txt>
                  {msg.perk.details ? <Txt style={{ color: colors.black, fontSize: 13 }}>{msg.perk.details}</Txt> : null}
                </View>
                <View style={s.stub}>
                  <Txt style={{ fontFamily: fonts.monoMedium, fontSize: 10, color: colors.black, transform: [{ rotate: "90deg" }], width: 110, textAlign: "center" }}>
                    SHOW AT DESK
                  </Txt>
                </View>
              </Animated.View>
            ) : null}
          </>
        ) : null}
      </ScrollView>

      {landed ? (
        <Animated.View entering={FadeIn.delay(after)} style={[s.actions, { paddingBottom: insets.bottom + 16 }]}>
          <Button label="Nice. Back to the hunt" onPress={done} />
          <Button
            kind="ghost"
            label="Share"
            onPress={() =>
              Share.share({ message: `Just bagged ${r.club} on PadelHunt${first ? `. That's club ${r.collection_count}!` : "."}` }).catch(() => {})
            }
          />
        </Animated.View>
      ) : null}
    </View>
  );
}

const s = StyleSheet.create({
  fill: { flex: 1, backgroundColor: colors.black },
  center: { alignItems: "center", justifyContent: "center" },
  stamp: { position: "absolute", bottom: 14, backgroundColor: colors.orange, paddingHorizontal: 14, paddingVertical: 6, borderRadius: 8, borderWidth: 2, borderColor: colors.sand },
  deskCode: { backgroundColor: colors.orange, borderRadius: radius.lg, paddingHorizontal: 28, paddingVertical: 16, alignItems: "center", marginTop: 8 },
  qrow: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 10 },
  ticket: { width: "100%", flexDirection: "row", backgroundColor: colors.orange, borderRadius: radius.md, overflow: "hidden" },
  stub: { width: 44, borderLeftWidth: 2, borderStyle: "dashed", borderColor: "rgba(0,0,0,0.4)", alignItems: "center", justifyContent: "center" },
  actions: { position: "absolute", left: 20, right: 20, bottom: 0, gap: 4, backgroundColor: "rgba(0,0,0,0.85)", paddingTop: 12 },
});
