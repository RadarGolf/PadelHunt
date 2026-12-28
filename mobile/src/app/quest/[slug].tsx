import { router, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { BackHandler, Pressable, StyleSheet, useWindowDimensions, View } from "react-native";
import Animated, { Extrapolation, interpolate, runOnJS, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAuth } from "@/lib/auth";
import { getQuestPrizeItems } from "@/lib/character";
import { hasCoin, oneOf, ownedBy, rarity } from "@/lib/coinOwners";
import { getPro, getQuests, isWaiting, questShare, useLoad, type Quest } from "@/lib/data";
import { getQuestPlan } from "@/lib/courts";
import { useNear } from "@/lib/near";
import { shortDay } from "@/lib/when-words";
import { tintFrom, type Tint } from "@/lib/tint";
import { openTab } from "@/lib/nav";
import { colors, fonts, tierColor } from "@/theme";
import { openCoin, QuestCoin, questMetal } from "@/ui/coin";
import { Close, LockIcon } from "@/ui/icons";
import { Button, Empty, Loading, Txt } from "@/ui/kit";
import { Glass, Grain } from "@/ui/light";
import { EASE } from "@/ui/motion";
import { heldPoster, setPosterOut, type From } from "@/ui/poster-store";
import { coinView, daysLeft, goalOf, noWidow, prizeOf, Rising } from "@/ui/quest";
import { SharePreview } from "@/ui/SharePicture";

const leave = () => (router.canGoBack() ? router.back() : router.replace("/quests"));

/** A quest as a full-screen poster. It grows out of its card and goes back into it. */
export default function QuestPoster() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const [held] = useState(() => heldPoster(slug));
  const { session } = useAuth();
  const loaded = useLoad(async () => (held ? held.quest : ((await getQuests()).find((q) => q.slug === slug) ?? null)), [slug, session?.user.id]);
  const quest = held?.quest ?? loaded.data;
  if (quest) return <Poster q={quest} from={held?.from ?? null} />;
  return (
    <View style={{ flex: 1, backgroundColor: colors.black, justifyContent: "center", padding: 20 }}>
      {loaded.loading ? (
        <Loading />
      ) : (
        <Empty title="This quest has ended" body="There are plenty more to chase.">
          <Button label="See the quests" onPress={() => openTab("/quests")} />
        </Empty>
      )}
    </View>
  );
}

