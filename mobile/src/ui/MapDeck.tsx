import { router } from "expo-router";
import { useEffect, useRef, type ComponentRef } from "react";
import { FlatList, Image, Pressable, StyleSheet, useWindowDimensions, View } from "react-native";
import { useReducedMotion } from "react-native-reanimated";
import type { Pin } from "@/lib/data";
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
  friends,
}: {
  clubs: Pin[];
  /** The club the map is on, or null before the player has picked one. */
  current: number | null;
  onCurrent: (p: Pin) => void;
  /** "2.1 mi" for a club, when the player's location is known. */
  far: (p: Pin) => string | null;
  tiers: Map<number, Tier>;
  boosted: Set<string>;
  friends: Map<number, number>;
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
        <MapCard c={item} w={w} far={far(item)} tier={tiers.get(item.id) ?? null} boosted={boosted.has(item.slug)} friends={friends.get(item.id) ?? 0} />
      )}
    />
  );
}

function MapCard({ c, w, far, tier, boosted, friends }: { c: Pin; w: number; far: string | null; tier: Tier | null; boosted: boolean; friends: number }) {
  const box = useRef<ComponentRef<typeof View>>(null);
  const grows = useGrows();
  const out = useTaken(c.slug);
  const photo = c.plan ? c.photos[0]?.uri : undefined;
  const where = [far, c.town].filter(Boolean).join(", ");
  const pills = c.partner
    ? [
        c.score ? `★ ${c.score.toFixed(1)}` : null,
        boosted ? "Double XP" : null,
        friends ? `${friends} ${friends === 1 ? "friend" : "friends"}` : null,
        tier ? "Bagged" : "Not bagged yet",
      ]
        .filter((t): t is string => !!t)
        .slice(0, 2)
    : ["Not a partner yet"];
  // Shared by the card and by the copy that grows out of it.
  const under = (
    <>
      {where ? (
        <Txt style={s.where} numberOfLines={1}>
          {where}
        </Txt>
      ) : null}
      <View style={s.pills}>
        {pills.map((t) => (
          <View key={t} style={s.pill}>
            <Txt style={s.pillText} numberOfLines={1}>
              {t}
            </Txt>
          </View>
        ))}
      </View>
    </>
  );
  const open = () => {
    tap();
    const go = () => router.push({ pathname: "/club/[slug]", params: { slug: c.slug } });
    if (!grows || !photo || !box.current) return go();
    measureOnScreen(box, (at) => {
      if (!at) return go();
      growOpen({ slug: c.slug, id: c.id, name: c.name, sub: null, photo, box: at, mini: true, under });
    });
  };
  return (
    <Pressable
      onPressIn={() => grows && photo && growWarm(c.slug, c.id)}
      onPress={open}
      accessibilityRole="button"
      accessibilityLabel={[c.name, where, ...pills].filter(Boolean).join(". ")}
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
                <MetalCoin size={72} tier={tier} initials={initialsOf(c.name)} />
              </>
            )}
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
  name: { fontFamily: fonts.display, fontSize: 19, lineHeight: 23, letterSpacing: -0.4 },
  where: { fontSize: 15, lineHeight: 20, color: "#DDD3CD", marginTop: 2 },
  pills: { flexDirection: "row", gap: 6, marginTop: 8 },
  pill: { height: 28, paddingHorizontal: 11, borderRadius: 99, backgroundColor: "rgba(255,255,255,0.12)", justifyContent: "center", flexShrink: 1 },
  pillText: { fontFamily: fonts.bodySemi, fontSize: 13, lineHeight: 17 },
});
