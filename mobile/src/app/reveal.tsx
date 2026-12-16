import { router } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import { Pressable, ScrollView, Share, StyleSheet, View } from "react-native";
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withTiming,
} from "react-native-reanimated";
import { EASE, Sheen, cascade, fade, rise } from "@/ui/motion";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { getCrownBoard, getQuests, questShare, timeLeft, useLoad, type Quest } from "@/lib/data";
import { describeScan, revealBeats, type CompletedQuest, type RevealBeat, type ScanMessage, type ScanPrize, type ScanResult } from "@/lib/scan-result";
import { enablePush } from "@/lib/push";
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
  const [reveal] = useState(() => takeReveal());
  const r = reveal?.result;
  const msg = useMemo(() => (r ? describeScan(r) : null), [r]);
  const win = r?.result === "collected" || r?.result === "visited";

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

  return <WinReveal r={r} msg={msg} slug={reveal?.slug ?? null} done={done} />;
}

type Win = Extract<ScanResult, { result: "collected" | "visited" }>;

/**
 * The win reveal, one beat at a time (Sam approved 16 Dec): club coin, each quest coin,
 * XP and level up, coins, each prize, then a summary. Tap anywhere to go on; Skip jumps
 * to the summary. The rays and glow stay put while each beat slides up and fades in.
 */
function WinReveal({ r, msg, slug, done }: { r: Win; msg: ScanMessage; slug: string | null; done: () => void }) {
  const insets = useSafeAreaInsets();
  const reduce = useReducedMotion();
  const beats = useMemo(() => revealBeats(msg), [msg]);
  const [at, setAt] = useState(0);
  const beat = beats[at]!;
  const last = at === beats.length - 1;
  const first = r.result === "collected";

  // The club coin comes into focus: a blurred copy fades up then away while the sharp coin settles from 96%.
  const drop = useSharedValue(reduce ? 1 : 0);
  const [landed, setLanded] = useState(!!reduce);
  useEffect(() => {
    if (reduce) return;
    drop.set(withDelay(150, withTiming(1, { duration: 800, easing: EASE })));
    const t = setTimeout(() => {
      setLanded(true);
      tap("success");
    }, 650);
    return () => clearTimeout(t);
  }, [reduce, drop]);
  const coinStyle = useAnimatedStyle(() => ({
    opacity: Math.max(0, (drop.value - 0.15) / 0.85),
    transform: [{ scale: 0.96 + drop.value * 0.04 }],
  }));
  const blurStyle = useAnimatedStyle(() => ({
    opacity: drop.value < 0.3 ? drop.value / 0.3 : Math.max(0, (1 - drop.value) / 0.7),
    transform: [{ scale: 0.96 + drop.value * 0.04 }],
  }));

  useEffect(() => {
    if (at > 0) tap(beat.kind === "summary" ? "light" : "medium");
    // A good moment to ask for notifications: they've just won something worth hearing about.
    if (beat.kind === "summary") enablePush("first-time").catch(() => {});
  }, [at, beat.kind]);

  const next = () => {
    if (!landed && at === 0) return;
    setAt((n) => Math.min(n + 1, beats.length - 1));
  };

  const share = () =>
    Share.share({
      message: first ? `Just bagged ${r.club} on PadelHunt. That's club ${r.collection_count}!` : `Back at ${r.club} on PadelHunt.`,
    }).catch(() => {});

  if (beat.kind === "summary") {
    return (
      <View style={s.fill}>
        <Summary r={r} msg={msg} slug={slug} />
        <Animated.View entering={fade()} style={[s.actions, { paddingBottom: insets.bottom + 16 }]}>
          <Button label={first ? "Share your bag" : "Share"} onPress={share} />
          <Button kind="ghost" label="Back to the hunt" onPress={done} />
        </Animated.View>
      </View>
    );
  }

  return (
    <Pressable
      style={[s.fill, { paddingTop: insets.top, paddingBottom: insets.bottom }]}
      onPress={next}
      accessibilityRole="button"
      accessibilityLabel="Tap to continue"
    >
      <View pointerEvents="none" style={[StyleSheet.absoluteFill, { alignItems: "center", justifyContent: "center" }]}>
        {landed ? <Rays size={620} opacity={0.16} /> : null}
        {landed ? <Glow size={380} opacity={beat.kind === "prize" ? 0.3 : 0.42} style={{ top: "22%" }} /> : null}
      </View>

      <View style={s.top}>
        <Txt v="small">{`${at + 1} of ${beats.length - 1}`}</Txt>
        {!last ? (
          <Pressable onPress={() => setAt(beats.length - 1)} hitSlop={12} accessibilityRole="button" accessibilityLabel="Skip to the summary">
            <Txt v="small" style={{ color: colors.white }}>Skip</Txt>
          </Pressable>
        ) : null}
      </View>

      <View style={s.stage}>
        {beat.kind === "club" ? (
          <View style={{ alignItems: "center", gap: 18 }}>
            <View style={{ width: 240, height: 240, alignItems: "center", justifyContent: "center" }}>
              <Animated.View style={[{ position: "absolute" }, blurStyle]}>
                <MetalCoin size={200} tier="bronze" initials={initialsOf(r.club)} blur={14} />
              </Animated.View>
              <Animated.View style={[{ alignItems: "center", justifyContent: "center" }, coinStyle]}>
                {landed ? <PulseRing size={200} /> : null}
                <MetalCoin size={200} tier="bronze" initials={initialsOf(r.club)} />
                {landed ? <Sheen size={200} delay={100} duration={1100} /> : null}
              </Animated.View>
              {landed ? <Stamp label={first ? "BAGGED" : "VISIT LOGGED"} /> : null}
            </View>
            {landed ? (
              <Animated.View entering={rise(50)} style={{ alignItems: "center", gap: 6 }}>
                <Kicker>{first ? `Club ${r.collection_count}` : "Welcome back"}</Kicker>
                <Txt v="display" style={{ textAlign: "center" }}>{r.club}</Txt>
                {r.flagged ? <Txt v="small" style={{ textAlign: "center" }}>We&apos;ll double-check this one, as you got here very fast.</Txt> : null}
              </Animated.View>
            ) : null}
          </View>
        ) : (
          <Animated.View key={at} entering={rise(0, 600)} style={{ alignItems: "center", gap: 18, width: "100%" }}>
            <BeatBody beat={beat} />
          </Animated.View>
        )}
      </View>

      {landed ? (
        <Animated.View entering={fade(400)} style={{ alignItems: "center", paddingBottom: 24 }}>
          <Txt v="small">Tap to continue</Txt>
        </Animated.View>
      ) : null}
    </Pressable>
  );
}

