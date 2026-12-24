import { router, useLocalSearchParams } from "expo-router";
import * as Sharing from "expo-sharing";
import { useCallback, useEffect, useRef, useState } from "react";
import { BackHandler, Image, Pressable, StyleSheet, useWindowDimensions, View, type HostInstance } from "react-native";
import Animated, { Extrapolation, interpolate, runOnJS, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { captureRef } from "react-native-view-shot";
import { useAuth } from "@/lib/auth";
import { getQuestPrizeItems } from "@/lib/character";
import { hasCoin, oneOf, ownedBy, rarity } from "@/lib/coinOwners";
import { getPro, getProfile, getQuests, isWaiting, questShare, useLoad, type Quest } from "@/lib/data";
import { tintFrom, type Tint } from "@/lib/tint";
import { openTab } from "@/lib/nav";
import { colors, fonts, tierColor } from "@/theme";
import { openCoin, QuestCoin, questMetal } from "@/ui/coin";
import { Close, LockIcon } from "@/ui/icons";
import { Button, Empty, Loading, Txt, tap } from "@/ui/kit";
import { Glass, Grain } from "@/ui/light";
import { EASE } from "@/ui/motion";
import { heldPoster, setPosterOut, type From } from "@/ui/poster-store";
import { coinView, daysLeft, goalOf, noWidow, prizeOf, Rising } from "@/ui/quest";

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
  const me = useLoad(() => (uid ? getProfile(uid) : Promise.resolve(null)), [uid]);
  const prizes = useLoad(() => getQuestPrizeItems().catch(() => new Map<number, { id: number; name: string }>()), []);
  const isPro = !!pro.data?.pro;
  const done = !!q.completedAt;
  const locked = q.proOnly && !isPro && !pro.loading;
  const tint = tintFrom(q.colour);

  const box = from ?? { x: 0, y: H * 0.1, w: W, h: H, coin: { x: W / 2 - 60, y: H * 0.25, size: 120 } };
  const size = Math.min(270, H * 0.31);
  const top = insets.top + Math.max(76, H * 0.12);
  const v = useSharedValue(0);
  /** 0 is the poster page, 1 is the picture to share. */
  const pic = useSharedValue(0);
  const [sharing, setSharing] = useState(false);
  const [note, setNote] = useState<string | null>(null);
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

  const endShare = useCallback(() => {
    pic.set(withTiming(0, { duration: reduce ? 0 : 320, easing: EASE }));
    setSharing(false);
    setNote(null);
  }, [pic, reduce]);

  useEffect(() => {
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      if (sharing) endShare();
      else close();
      return true;
    });
    return () => sub.remove();
  }, [close, endShare, sharing]);

  /* ---------- the picture people post ---------- */
  const shot = useRef<HostInstance>(null);
  const [busy, setBusy] = useState(false);
  const picH = Math.min(H - insets.top - insets.bottom - 230, ((W - 80) * 16) / 9);
  const picW = (picH * 9) / 16;
  const send = async () => {
    setBusy(true);
    setNote(null);
    try {
      const uri = await captureRef(shot, { format: "png", width: 1080, height: 1920 });
      if (!(await Sharing.isAvailableAsync())) throw new Error("Sharing isn't available on this phone.");
      await Sharing.shareAsync(uri, { mimeType: "image/png", dialogTitle: `Share ${q.title}`, UTI: "public.png" });
      tap("success");
    } catch (e) {
      setNote(e instanceof Error ? e.message : "Couldn't make the picture. Try again.");
    } finally {
      setBusy(false);
    }
  };
  const startShare = () => {
    setSharing(true);
    pic.set(withTiming(1, { duration: reduce ? 0 : 420, easing: EASE }));
  };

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
    return { opacity: 1 - pic.value, transform: [{ translateX: x - (size * (1 - s)) / 2 }, { translateY: y - (size * (1 - s)) / 2 }, { scale: s }] };
  });
  const words = useAnimatedStyle(() => {
    const o = interpolate(v.value, [0.45, 1], [0, 1], Extrapolation.CLAMP) * (1 - pic.value);
    return { opacity: o, transform: [{ translateY: (1 - interpolate(v.value, [0.45, 1], [0, 1], Extrapolation.CLAMP)) * 24 }] };
  });
  const picture = useAnimatedStyle(() => ({ opacity: pic.value, transform: [{ scale: interpolate(pic.value, [0, 1], [1.16, 1]) }] }));
  const dim = useAnimatedStyle(() => ({ opacity: pic.value }));

  const left = daysLeft(q);
  const goal = goalOf(q);
  const steps = goal > 1 && goal <= 10 && !done;
  const item = prizes.data?.get(q.id);
  const cta = done
    ? { label: "Share it", go: startShare }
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
          <Pressable onPress={() => openCoin(q.slug, coinView(q), false, { x: (W - size) / 2, y: top, w: size }, questMetal(q))} accessibilityRole="button" accessibilityLabel={`Look at the ${q.title} coin`} disabled={sharing}>
            <QuestCoin slug={q.slug} metal={questMetal(q)} size={size} label={done ? "✓" : String(goal)} />
          </Pressable>
        </Animated.View>

        <Animated.View style={[{ position: "absolute", left: 0, top: 0, width: W, height: H }, words]} pointerEvents={sharing ? "none" : "box-none"}>
          <Txt style={[st.top, { top: insets.top + 24 }]} numberOfLines={1}>
            {done ? "Quest complete" : q.featuredBy ? `Featured by ${q.featuredBy}` : q.proOnly ? "Hunter Pro quest" : (left ?? q.category ?? "Quest")}
          </Txt>
          <View style={[st.words, { top: top + size + H * 0.035, bottom: insets.bottom + 104 }]}>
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
            <Button label={cta.label} onPress={cta.go} />
          </View>
          <Pressable onPress={close} accessibilityRole="button" accessibilityLabel="Close" hitSlop={8} style={[st.close, { top: insets.top + 12 }]}>
            <Glass radius={23} style={st.closeIn}>
              <View>
                <Close size={20} color={colors.white} />
              </View>
            </Glass>
          </Pressable>
        </Animated.View>

        {sharing ? (
          <View style={{ position: "absolute", left: 0, top: 0, width: W, height: H, alignItems: "center", paddingTop: insets.top + 24 }}>
            <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: colors.black }, dim]} />
            <Animated.View style={[{ borderRadius: 34, overflow: "hidden" }, picture]}>
              <View ref={shot} collapsable={false}>
                <SharePicture q={q} tint={tint} w={picW} handle={me.data?.handle ?? null} />
              </View>
            </Animated.View>
            <Animated.View style={[st.actions, { bottom: insets.bottom + 24, gap: 10 }, dim]}>
              {note ? <Txt style={{ textAlign: "center" }}>{note}</Txt> : null}
              <Button label="Share picture" busy={busy} onPress={send} />
              <Button kind="secondary" label="Back" onPress={endShare} />
            </Animated.View>
          </View>
        ) : null}
      </Animated.View>
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: colors.black }, dark]} />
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