function Poster({ q, from }: { q: Quest; from: From | null }) {
  const insets = useSafeAreaInsets();
  const { width: W, height: H } = useWindowDimensions();
  const { session } = useAuth();
  const uid = session?.user.id;
  const reduce = useReducedMotion();
  const pro = useLoad(() => (uid ? getPro() : Promise.resolve(null)), [uid]);
  const prizes = useLoad(() => getQuestPrizeItems().catch(() => new Map<number, { id: number; name: string }>()), []);
  const isPro = !!pro.data?.pro;
  const done = !!q.completedAt;
  const locked = q.proOnly && !isPro && !pro.loading;
  const tint = tintFrom(q.colour);

  const box = from ?? { x: 0, y: H * 0.1, w: W, h: H, coin: { x: W / 2 - 60, y: H * 0.25, size: 120 } };
  const size = Math.min(270, H * 0.31);
  const top = insets.top + Math.max(76, H * 0.12);
  const v = useSharedValue(0);
  const [sharing, setSharing] = useState(false);
  const closing = useRef(false);

  useEffect(() => {
    if (from) setPosterOut(q.slug);
    v.set(reduce ? 1 : withTiming(1, { duration: 560, easing: EASE }));
    return () => setPosterOut(null);
  }, [from, q.slug, reduce, v]);

  const close = useCallback(() => {
    if (closing.current) return;
    closing.current = true;
    if (reduce) return leave();
    v.set(
      withTiming(0, { duration: 380, easing: EASE }, (ok) => {
        if (ok) runOnJS(leave)();
      }),
    );
  }, [reduce, v]);

  /** Off to a tab: the poster goes dark first, so the tab doesn't jump in under it. */
  const off = useSharedValue(0);
  const dark = useAnimatedStyle(() => ({ opacity: off.value }));
  const leaveTo = (tab: "/map") => {
    if (closing.current) return;
    closing.current = true;
    if (reduce) return openTab(tab);
    off.set(
      withTiming(1, { duration: 180 }, (ok) => {
        if (ok) runOnJS(openTab)(tab);
      }),
    );
  };

  useEffect(() => {
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      if (sharing) setSharing(false);
      else close();
      return true;
    });
    return () => sub.remove();
  }, [close, sharing]);

  /* ---------- movement ---------- */
  // Opened from a coin on a shelf, not a card: the light starts as a disc hidden behind the coin.
  const bare = box.coin.size === box.w;
  const scrim = useAnimatedStyle(() => ({ opacity: interpolate(v.value, [0, 1], [0, 0.9]) }));
  const sheet = useAnimatedStyle(() => {
    const g = v.value;
    const mix = (a: number, b: number) => a + (b - a) * g;
    return { left: mix(box.x, 0), top: mix(box.y, 0), width: mix(box.w, W), height: mix(box.h, H), borderRadius: (bare ? box.w / 2 : 28) * (1 - g), opacity: from ? 1 : g };
  });
  // The poster itself is drawn once at full size and uncovered, so growing costs nothing to redraw.
  const ground = useAnimatedStyle(() => ({ opacity: interpolate(v.value, [0, 0.5], [(done && bare) || q.featuredBy ? 1 : 0, 1], Extrapolation.CLAMP) }));
  const coin = useAnimatedStyle(() => {
    const g = v.value;
    const mix = (a: number, b: number) => a + (b - a) * g;
    const at = { x: (W - size) / 2, y: top };
    const s = mix(box.coin.size / size, 1);
    // Position inside the growing sheet, so take the sheet's own corner off.
    const x = mix(box.coin.x, at.x) - mix(box.x, 0);
    const y = mix(box.coin.y, at.y) - mix(box.y, 0);
    return { transform: [{ translateX: x - (size * (1 - s)) / 2 }, { translateY: y - (size * (1 - s)) / 2 }, { scale: s }] };
  });
  const words = useAnimatedStyle(() => {
    const o = interpolate(v.value, [0.45, 1], [0, 1], Extrapolation.CLAMP);
    return { opacity: o, transform: [{ translateY: (1 - interpolate(v.value, [0.45, 1], [0, 1], Extrapolation.CLAMP)) * 24 }] };
  });

  // A quest we can work out gets a plan. Ones about friends or brand-new events just get played.
  const near = useNear();
  const canPlan = !!session && !done && !locked && !isWaiting(q);
  const plan = useLoad(() => (canPlan && near.ready ? getQuestPlan(q.slug, near.at).catch(() => null) : Promise.resolve(null)), [q.slug, canPlan, near.ready, near.at?.lat, near.at?.lng]);
  const plans = plan.data?.result === "ok" || plan.data?.result === "no_days";
  const finish = plan.data?.result === "ok" ? plan.data.finish : null;
  const openPlan = () => router.push({ pathname: "/quest-plan/[slug]", params: { slug: q.slug } });

  const left = daysLeft(q);
  const goal = goalOf(q);
  const steps = goal > 1 && goal <= 10 && !done;
  const item = prizes.data?.get(q.id);
  const cta = done
    ? { label: "Share it", go: () => setSharing(true) }
    : !session
      ? { label: "Sign in to start", go: () => router.push("/sign-in") }
      : locked
        ? { label: "Unlock with Hunter Pro", go: () => router.push("/pro") }
        : { label: "Find a club", go: () => leaveTo("/map") };

  return (
    <View style={{ flex: 1 }} accessibilityViewIsModal>
      <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: colors.black }, scrim]} />
      <Animated.View style={[st.sheet, sheet]}>
        <Animated.View pointerEvents="none" style={[{ position: "absolute", left: 0, bottom: 0, width: W, height: H }, ground]}>
          <Ground tint={tint} lit={done || !!q.featuredBy ? 1 : 0.35 + 0.65 * questShare(q)} />
        </Animated.View>

        <Animated.View style={[{ position: "absolute", left: 0, top: 0, width: size, height: size }, coin]}>
          <Pressable onPress={() => openCoin(q.slug, coinView(q), false, { x: (W - size) / 2, y: top, w: size }, questMetal(q))} accessibilityRole="button" accessibilityLabel={`Look at the ${q.title} coin`}>
            <QuestCoin slug={q.slug} metal={questMetal(q)} size={size} label={done ? "✓" : String(goal)} />
          </Pressable>
        </Animated.View>

        <Animated.View style={[{ position: "absolute", left: 0, top: 0, width: W, height: H }, words]} pointerEvents="box-none">
          <Txt style={[st.top, { top: insets.top + 24 }]} numberOfLines={1}>
            {done ? "Quest complete" : q.featuredBy ? `Featured by ${q.featuredBy}` : q.proOnly ? "Hunter Pro quest" : (left ?? q.category ?? "Quest")}
          </Txt>
          <View style={[st.words, { top: top + size + H * 0.035, bottom: insets.bottom + (plans ? 172 : 104) }]}>
            <Txt v={done ? "win" : "display"} style={done ? st.won : st.title} numberOfLines={3} adjustsFontSizeToFit accessibilityRole="header">
              {noWidow(q.title)}
            </Txt>
            {q.description ? <Txt style={st.desc}>{noWidow(q.description)}</Txt> : null}
            {steps ? (
              <View style={st.steps} accessible accessibilityLabel={`${q.progress} of ${goal} done`}>
                {Array.from({ length: goal }, (_, i) => (
                  <View key={i} style={[st.step, { width: Math.min(40, 200 / goal) }, i < q.progress && { backgroundColor: colors.white }]} />
                ))}
              </View>
            ) : null}
            {q.tierTargets?.length && !done ? (
              <View style={{ flexDirection: "row", gap: 8, marginTop: 16 }}>
                {(["bronze", "silver", "gold"] as const).slice(0, q.tierTargets.length).map((t, k) => (
                  <View key={t} style={st.tier} accessible accessibilityLabel={`${t} at ${q.tierTargets![k]}${q.progress >= q.tierTargets![k]! ? ", done" : ""}`}>
                    <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: tierColor(t), opacity: q.progress >= q.tierTargets![k]! ? 1 : 0.45 }} />
                    <Txt style={st.tierText}>{q.tierTargets![k]}</Txt>
                  </View>
                ))}
              </View>
            ) : null}
            <Txt style={st.prize}>
              {done
                ? [q.xp ? `+${q.xp} XP` : null, q.coins ? `+${q.coins} coins` : null].filter(Boolean).join(", ") || prizeOf(q)
                : [steps ? null : isWaiting(q) ? "Waiting for more clubs to join" : `${Math.min(q.progress, goal)} of ${goal} done`, q.reward ?? [q.xp ? `${q.xp} XP` : null, q.coins ? `${q.coins} coins` : null].filter(Boolean).join(" and ")]
                    .filter(Boolean)
                    .join(", ")}
            </Txt>
            {q.owned ? (
              done ? (
                <View accessible style={{ alignItems: "center", marginTop: 16 }}>
                  <Txt v="win" style={st.oneOf}>
                    {oneOf(q.owned)}
                  </Txt>
                  <Txt style={st.rarity}>{rarity(q.owned)}</Txt>
                </View>
              ) : (
                <Txt style={[st.rarity, { marginTop: 10 }]}>{hasCoin(q) ? `${oneOf(q.owned)}. ${rarity(q.owned)}` : ownedBy(q.owned)}</Txt>
              )
            ) : null}
            {item ? (
              <Pressable onPress={() => router.push({ pathname: "/item/[id]", params: { id: String(item.id) } })} accessibilityRole="link" style={st.item}>
                {isPro ? null : <LockIcon size={15} color={colors.white} />}
                <Txt style={{ fontFamily: fonts.bodySemi, fontSize: 15 }} numberOfLines={1}>
                  {isPro ? item.name : `${item.name}, with Hunter Pro`}
                </Txt>
              </Pressable>
            ) : null}
          </View>
          <View style={[st.actions, { bottom: insets.bottom + 24 }]}>
            {plans ? (
              <>
                {finish ? (
                  <Txt style={st.finish}>{`You could finish by ${shortDay(finish)}, on days you’re free`}</Txt>
                ) : null}
                <Button label="Plan it for me" onPress={openPlan} />
                <Button kind="secondary" label="See the clubs" onPress={() => leaveTo("/map")} />
              </>
            ) : (
              <Button label={cta.label} onPress={cta.go} />
            )}
          </View>
          <Pressable onPress={close} accessibilityRole="button" accessibilityLabel="Close" hitSlop={8} style={[st.close, { top: insets.top + 12 }]}>
            <Glass radius={23} style={st.closeIn}>
              <View>
                <Close size={20} color={colors.white} />
              </View>
            </Glass>
          </Pressable>
        </Animated.View>

      </Animated.View>
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: colors.black }, dark]} />
      {sharing ? (
        <SharePreview
          moment={{ kind: "quest", slug: q.slug, title: q.title, metal: questMetal(q), tier: questMetal(q) ?? null, with: q.featuredBy, owners: q.owned?.owners ?? null }}
          onClose={() => setSharing(false)}
        />
      ) : null}
    </View>
  );
}