function Stamp({ label }: { label: string }) {
  const v = useSharedValue(0);
  useEffect(() => {
    v.set(withTiming(1, { duration: 420, easing: EASE }));
  }, [v]);
  const st = useAnimatedStyle(() => ({ opacity: v.value, transform: [{ scale: 0.96 + v.value * 0.04 }, { rotate: "-6deg" }] }));
  return (
    <Animated.View style={[s.stamp, st]}>
      <Txt style={{ fontFamily: fonts.display, fontSize: 18, color: colors.black }}>{label}</Txt>
    </Animated.View>
  );
}

function BeatBody({ beat }: { beat: Exclude<RevealBeat, { kind: "club" | "summary" }> }) {
  switch (beat.kind) {
    case "quest": {
      const q = beat.quest;
      return (
        <>
          <View style={{ width: 240, height: 240, alignItems: "center", justifyContent: "center" }}>
            <QuestCoin slug={q.slug ?? ""} size={220} label="✓" view={{ title: q.title, sub: q.badge ? `Badge: ${q.badge}` : null, status: "Quest done" }} />
            <Sheen size={220} delay={200} duration={1100} />
            <Stamp label="QUEST DONE" />
          </View>
          <View style={{ alignItems: "center", gap: 6 }}>
            <Kicker>{q.badge_tier ? `${q.badge_tier} quest` : "Quest done"}</Kicker>
            <Txt v="display" style={{ textAlign: "center" }}>{q.title}</Txt>
            {q.badge ? <Txt style={{ textAlign: "center", color: colors.white }}>Badge: {q.badge}</Txt> : null}
          </View>
        </>
      );
    }
    case "step": {
      const q = beat.step;
      return (
        <>
          <View style={{ width: 240, height: 240, alignItems: "center", justifyContent: "center" }}>
            <QuestCoin slug={q.slug ?? ""} size={200} label="✓" view={{ title: q.title, status: `${q.tier} reached` }} />
            <Stamp label={`${q.tier.toUpperCase()} REACHED`} />
          </View>
          <View style={{ alignItems: "center", gap: 6 }}>
            <Kicker style={{ color: tierColor(q.tier) }}>Next step reached</Kicker>
            <Txt v="display" style={{ textAlign: "center" }}>{q.title}</Txt>
          </View>
        </>
      );
    }
    case "xp":
      return <XpBeat xp={beat.xp} level={beat.level} />;
    case "coins":
      return (
        <>
          <GlassCoin size={150} label="¢" />
          <View style={{ alignItems: "center", gap: 6 }}>
            <Kicker>Coins earned</Kicker>
            <Txt v="display" style={{ color: colors.orange }}>+{beat.coins}</Txt>
            <Txt style={{ textAlign: "center", color: colors.white }}>Spend them on gear for your character.</Txt>
          </View>
        </>
      );
    case "prize":
      return <PrizeBeat prize={beat.prize} />;
  }
}

