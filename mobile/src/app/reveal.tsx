import { router } from "expo-router";
import { useEffect, useState, type ReactNode } from "react";
import { ScrollView, Share, StyleSheet, View } from "react-native";
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withTiming,
} from "react-native-reanimated";
import { EASE, Sheen, fade, rise } from "@/ui/motion";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { getCrownBoard, getQuests, questShare, useLoad, type Quest } from "@/lib/data";
import { describeScan, type CompletedQuest } from "@/lib/scan-result";
import { takeReveal } from "@/lib/scanflow";
import { CrownCard } from "@/ui/boards";
import { GlassCoin, MetalCoin, QuestCoin, hasCoinArt, initialsOf } from "@/ui/coin";
import { PerkPass } from "@/ui/PerkPass";
import { Glow, PulseRing, Rays } from "@/ui/fx";
import { Bar, Button, Kicker, Panel, Txt, tap } from "@/ui/kit";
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

/** The live quest closest to done that this scan didn't finish: the "what's next" beat. */
export function nextUp(quests: Quest[]): Quest | null {
  const open = quests.filter((q) => !q.completedAt && (q.goal ?? q.target) > 0);
  if (!open.length) return null;
  return [...open].sort((a, b) => questShare(b) - questShare(a) || (a.goal ?? a.target) - (b.goal ?? b.target))[0]!;
}

function NextUp({ delay }: { delay: number }) {
  const quests = useLoad(() => getQuests(), []);
  const q = quests.data ? nextUp(quests.data) : null;
  if (!q) return null;
  const goal = q.goal ?? q.target;
  const left = Math.max(0, goal - q.progress);
  return (
    <Animated.View entering={rise(delay)} style={{ width: "100%" }}>
      <Panel style={{ gap: 8 }}>
        <Kicker>Next up</Kicker>
        <Txt v="h2">{q.title}</Txt>
        <Txt v="small" style={{ color: colors.white }}>
          {left === 1 ? "One more to go" : `${left} more to go`}
          {q.xp ? ` · ${q.xp} XP` : ""}
          {q.reward ? ` · ${q.reward}` : ""}
        </Txt>
        <Bar value={questShare(q)} />
      </Panel>
    </Animated.View>
  );
}

