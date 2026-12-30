import { router } from "expo-router";
import { useEffect, useRef, type ComponentRef } from "react";
import { FlatList, Image, Pressable, StyleSheet, useWindowDimensions, View } from "react-native";
import { useReducedMotion } from "react-native-reanimated";
import type { Pin } from "@/lib/data";
import { noteSuggested } from "@/lib/usage";
import { colors, fonts } from "@/theme";
import { initialsOf, MetalCoin } from "./coin";
import { growOpen, growWarm, measureOnScreen, MINI, useGrows, useTaken } from "./grow";
import { Txt, tap } from "./kit";
import { Glass, Ribbed } from "./light";
import type { Tier } from "./PlaceList";

const GAP = 12;
export const DECK_H = MINI.h + MINI.inset * 2;

/**
 * Club cards along the bottom of the map. Swiping moves the map to each club, tapping a pin brings
 * its card in, and tapping a card grows it into the club page.
 */
export function MapDeck({
  clubs,
  current,
  onCurrent,
  far,
  tiers,
  boosted,
  from,
}: {
  clubs: Pin[];
  /** The club the map is on, or null before the player has picked one. */
  current: number | null;
  onCurrent: (p: Pin) => void;
  /** "2.1 mi" for a club, when the player's location is known. */
  far: (p: Pin) => string | null;
  tiers: Map<number, Tier>;
  /** Clubs with a Double XP week on now, by slug. */
  boosted: Set<string>;
  /** The filter that brought these clubs up, when the app is what suggested them. */
  from?: "quest" | "crew";
}) {
  const { width } = useWindowDimensions();
  const reduce = useReducedMotion();
  const w = Math.min(330, width - 72);
  const side = (width - w) / 2;
  const list = useRef<FlatList<Pin>>(null);
  const at = useRef(0);
  /** The card being scrolled to after a pin tap, so the ones passed on the way are ignored. */
  const going = useRef<number | null>(null);

  // A pin was tapped (or the deck changed): bring that card to the middle.
  useEffect(() => {
    const i = current == null ? 0 : clubs.findIndex((c) => c.id === current);
    if (i < 0 || i === at.current) return;
    at.current = i;
    going.current = i;
    list.current?.scrollToOffset({ offset: i * (w + GAP), animated: !reduce });
  }, [clubs, current, reduce, w]);

  /** The map moves as soon as a card is the one nearest the middle. */
  const settle = (x: number) => {
    const i = Math.max(0, Math.min(clubs.length - 1, Math.round(x / (w + GAP))));
    if (going.current != null) {
      if (i === going.current) going.current = null;
      return;
    }
    if (i === at.current) return;
    at.current = i;
    onCurrent(clubs[i]!);
  };

  return (
    <FlatList
      ref={list}
      horizontal
      data={clubs}
      keyExtractor={(c) => String(c.id)}
      showsHorizontalScrollIndicator={false}
      snapToInterval={w + GAP}
      decelerationRate="fast"
      disableIntervalMomentum
      contentContainerStyle={{ paddingHorizontal: side, gap: GAP }}
      getItemLayout={(_, index) => ({ length: w + GAP, offset: side + index * (w + GAP), index })}
      onScrollBeginDrag={() => {
        going.current = null;
      }}
      onScroll={(e) => settle(e.nativeEvent.contentOffset.x)}
      scrollEventThrottle={32}
      renderItem={({ item }) => (
        <MapCard c={item} w={w} far={far(item)} tier={tiers.get(item.id) ?? null} boosted={boosted.has(item.slug)} from={from} />
      )}
    />
  );
}

/** The one label on a card: which of the club's coins the player holds. */
const BAGGED: Record<Tier, string> = { bronze: "Bronze Coin", silver: "Silver Coin", gold: "Gold Coin" };