function XpBeat({ xp, level }: { xp: number; level: number | null }) {
  const n = useCount(xp, true);
  return (
    <View style={{ alignItems: "center", gap: 14, width: "100%" }}>
      <Kicker>Experience</Kicker>
      <Txt style={{ fontFamily: fonts.display, fontSize: 64, lineHeight: 72, color: colors.orange }} accessibilityLabel={`Plus ${xp} XP`}>
        +{n}&nbsp;XP
      </Txt>
      {level ? (
        <Animated.View entering={rise(700)} style={{ width: "100%" }}>
          <Panel glow style={{ alignItems: "center", gap: 4 }}>
            <Kicker>Level up</Kicker>
            <Txt v="display">Level {level}</Txt>
          </Panel>
        </Animated.View>
      ) : null}
    </View>
  );
}

function PrizeBeat({ prize }: { prize: ScanPrize }) {
  const from = prize.retailer ? `from ${prize.retailer}` : null;
  if (prize.state === "code") {
    return (
      <View style={{ alignItems: "center", gap: 14, width: "100%" }}>
        <Kicker>Prize unlocked</Kicker>
        <Txt v="display" style={{ textAlign: "center" }}>{prize.title}</Txt>
        {from ? <Txt style={{ color: colors.white }}>{from}</Txt> : null}
        <View style={s.code}>
          <Kicker style={{ color: colors.black }}>Your code</Kicker>
          <Txt selectable style={{ fontFamily: fonts.display, fontSize: 32, letterSpacing: 4, color: colors.black }}>{prize.code}</Txt>
        </View>
        <Txt v="small" style={{ textAlign: "center" }}>Saved in Rewards, so you can use it later.</Txt>
      </View>
    );
  }
  return (
    <View style={{ alignItems: "center", gap: 14, width: "100%" }}>
      <GlassCoin size={120} locked label="★" />
      <Kicker>Hunter Pro prize</Kicker>
      <Txt v="display" style={{ textAlign: "center" }}>{prize.title}</Txt>
      {from ? <Txt style={{ color: colors.white }}>{from}</Txt> : null}
      <Txt style={{ textAlign: "center", color: colors.grey }}>
        {`We'll hold it for you for ${prize.hold_until ? timeLeft(prize.hold_until) : "30 days"}. Go Pro to claim it.`}
      </Txt>
      <Button label="Claim with Hunter Pro" onPress={() => router.push("/pro")} style={{ alignSelf: "stretch" }} />
    </View>
  );
}

