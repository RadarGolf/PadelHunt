import { LinearGradient } from "expo-linear-gradient";
import { useEffect, useId, useRef, type ComponentRef, type ReactNode } from "react";
import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from "react-native-reanimated";
import Svg, { Defs, RadialGradient, Rect, Stop } from "react-native-svg";
import { hasCoin, oneOf, ownedBy, rarity } from "@/lib/coinOwners";
import { isWaiting, questShare, type Quest } from "@/lib/data";
import { tintFrom, type Tint } from "@/lib/tint";
import { colors, fonts } from "@/theme";
import { QuestCoin, questMetal } from "./coin";
import { measureOnScreen } from "./grow";
import { LockIcon } from "./icons";
import { Txt, tap } from "./kit";
import { Grain, Pool } from "./light";
import { EASE } from "./motion";
import { openPoster, usePosterOut } from "./poster-store";

export const goalOf = (q: Quest) => q.goal ?? q.target;

/** How far along a quest is, in words: "4 of 5". */
export const stepsOf = (q: Quest) =>
  isWaiting(q) ? "Needs more clubs" : `${Math.min(q.progress, goalOf(q))} of ${goalOf(q)}`;

/** What the full-screen coin viewer says about a quest: how rare its coin is once you have it. */
export const coinView = (q: Quest) => ({
  title: q.title,
  sub: q.description,
  status:
    hasCoin(q) && q.owned
      ? `${oneOf(q.owned)}. ${rarity(q.owned)}`
      : [q.completedAt ? "Earned" : isWaiting(q) || !q.progress ? "Not earned yet" : `${stepsOf(q)} done`, q.owned ? ownedBy(q.owned) : null].filter(Boolean).join(". "),
});

/** The card's bottom left: days left, then steps. A one-step quest has no steps worth counting, so it says who has the coin. */
const cardFact = (q: Quest) =>
  daysLeft(q) ?? (q.owned && (isWaiting(q) || goalOf(q) === 1) ? ownedBy(q.owned, true) : stepsOf(q));

/** Keeps the last two words together (three in a sentence), so a last line is never one word alone. */
export const noWidow = (t: string) => {
  const words = t.trim().split(/\s+/);
  if (words.length < 3 || t.includes("\n")) return t;
  const keep = words.length > 7 ? 3 : 2;
  return `${words.slice(0, -keep).join(" ")} ${words.slice(-keep).join("\u00A0")}`;
};

export const prizeOf = (q: Quest) => q.reward ?? (q.xp ? `${q.xp} XP` : q.coins ? `${q.coins} coins` : null);

export function daysLeftOf(endsAt: string | null) {
  if (!endsAt) return null;
  const days = Math.ceil((new Date(endsAt).getTime() - Date.now()) / 86400000);
  return days < 0 ? null : days <= 1 ? "Last day" : `${days} days left`;
}
export const daysLeft = (q: Quest) => (q.completedAt ? null : daysLeftOf(q.endsAt));

/** Light rising from below the bottom edge. `fill` 0 to 1 is how far it has climbed. */
export function Rising({ fill, tint, stretch = 1 }: { fill: number; tint: Tint; stretch?: number }) {
  const id = `rise${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  // Drawn in a square and stretched to the card, so the glow becomes a wide, low ellipse.
  const r = (30 + 66 * fill) * stretch;
  // On Android a "100%" drawing leaves out its parent's padding, so a padded card was only partly lit.
  // This layer has no padding of its own, so the light always reaches the edges.
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Svg width="100%" height="100%" viewBox="0 0 100 100" preserveAspectRatio="none">
        <Defs>
          <RadialGradient id={id} gradientUnits="userSpaceOnUse" cx={50} cy={112} fx={50} fy={112} r={r}>
            <Stop offset="0" stopColor={tint.light} />
            <Stop offset="0.3" stopColor={tint.mid} />
            <Stop offset="0.66" stopColor={tint.deep} />
            <Stop offset="1" stopColor={tint.deep} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Rect width={100} height={100} fill={`url(#${id})`} />
      </Svg>
    </View>
  );
}

const CARD_LIGHT: Tint = { light: "#FF8A3D", mid: "#D94600", deep: "#A30A01" };

/**
 * An everyday card lit from its bottom edge: the closer the quest is to done, the higher the light.
 * The light climbs when progress changes.
 */