/** The 9:16 picture that gets shared. Every size follows its width, so it prints the same on any phone. */
function SharePicture({ q, tint, w, handle }: { q: Quest; tint: Tint; w: number; handle: string | null }) {
  const u = w / 100;
  const mark = 3.4 * u;
  return (
    <View style={{ width: w, height: (w * 16) / 9, alignItems: "center", backgroundColor: "#070404" }}>
      <Ground tint={tint} lit={1} />
      <Txt style={{ position: "absolute", top: 15 * u, fontFamily: fonts.bodySemi, fontSize: 4.6 * u }}>
        {q.featuredBy ? `Quest complete, with ${q.featuredBy}` : "Quest complete"}
      </Txt>
      <View style={{ marginTop: 32 * u }}>
        <QuestCoin slug={q.slug} metal={questMetal(q)} size={62 * u} label="✓" />
      </View>
      <Txt v="win" style={{ fontSize: 9 * u, lineHeight: 11.6 * u, letterSpacing: -0.4 * u, textAlign: "center", marginTop: 8 * u, paddingHorizontal: 6 * u }} numberOfLines={3} adjustsFontSizeToFit>
        {noWidow(q.title)}
      </Txt>
      {q.description ? (
        <Txt style={{ fontSize: 4.6 * u, lineHeight: 6.4 * u, textAlign: "center", marginTop: 3.5 * u, paddingHorizontal: 12 * u }} numberOfLines={3}>
          {noWidow(q.description)}
        </Txt>
      ) : null}
      {q.owned && hasCoin(q) ? (
        <Txt v="win" style={{ fontSize: 5.4 * u, lineHeight: 7.4 * u, letterSpacing: -0.2 * u, marginTop: 6 * u }}>
          {oneOf(q.owned)}
        </Txt>
      ) : null}
      <View style={{ position: "absolute", bottom: 14 * u, alignItems: "center", gap: 3 * u }}>
        {handle ? <Txt style={{ fontFamily: fonts.bodySemi, fontSize: 4.6 * u }}>@{handle}</Txt> : null}
        <View style={{ flexDirection: "row", gap: mark * 0.35 }}>
          <Image source={require("../../../assets/wordmark-padel.png")} style={{ width: mark * (1053 / 159), height: mark }} tintColor={colors.white} alt="" />
          <Image source={require("../../../assets/wordmark-hunt.png")} style={{ width: mark * (871 / 159), height: mark }} tintColor={colors.white} alt="" />
        </View>
      </View>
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
  actions: { position: "absolute", left: 18, right: 18 },
  close: { position: "absolute", right: 16 },
  closeIn: { width: 46, height: 46, alignItems: "center", justifyContent: "center" },
});