/** Everything this scan earned on one page: every coin (tap to see it big), XP, prizes, then what's next. */
function Summary({ r, msg, slug }: { r: Win; msg: ScanMessage; slug: string | null }) {
  const insets = useSafeAreaInsets();
  const hero = pickHero(msg.completed);
  const coins = [...(msg.completed ?? []).map((q) => ({ slug: q.slug ?? "", title: q.title, status: "Quest done" })),
    ...(msg.steps ?? []).map((q) => ({ slug: q.slug ?? "", title: q.title, status: `${q.tier} reached` }))];
  return (
    <ScrollView contentContainerStyle={{ paddingTop: insets.top + 24, paddingBottom: insets.bottom + 160, paddingHorizontal: 20, alignItems: "center", gap: 16 }}>
      <Animated.View entering={rise()} style={{ alignItems: "center", gap: 10 }}>
        {hero ? (
          <QuestCoin slug={hero.slug!} size={140} view={{ title: hero.title, sub: hero.badge ? `Badge: ${hero.badge}` : null, status: "Quest done" }} />
        ) : (
          <MetalCoin size={120} tier="bronze" initials={initialsOf(r.club)} />
        )}
        <Kicker>{r.result === "collected" ? `Club ${r.collection_count} bagged` : "Visit logged"}</Kicker>
        <Txt v="title" style={{ textAlign: "center" }}>{r.club}</Txt>
        <Txt style={{ fontFamily: fonts.display, fontSize: 24, color: colors.orange }}>
          {[msg.xp ? `+${msg.xp} XP` : null, msg.levelUp ? `Level ${msg.levelUp.level}` : null, msg.levelUp?.coins ? `+${msg.levelUp.coins} coins` : null]
            .filter(Boolean)
            .join(" · ")}
        </Txt>
      </Animated.View>

      {coins.length ? (
        <Animated.View entering={rise(80)} style={{ width: "100%" }}>
          <Panel style={{ gap: 10 }}>
            <Kicker>{coins.length === 1 ? "Coin earned" : `${coins.length} coins earned`}</Kicker>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 12 }}>
              {coins.map((c, i) => (
                <QuestCoin key={i} slug={c.slug} size={56} label="✓" view={{ title: c.title, status: c.status }} />
              ))}
            </View>
          </Panel>
        </Animated.View>
      ) : null}

      {msg.prizes?.map((p, i) => (
        <Animated.View key={i} entering={rise(cascade(i, 120))} style={{ width: "100%" }}>
          <Pressable onPress={() => router.push(p.state === "code" ? "/rewards" : "/pro")} accessibilityRole="button">
            <Panel glow={p.state === "code"} style={{ gap: 4 }}>
              <Kicker>{p.state === "code" ? "Prize in Rewards" : "Held for Hunter Pro"}</Kicker>
              <Txt v="h2">{p.title}</Txt>
              <Txt v="small">
                {p.state === "code" ? `Code ${p.code}` : `Goes in ${p.hold_until ? timeLeft(p.hold_until) : "30 days"}. Tap to claim with Pro.`}
              </Txt>
            </Panel>
          </Pressable>
        </Animated.View>
      ))}

      {slug ? <Crown slug={slug} delay={200} /> : null}
      <NextUp delay={300} />
      {msg.perk ? (
        <Animated.View entering={rise(400)} style={{ width: "100%" }}>
          <PerkPass title={msg.perk.title} details={msg.perk.details} club={r.club} />
        </Animated.View>
      ) : null}
    </ScrollView>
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

const s = StyleSheet.create({
  fill: { flex: 1, backgroundColor: colors.black },
  center: { alignItems: "center", justifyContent: "center" },
  stamp: { position: "absolute", bottom: 14, backgroundColor: colors.orange, paddingHorizontal: 14, paddingVertical: 6, borderRadius: 8, borderWidth: 2, borderColor: colors.sand },
  deskCode: { backgroundColor: colors.orange, borderRadius: radius.lg, paddingHorizontal: 28, paddingVertical: 16, alignItems: "center", marginTop: 8 },
  top: { flexDirection: "row", justifyContent: "space-between", paddingHorizontal: 20, paddingTop: 12 },
  stage: { flex: 1, alignItems: "center", justifyContent: "center", paddingHorizontal: 20 },
  code: { backgroundColor: colors.orange, borderRadius: radius.lg, paddingHorizontal: 24, paddingVertical: 14, alignItems: "center", alignSelf: "stretch" },
  actions: { position: "absolute", left: 20, right: 20, bottom: 0, gap: 4, backgroundColor: "rgba(0,0,0,0.85)", paddingTop: 12 },
});