function Crown({ slug, delay }: { slug: string; delay: number }) {
  const board = useLoad(() => getCrownBoard(slug, 3), [slug]);
  if (!board.data) return null;
  return (
    <Animated.View entering={rise(delay)} style={{ width: "100%" }}>
      <CrownCard board={board.data} compact />
    </Animated.View>
  );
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
    drop.set(withDelay(150, withTiming(1, { duration: 800, easing: EASE })));
    const t = setTimeout(() => {
      setLanded(true);
      tap("success");
    }, 650);
    return () => clearTimeout(t);
  }, [win, reduce, drop]);
  /* The coin comes into focus: a blurred copy fades up then away while the sharp coin settles from 96%. */
  const coinStyle = useAnimatedStyle(() => ({
    opacity: Math.max(0, (drop.value - 0.15) / 0.85),
    transform: [{ scale: 0.96 + drop.value * 0.04 }],
  }));
  const blurStyle = useAnimatedStyle(() => ({
    opacity: drop.value < 0.3 ? drop.value / 0.3 : Math.max(0, (1 - drop.value) / 0.7),
    transform: [{ scale: 0.96 + drop.value * 0.04 }],
  }));

  const stamp = useSharedValue(0);
  useEffect(() => {
    if (landed) stamp.set(withTiming(1, { duration: 420, easing: EASE }));
  }, [landed, stamp]);
  const stampStyle = useAnimatedStyle(() => ({ opacity: stamp.value, transform: [{ scale: 0.96 + stamp.value * 0.04 }, { rotate: "-6deg" }] }));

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

  if (r.result === "already_today" && reveal) {
    return (
      <View style={s.fill}>
        <ScrollView contentContainerStyle={{ paddingTop: insets.top + 40, paddingBottom: insets.bottom + 120, paddingHorizontal: 20, alignItems: "center", gap: 16 }}>
          <GlassCoin size={96} label="✓" />
          <Kicker>Visit already logged today</Kicker>
          <Txt v="title" style={{ textAlign: "center" }}>
            Welcome back to {r.club}
          </Txt>
          <Txt style={{ textAlign: "center", color: colors.grey }}>One visit a day counts. Here&apos;s where you stand.</Txt>
          <Crown slug={reveal.slug} delay={150} />
          <NextUp delay={300} />
        </ScrollView>
        <View style={[s.actions, { paddingBottom: insets.bottom + 16 }]}>
          <Button label="Back to the hunt" onPress={done} />
        </View>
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
            <Animated.View entering={rise(120)} style={s.deskCode}>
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
  /* A finished quest with its own coin takes the big spot: the coin is the reward. Best tier wins. */
  const hero = pickHero(msg.completed);
  const others = msg.completed?.filter((q) => q !== hero);
  const tier = "bronze" as const;
  const lvl = r.level_up ? { level: r.level_up, coins: r.coins ?? 0 } : null;
  const after = reduce ? 0 : 900;
  const beat = reduce ? 0 : 550; // one reward at a time
  const questsAt = after + (lvl ? beat : 0);
  const nList = (msg.steps?.length ?? 0) + (others?.length ?? 0);
  const tail = questsAt + nList * beat;

  return (
    <View style={s.fill}>
      <ScrollView contentContainerStyle={{ paddingTop: insets.top + 24, paddingBottom: insets.bottom + 140, paddingHorizontal: 20, alignItems: "center", gap: 18 }}>
        <View style={{ width: "100%", height: 280, alignItems: "center", justifyContent: "center" }}>
          {landed ? <Rays size={560} opacity={0.18} style={{ top: -140 }} /> : null}
          {landed ? <Glow size={340} opacity={0.45} style={{ top: -30 }} /> : null}
          <Animated.View style={[{ position: "absolute" }, blurStyle]}>
            {hero ? null : <MetalCoin size={200} tier={tier} initials={initialsOf(r.club)} blur={14} />}
          </Animated.View>
          <Animated.View style={[{ alignItems: "center", justifyContent: "center" }, coinStyle]}>
            {landed ? <PulseRing size={200} /> : null}
            {hero ? (
              <QuestCoin slug={hero.slug!} size={220} view={{ title: hero.title, sub: hero.badge ? `Badge: ${hero.badge}` : null, status: "Quest done" }} />
            ) : (
              <MetalCoin size={200} tier={tier} initials={initialsOf(r.club)} />
            )}
            {landed ? <Sheen size={200} delay={100} duration={1100} /> : null}
          </Animated.View>
          <Animated.View style={[s.stamp, stampStyle]}>
            <Txt style={{ fontFamily: fonts.display, fontSize: 18, color: colors.black }}>{hero ? "QUEST DONE" : first ? "BAGGED" : "VISIT LOGGED"}</Txt>
          </Animated.View>
        </View>

        {landed ? (
          <>
            <Animated.View entering={rise(50)} style={{ alignItems: "center", gap: 6 }}>
              <Kicker>{first ? `Club ${r.collection_count}${hero ? " bagged" : ""}` : "Welcome back"}</Kicker>
              <Txt v="display" style={{ textAlign: "center" }}>
                {hero ? hero.title : r.club}
              </Txt>
              {hero ? <Txt style={{ textAlign: "center", color: colors.white }}>{first ? `You bagged ${r.club} and finished a quest.` : `Back at ${r.club}, and a quest finished.`}</Txt> : null}
              {xpTo > 0 ? (
                <Txt style={{ fontFamily: fonts.display, fontSize: 30, color: colors.orange }} accessibilityLabel={`Plus ${xpTo} XP`}>
                  +{xp}&nbsp;XP
                </Txt>
              ) : null}
              {r.flagged ? <Txt v="small" style={{ textAlign: "center" }}>We&apos;ll double-check this one, as you got here very fast.</Txt> : null}
            </Animated.View>

            {lvl ? (
              <Animated.View entering={rise(after)} style={{ width: "100%" }}>
                <Panel glow style={{ alignItems: "center", gap: 4 }}>
                  <Kicker>Level up</Kicker>
                  <Txt v="display">Level {lvl.level}</Txt>
                  {lvl.coins ? <Txt v="small" style={{ color: colors.white }}>+{lvl.coins} coins to spend</Txt> : null}
                </Panel>
              </Animated.View>
            ) : null}

            {nList ? (
              <View style={{ width: "100%", gap: 8 }}>
                <Animated.View entering={fade(questsAt)}>
                  <Kicker>{hero ? (nList === 1 ? "Also done" : `${nList} more done`) : nList === 1 ? "Quest done" : `${nList} quests done`}</Kicker>
                </Animated.View>
                {msg.steps?.map((q, i) => (
                  <Beat key={`s${i}`} at={questsAt + i * beat}>
                  <Panel style={s.qrow}>
                    <QuestCoin slug={q.slug ?? ""} size={44} label="✓" view={{ title: q.title, status: `${q.tier} reached` }} />
                    <View style={{ flex: 1 }}>
                      <Txt v="h2" style={{ fontSize: 16 }}>{q.title}</Txt>
                      <Txt v="small" style={{ color: tierColor(q.tier) }}>{q.tier.toUpperCase()} reached</Txt>
                    </View>
                  </Panel>
                  </Beat>
                ))}
                {others?.map((q, i) => (
                  <Beat key={`c${i}`} at={questsAt + ((msg.steps?.length ?? 0) + i) * beat}>
                  <Panel glow style={s.qrow}>
                    <QuestCoin slug={q.slug ?? ""} size={44} label="✓" view={{ title: q.title, sub: q.badge ? `Badge: ${q.badge}` : null, status: "Quest done" }} />
                    <View style={{ flex: 1 }}>
                      <Txt v="h2" style={{ fontSize: 16 }}>{q.title}</Txt>
                      <Txt v="small">{[q.badge ? `Badge: ${q.badge}` : null, q.reward].filter(Boolean).join(" · ") || "Complete"}</Txt>
                    </View>
                  </Panel>
                  </Beat>
                ))}
              </View>
            ) : null}

            {reveal ? <Crown slug={reveal.slug} delay={tail + 100} /> : null}
            <NextUp delay={tail + 250} />

            {msg.perk ? (
              <Animated.View entering={rise(tail + 400)} style={{ width: "100%" }}>
                <PerkPass title={msg.perk.title} details={msg.perk.details} club={r.club} />
              </Animated.View>
            ) : null}
          </>
        ) : null}
      </ScrollView>

      {landed ? (
        <Animated.View entering={fade(after)} style={[s.actions, { paddingBottom: insets.bottom + 16 }]}>
          <Button
            label={first ? "Share your bag" : "Share"}
            onPress={() =>
              Share.share({
                message: first
                  ? `Just bagged ${r.club} on PadelHunt. That's club ${r.collection_count}!`
                  : `Back at ${r.club} on PadelHunt.`,
              }).catch(() => {})
            }
          />
          <Button kind="ghost" label="Back to the hunt" onPress={done} />
        </Animated.View>
      ) : null}
    </View>
  );
}

const TIER_RANK = { gold: 3, silver: 2, bronze: 1 } as const;

/** The finished quest whose coin leads the reveal: only quests with their own coin art, best badge tier first. */
export function pickHero(done: CompletedQuest[] | undefined): CompletedQuest | null {
  const withArt = (done ?? []).filter((q) => hasCoinArt(q.slug));
  if (!withArt.length) return null;
  const rank = (q: CompletedQuest) => (q.badge_tier ? TIER_RANK[q.badge_tier] : 0);
  return withArt.reduce((best, q) => (rank(q) > rank(best) ? q : best));
}

/** Shows its child at a set moment, with a tap of haptics, so rewards land one at a time. */
function Beat({ at, children }: { at: number; children: ReactNode }) {
  useEffect(() => {
    const t = setTimeout(() => tap("medium"), at);
    return () => clearTimeout(t);
  }, [at]);
  return <Animated.View entering={rise(at)}>{children}</Animated.View>;
}

const s = StyleSheet.create({
  fill: { flex: 1, backgroundColor: colors.black },
  center: { alignItems: "center", justifyContent: "center" },
  stamp: { position: "absolute", bottom: 14, backgroundColor: colors.orange, paddingHorizontal: 14, paddingVertical: 6, borderRadius: 8, borderWidth: 2, borderColor: colors.sand },
  deskCode: { backgroundColor: colors.orange, borderRadius: radius.lg, paddingHorizontal: 28, paddingVertical: 16, alignItems: "center", marginTop: 8 },
  qrow: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 10 },
  actions: { position: "absolute", left: 20, right: 20, bottom: 0, gap: 4, backgroundColor: "rgba(0,0,0,0.85)", paddingTop: 12 },
});