/** Light rising up a poster, in the quest's colour. */
function Ground({ tint, lit }: { tint: Tint; lit: number }) {
  return (
    <View style={[StyleSheet.absoluteFill, { backgroundColor: "#070404" }]}>
      <Rising fill={lit} tint={tint} stretch={0.92} />
      <Grain opacity={0.14} />
    </View>
  );
}

const st = StyleSheet.create({
  sheet: { position: "absolute", overflow: "hidden", backgroundColor: "#0E0A09" },
  top: { position: "absolute", left: 72, right: 72, fontFamily: fonts.bodySemi, fontSize: 17, lineHeight: 22, textAlign: "center" },
  words: { position: "absolute", left: 28, right: 28, alignItems: "center" },
  title: { fontSize: 42, lineHeight: 44, letterSpacing: -1.6, textAlign: "center" },
  won: { fontSize: 32, lineHeight: 41, letterSpacing: -1.6, textAlign: "center" },
  desc: { fontSize: 18, lineHeight: 25, textAlign: "center", marginTop: 12 },
  steps: { flexDirection: "row", justifyContent: "center", gap: 7, marginTop: 20 },
  step: { height: 7, borderRadius: 4, backgroundColor: "rgba(255,255,255,0.28)" },
  tier: { flexDirection: "row", alignItems: "center", gap: 8, height: 36, paddingHorizontal: 14, borderRadius: 99, backgroundColor: "rgba(10,5,4,0.55)" },
  tierText: { fontFamily: fonts.bodySemi, fontSize: 15 },
  prize: { fontFamily: fonts.bodySemi, fontSize: 18, lineHeight: 25, textAlign: "center", marginTop: 16 },
  oneOf: { fontSize: 22, lineHeight: 30, letterSpacing: -0.8, textAlign: "center" },
  rarity: { fontSize: 16, lineHeight: 22, textAlign: "center", color: "#EADFD8" },
  item: { flexDirection: "row", alignItems: "center", gap: 8, minHeight: 44, paddingHorizontal: 16, marginTop: 10, borderRadius: 99, backgroundColor: "rgba(10,5,4,0.55)" },
  actions: { position: "absolute", left: 18, right: 18, gap: 10 },
  finish: { fontFamily: fonts.bodySemi, fontSize: 15, textAlign: "center", marginBottom: 4 },
  close: { position: "absolute", right: 16 },
  closeIn: { width: 46, height: 46, alignItems: "center", justifyContent: "center" },
});