export function LitCard({ share, children, style }: { share: number; children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const reduce = useReducedMotion();
  const on = useSharedValue(reduce ? 1 : 0);
  useEffect(() => {
    on.set(reduce ? 1 : withTiming(1, { duration: 900, easing: EASE }));
  }, [on, reduce, share]);
  const light = useAnimatedStyle(() => ({ opacity: on.value, transform: [{ translateY: (1 - on.value) * 24 }] }));
  return (
    <View style={[s.lit, style]}>
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, light]}>
        <View style={[StyleSheet.absoluteFill, { opacity: 0.16 + 0.74 * share }]}>
          <Rising fill={share} tint={CARD_LIGHT} />
        </View>
        {share > 0 ? (
          <LinearGradient
            colors={["rgba(255,190,130,0)", "rgba(255,200,150,0.95)", "rgba(255,190,130,0)"]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 0 }}
            style={[s.edge, { opacity: share }]}
          />
        ) : null}
      </Animated.View>
      <Grain opacity={0.06} />
      {children}
    </View>
  );
}

/** Measures a card and its coin, then grows the card into the quest's poster. */
function usePoster(q: Quest, coinOnly = false) {
  const box = useRef<ComponentRef<typeof View>>(null);
  const coin = useRef<ComponentRef<typeof View>>(null);
  const out = usePosterOut(q.slug);
  const open = () => {
    tap();
    const card = coinOnly ? coin : box;
    if (!card.current || !coin.current) return openPoster(q, null);
    measureOnScreen(card, (at) => {
      if (!at) return openPoster(q, null);
      measureOnScreen(coin, (c) => openPoster(q, c && { ...at, coin: { x: c.x, y: c.y, size: c.w } }));
    });
  };
  return { box, coin, open, hidden: { opacity: out ? 0 : 1 } };
}

const say = (q: Quest) =>
  [q.title, q.description, q.completedAt ? "Finished" : stepsOf(q), q.owned ? ownedBy(q.owned) : null, prizeOf(q), daysLeft(q)]
    .filter(Boolean)
    .join(". ");

/** The everyday quest card. */
export function QuestCard({ q, locked }: { q: Quest; locked?: boolean }) {
  const { box, coin, open, hidden } = usePoster(q);
  return (
    <Pressable
      onPress={open}
      accessibilityRole="button"
      accessibilityLabel={`${locked ? "Hunter Pro quest. " : ""}${say(q)}`}
      style={({ pressed }) => ({ transform: [{ scale: pressed ? 0.98 : 1 }] })}
    >
      <View ref={box} collapsable={false} style={hidden}>
        <LitCard share={locked ? 0 : questShare(q)} style={s.card}>
          <View ref={coin} collapsable={false}>
            <QuestCoin slug={q.slug} metal={questMetal(q)} size={84} label={String(goalOf(q))} />
          </View>
          <View style={{ flex: 1 }}>
            <Txt style={s.title} numberOfLines={2}>
              {noWidow(q.title)}
            </Txt>
            {q.description ? (
              <Txt style={s.desc} numberOfLines={2}>
                {noWidow(q.description)}
              </Txt>
            ) : null}
            <View style={s.foot}>
              {locked ? (
                <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                  <LockIcon size={15} color={colors.white} />
                  <Txt style={s.fact}>Hunter Pro</Txt>
                </View>
              ) : (
                <Txt style={s.fact}>{cardFact(q)}</Txt>
              )}
              {prizeOf(q) ? (
                <Txt style={[s.fact, { flexShrink: 1, textAlign: "right" }]} numberOfLines={1}>
                  {prizeOf(q)}
                </Txt>
              ) : null}
            </View>
          </View>
        </LitCard>
      </View>
    </Pressable>
  );
}

/** A brand or influencer quest: a small poster in their colour. */
export function FeaturedCard({ q }: { q: Quest }) {
  const { box, coin, open, hidden } = usePoster(q);
  const tint = tintFrom(q.colour);
  return (
    <Pressable
      onPress={open}
      accessibilityRole="button"
      accessibilityLabel={`Featured by ${q.featuredBy}. ${say(q)}`}
      style={({ pressed }) => ({ transform: [{ scale: pressed ? 0.98 : 1 }] })}
    >
      <View ref={box} collapsable={false} style={[s.feature, { backgroundColor: tint.deep }, hidden]}>
        <Rising fill={1} tint={tint} />
        <Grain opacity={0.12} />
        <View ref={coin} collapsable={false} style={s.featureCoin}>
          <QuestCoin slug={q.slug} metal={questMetal(q)} size={132} label={String(goalOf(q))} />
        </View>
        <Txt style={{ fontFamily: fonts.bodyMedium, fontSize: 15 }} numberOfLines={1}>
          Featured by {q.featuredBy}
        </Txt>
        <View style={{ flex: 1 }} />
        <Txt v="title" style={{ maxWidth: "62%" }} numberOfLines={2}>
          {noWidow(q.title)}
        </Txt>
        <Txt style={{ fontSize: 15, marginTop: 4 }} numberOfLines={1}>
          {[stepsOf(q), daysLeft(q)].filter(Boolean).join(", ")}
        </Txt>
      </View>
    </Pressable>
  );
}