function MapCard({ c, w, far, tier, boosted, from }: { from?: "quest" | "crew"; c: Pin; w: number; far: string | null; tier: Tier | null; boosted: boolean }) {
  const box = useRef<ComponentRef<typeof View>>(null);
  const grows = useGrows();
  const out = useTaken(c.slug);
  const photo = c.plan ? c.photos[0]?.uri : undefined;
  const where = [far, c.town].filter(Boolean).join(", ");
  const status = tier ? BAGGED[tier] : c.partner ? "Not Bagged Yet" : "Not a Partner Yet";
  const badge = boosted ? (
    <View style={s.badge}>
      <Txt style={s.badgeText}>2× XP</Txt>
    </View>
  ) : null;
  // Shared by the card and by the copy that grows out of it.
  const under = (
    <>
      {where ? (
        <Txt style={s.where} numberOfLines={1}>
          {where}
        </Txt>
      ) : null}
      <View style={s.pills}>
        <View style={s.pill}>
          <Txt style={s.pillText} numberOfLines={1}>
            {status}
          </Txt>
        </View>
      </View>
    </>
  );
  const open = () => {
    tap();
    if (from) noteSuggested(c.slug, from);
    const go = () => router.push({ pathname: "/club/[slug]", params: { slug: c.slug } });
    if (!grows || !photo || !box.current) return go();
    measureOnScreen(box, (at) => {
      if (!at) return go();
      growOpen({ slug: c.slug, id: c.id, name: c.name, sub: null, photo, box: at, mini: true, under, dress: badge ? <View style={s.dress}>{badge}</View> : undefined });
    });
  };
  return (
    <Pressable
      onPressIn={() => grows && photo && growWarm(c.slug, c.id)}
      onPress={open}
      accessibilityRole="button"
      accessibilityLabel={[c.name, where, status, boosted ? "Double XP week" : null].filter(Boolean).join(". ")}
      accessibilityHint="Opens the club"
      style={{ width: w }}
    >
      {({ pressed }) => (
      <View ref={box} collapsable={false} style={{ opacity: out ? 0 : 1 }}>
        <View style={{ transform: [{ scale: pressed ? 0.98 : 1 }] }}>
        <Glass radius={MINI.corner} style={s.card}>
          <View style={s.photo}>
            {photo ? (
              <Image source={{ uri: photo }} style={StyleSheet.absoluteFill} resizeMode="cover" alt="" />
            ) : (
              <>
                <Ribbed />
                <MetalCoin size={72} tier={tier} initials={initialsOf(c.name)} club={c.slug} />
              </>
            )}
            {badge}
          </View>
          <View style={{ flex: 1 }}>
            <Txt style={s.name} numberOfLines={2}>
              {c.name}
            </Txt>
            {under}
          </View>
        </Glass>
        </View>
      </View>
      )}
    </Pressable>
  );
}

const s = StyleSheet.create({
  card: { height: DECK_H, padding: MINI.inset, flexDirection: "row", alignItems: "center", gap: MINI.inset },
  photo: { width: MINI.w, height: MINI.h, borderRadius: MINI.radius, overflow: "hidden", backgroundColor: colors.panel2, alignItems: "center", justifyContent: "center" },
  badge: { position: "absolute", left: 6, top: 6, height: 24, paddingHorizontal: 8, borderRadius: 99, backgroundColor: colors.orangeHot, justifyContent: "center" },
  badgeText: { fontFamily: fonts.bodyBold, fontSize: 13, lineHeight: 17, color: "#140500" },
  /** The photo's spot on the card, so the badge fades from the same place as the card grows. */
  dress: { position: "absolute", left: MINI.inset, top: MINI.inset, width: MINI.w, height: MINI.h },
  name: { fontFamily: fonts.display, fontSize: 19, lineHeight: 23, letterSpacing: -0.4 },
  where: { fontSize: 15, lineHeight: 20, color: "#DDD3CD", marginTop: 2 },
  pills: { flexDirection: "row", marginTop: 8 },
  pill: { height: 28, paddingHorizontal: 11, borderRadius: 99, backgroundColor: "rgba(255,255,255,0.12)", justifyContent: "center", flexShrink: 1 },
  pillText: { fontFamily: fonts.bodySemi, fontSize: 13, lineHeight: 17 },
});