/** A finished quest: its coin in a soft light, the name and how rare it is. Opens the poster to share. */
export function FinishedCard({ q }: { q: Quest }) {
  const { box, coin, open, hidden } = usePoster(q);
  return (
    <Pressable
      onPress={open}
      accessibilityRole="button"
      accessibilityLabel={`${q.title}. Finished. ${q.owned ? `${oneOf(q.owned)}. ` : ""}Open the poster`}
      style={({ pressed }) => ({ width: "48.4%", transform: [{ scale: pressed ? 0.97 : 1 }] })}
    >
      <View ref={box} collapsable={false} style={[s.done, hidden]}>
        <Pool colour={q.colour ?? "#F16001"} strength={0.5} width={260} height={230} style={{ top: -41, left: "50%", marginLeft: -130 }} />
        <Grain opacity={0.06} />
        <View ref={coin} collapsable={false}>
          <QuestCoin slug={q.slug} metal={questMetal(q)} size={112} label="✓" />
        </View>
        <View style={s.doneName}>
          <Txt style={s.doneTitle} numberOfLines={2}>
            {noWidow(q.title)}
          </Txt>
        </View>
        {q.owned ? <Txt style={s.doneCount}>{oneOf(q.owned)}</Txt> : null}
      </View>
    </Pressable>
  );
}

/** A finished quest's coin on a shelf. Its poster grows out of it. */
export function ShelfCoin({ q, size, name = q.title }: { q: Quest; size: number; name?: string }) {
  const { coin, open, hidden } = usePoster(q, true);
  return (
    <Pressable
      onPress={open}
      accessibilityRole="button"
      accessibilityLabel={`${q.title}. ${q.completedAt ? "Finished" : `${q.tier} coin so far`}. ${q.owned ? `${oneOf(q.owned)}. ` : ""}Open the poster`}
      style={({ pressed }) => ({ alignItems: "center", gap: 8, transform: [{ scale: pressed ? 0.96 : 1 }] })}
    >
      <View ref={coin} collapsable={false} style={hidden}>
        <QuestCoin slug={q.slug} metal={questMetal(q)} size={size} label="✓" />
      </View>
      <View>
        <Txt numberOfLines={2} style={{ fontFamily: fonts.bodySemi, fontSize: 15, lineHeight: 19, textAlign: "center" }}>
          {name}
        </Txt>
        {q.owned && hasCoin(q) ? <Txt style={{ fontSize: 14, lineHeight: 19, color: "#E9E1DC", textAlign: "center" }}>{oneOf(q.owned)}</Txt> : null}
      </View>
    </Pressable>
  );
}

const s = StyleSheet.create({
  lit: { borderRadius: 28, backgroundColor: "#0E0A09", overflow: "hidden", borderWidth: 1, borderColor: "rgba(255,255,255,0.06)" },
  edge: { position: "absolute", left: 0, right: 0, bottom: 0, height: 2 },
  card: { flexDirection: "row", alignItems: "center", gap: 14, padding: 16, minHeight: 124 },
  title: { fontFamily: fonts.display, fontSize: 20, lineHeight: 24, letterSpacing: -0.5 },
  desc: { fontSize: 15, lineHeight: 20, color: "#E9E1DC", marginTop: 3 },
  foot: { flexDirection: "row", justifyContent: "space-between", gap: 12, marginTop: 9 },
  fact: { fontFamily: fonts.bodySemi, fontSize: 15, lineHeight: 20 },
  feature: { height: 172, borderRadius: 28, overflow: "hidden", paddingVertical: 18, paddingHorizontal: 20 },
  featureCoin: { position: "absolute", right: 14, top: 20 },
  done: { borderRadius: 28, overflow: "hidden", backgroundColor: "#0E0A09", borderWidth: 1, borderColor: "rgba(255,255,255,0.06)", alignItems: "center", paddingTop: 18, paddingBottom: 16, paddingHorizontal: 12 },
  doneName: { height: 44, justifyContent: "center", marginTop: 12 },
  doneTitle: { fontFamily: fonts.display, fontSize: 17, lineHeight: 21, letterSpacing: -0.3, textAlign: "center" },
  doneCount: { fontSize: 15, lineHeight: 20, color: "#E9E1DC", marginTop: 4 },
});
