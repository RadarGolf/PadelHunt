import { LinearGradient } from "expo-linear-gradient";
import { router } from "expo-router";
import { useRef, useState, type ComponentRef } from "react";
import { FlatList, Image, Pressable, ScrollView, StyleSheet, View } from "react-native";
import Animated from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAuth } from "@/lib/auth";
import { setClubWant, type Photo, type Pin } from "@/lib/data";
import { kmToMiles, type Ranked } from "@/lib/places";
import { colors, fonts, TAB_SPACE } from "@/theme";
import { MetalCoin, initialsOf } from "./coin";
import { CARD_PHOTO, CARD_RADIUS, growOpen, growWarm, measureOnScreen, useGrows, useTaken } from "./grow";
import { ChevronLeft } from "./icons";
import { Chip, Empty, Kicker, Txt, tap } from "./kit";
import { Ember, Glass, Ribbed } from "./light";
import { fade } from "./motion";

export type Tier = "bronze" | "silver" | "gold";
export type ListFilter = "all" | "partner" | "todo" | "quest" | "crew";

const FILTERS: { key: ListFilter; label: string }[] = [
  { key: "all", label: "All clubs" },
  { key: "partner", label: "Partner clubs" },
  { key: "todo", label: "Not bagged yet" },
  { key: "crew", label: "Crew needs" },
  { key: "quest", label: "In a live Quest" },
];

export const mi = (k: number) => {
  const m = kmToMiles(k);
  return m < 0.2 ? "In the centre" : `${m < 10 ? m.toFixed(1) : Math.round(m)}\u00a0mi`;
};

/**
 * Town and city results as a scrolling list of club cards (Sam's Framed cards, 21 Dec).
 * Sits over the map; the Map button in the search bar goes back to the map at the same place.
 */
export function PlaceList({
  title,
  subtitle,
  from,
  results,
  tiers,
  boosted,
  friends,
  filter,
  onFilter,
  inCrew,
  onBack,
  onMap,
}: {
  title: string;
  subtitle: string;
  /** "York" for "2.1 mi from York", or null when results are a name search. */
  from: string | null;
  results: Ranked<Pin>[];
  tiers: Map<number, Tier>;
  /** Clubs with a Double XP week on now, by slug. */
  boosted: Set<string>;
  /** How many friends have bagged each club. */
  friends: Map<number, number>;
  filter: ListFilter;
  onFilter: (f: ListFilter) => void;
  /** The player has a crew, so clubs can be narrowed to the ones it still needs. */
  inCrew: boolean;
  onBack: () => void;
  onMap: () => void;
}) {
  const insets = useSafeAreaInsets();
  return (
    <Animated.View entering={fade(0, 280)} style={[StyleSheet.absoluteFill, { backgroundColor: colors.black }]}>
      <Ember shift={-120} />
      <View style={{ paddingTop: insets.top + 8 }}>
        <Glass radius={20} style={s.search}>
          <Pressable onPress={onBack} accessibilityRole="button" accessibilityLabel="Back to search" hitSlop={8} style={s.round}>
            <ChevronLeft color={colors.white} size={22} />
          </Pressable>
          <Pressable onPress={onBack} accessibilityRole="button" accessibilityLabel={`Change search. ${title}`} style={{ flex: 1 }}>
            <Txt style={{ fontFamily: fonts.bodySemi, fontSize: 16, lineHeight: 20 }} numberOfLines={1}>
              {title}
            </Txt>
            <Txt style={{ fontSize: 13, lineHeight: 17, color: SOFT }} numberOfLines={1}>
              {subtitle}
            </Txt>
          </Pressable>
          <Pressable
            onPress={() => {
              tap();
              onMap();
            }}
            accessibilityRole="button"
            accessibilityLabel="Show these clubs on the map"
            hitSlop={4}
            style={({ pressed }) => [s.mapBtn, { transform: [{ scale: pressed ? 0.96 : 1 }] }]}
          >
            <Txt style={{ fontFamily: fonts.bodySemi, fontSize: 15 }}>Map</Txt>
          </Pressable>
        </Glass>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingHorizontal: 16, paddingVertical: 12 }}>
          {FILTERS.filter((f) => f.key !== "crew" || inCrew).map((f) => (
            <Chip key={f.key} label={f.label} active={filter === f.key} onPress={() => onFilter(f.key)} />
          ))}
        </ScrollView>
      </View>

      <FlatList
        data={results}
        keyExtractor={(r) => String(r.club.id)}
        contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 4, paddingBottom: TAB_SPACE + insets.bottom + 24, gap: 16 }}
        keyboardShouldPersistTaps="handled"
        ListHeaderComponent={
          results.length ? (
            <Kicker style={{ color: SOFT }}>
              {`${results.length} ${results.length === 1 ? "club" : "clubs"}`}
            </Kicker>
          ) : undefined
        }
        ListEmptyComponent={
          <Empty
            title="No clubs here yet"
            body={filter === "all" ? "Try a bigger town nearby, or search a club by name." : "Nothing matches that filter. Try All clubs."}
          />
        }
        renderItem={({ item }) =>
            item.club.partner ? (
              <ClubCard r={item} tier={tiers.get(item.club.id) ?? null} from={from} boosted={boosted.has(item.club.slug)} friends={friends.get(item.club.id) ?? 0} />
            ) : (
              <WantedCard r={item} from={from} />
            )
        }
      />
    </Animated.View>
  );
}

const whereLine = (c: Pin, km: number, from: string | null) =>
  from ? (mi(km) === "In the centre" ? `In ${from} centre` : `${mi(km)} from ${from} centre`) : c.town;
const courtsLine = (c: Pin) =>
  c.courts ? `${c.courts} ${c.courts === 1 ? "court" : "courts"}${c.indoor ? (c.indoor === c.courts ? ", indoor" : `, ${c.indoor} indoor`) : ""}` : null;

const openClub = (slug: string) => router.push({ pathname: "/club/[slug]", params: { slug } });

/**
 * A partner club, framed: photo on top, name underneath, the facts in one quiet bar. Gold clubs get
 * a gold edge, the Featured label, their rating and up to 5 photos to swipe. Pressing it grows the
 * card into the club page.
 */
export function ClubCard({ r, tier, from, boosted, friends = 0 }: { r: Ranked<Pin>; tier: Tier | null; from: string | null; boosted?: boolean; friends?: number }) {
  const c = r.club;
  const gold = c.plan === "gold";
  const photos = c.plan ? (gold ? c.photos : c.photos.slice(0, 1)) : [];
  const where = whereLine(c, r.km, from);
  const courts = courtsLine(c);
  const crew = friends ? `${friends} ${friends === 1 ? "friend" : "friends"} bagged it` : null;
  const facts = [crew, courts, c.hasPerk ? "Club perk" : null, c.inQuest ? "Live Quest" : null, c.chappers ? "Chappers Tour" : null]
    .filter(Boolean)
    .slice(0, c.score ? 2 : 3) as string[];
  const box = useRef<ComponentRef<typeof View>>(null);
  const page = useRef(0);
  const grows = useGrows();
  const out = useTaken(c.slug);
  const label = [
    c.name,
    gold ? "Featured Gold club" : "Partner club",
    boosted ? "Double XP this week" : null,
    tier ? `Bagged, ${tier}` : "Not bagged yet",
    where,
    c.score ? `Rated ${c.score.toFixed(1)} from ${c.reviews} reviews` : null,
    ...facts,
    photos.length > 1 ? `${photos.length} photos` : null,
  ]
    .filter(Boolean)
    .join(". ");

  const open = () => {
    tap();
    const photo = photos[page.current]?.uri ?? photos[0]?.uri;
    if (!grows || !photo || !box.current) return openClub(c.slug);
    measureOnScreen(box, (at) => {
      if (!at) return openClub(c.slug);
      growOpen({ slug: c.slug, id: c.id, name: c.name, sub: where ?? null, photo, box: at, dress });
    });
  };

  // Shared by the card and by the copy that grows out of it, so the two match exactly.
  const onPhoto = (
    <>
      <LinearGradient
        colors={["rgba(0,0,0,0.3)", "rgba(0,0,0,0)", "rgba(0,0,0,0.4)"]}
        locations={[0, 0.35, 1]}
        style={StyleSheet.absoluteFill}
        pointerEvents="none"
      />
      <View style={s.coin} pointerEvents="none">
        <MetalCoin size={54} tier={tier} initials={initialsOf(c.name)} club={c.slug} />
      </View>
    </>
  );
  const labels = gold ? (
    <View style={s.pills} pointerEvents="none">
      {["Featured", boosted ? "Double XP" : null].filter(Boolean).map((t) => (
        <View key={t} style={s.pill}>
          <Txt style={[s.pillText, { color: "#FFE09A" }]}>{t}</Txt>
        </View>
      ))}
    </View>
  ) : null;
  const factRow =
    c.score || facts.length ? (
      <View style={s.facts}>
        {c.score ? <Txt style={s.fact}>★ {c.score.toFixed(1)}</Txt> : null}
        {facts.map((f) => (
          <Txt key={f} style={s.fact} numberOfLines={1}>
            {f}
          </Txt>
        ))}
      </View>
    ) : null;
  const dress = (
    <>
      <View style={[s.photo, { backgroundColor: "transparent" }]}>
        {onPhoto}
        {labels}
      </View>
      <View style={s.dressFacts}>{factRow}</View>
    </>
  );

  const face = (
    <View style={s.face}>
      <View style={s.photo}>
        {photos.length ? (
          <>
            <PhotoStrip photos={photos} onPage={(i) => (page.current = i)} />
            {onPhoto}
          </>
        ) : (
          <>
            <Ribbed />
            <MetalCoin size={138} tier={tier} initials={initialsOf(c.name)} club={c.slug} />
          </>
        )}
        {labels}
      </View>
      <View style={s.words}>
        <Txt style={s.name} numberOfLines={1}>
          {c.name}
        </Txt>
        {where ? (
          <Txt style={s.where} numberOfLines={1}>
            {where}
          </Txt>
        ) : null}
      </View>
      {factRow}
    </View>
  );

  return (
    <Pressable onPressIn={() => grows && growWarm(c.slug, c.id)} onPress={open} accessibilityRole="button" accessibilityLabel={label}>
      {({ pressed }) => (
        // Measured outside the pressed-in size, so the copy lands on the card at its full size.
        <View ref={box} collapsable={false} style={{ opacity: out ? 0 : 1 }}>
          <View style={{ transform: [{ scale: pressed ? 0.98 : 1 }] }}>
            {gold ? (
              <LinearGradient colors={EDGE} locations={[0, 0.26, 0.62, 1]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={s.edge}>
                {face}
              </LinearGradient>
            ) : (
              face
            )}
          </View>
        </View>
      )}
    </Pressable>
  );
}

/** Gold clubs: light catching two corners of the card, not a full gold border. */
const EDGE = ["#FFE9B0", "#4A3C1E", "#33291A", "#F2C14E"] as const;

/** A club that isn't a partner yet: one short row, with a button to ask for it. */
function WantedCard({ r, from }: { r: Ranked<Pin>; from: string | null }) {
  const c = r.club;
  const { session } = useAuth();
  const [asked, setAsked] = useState<"no" | "busy" | "yes" | "failed">("no");
  const where = from ? mi(r.km) : c.town;
  const want = async () => {
    tap();
    if (!session) return router.push("/sign-in");
    setAsked("busy");
    try {
      await setClubWant(c.slug, true);
      setAsked("yes");
    } catch {
      setAsked("failed");
    }
  };
  return (
    <View style={s.wanted}>
      <Pressable
        onPress={() => {
          tap();
          openClub(c.slug);
        }}
        accessibilityRole="button"
        accessibilityLabel={[c.name, "Not a partner yet", where].filter(Boolean).join(". ")}
        style={({ pressed }) => [s.wantedMain, { opacity: pressed ? 0.8 : 1 }]}
      >
        <View style={s.wantedCoin}>
          <Ribbed />
          <MetalCoin size={60} tier={null} initials={initialsOf(c.name)} club={c.slug} />
        </View>
        <View style={{ flex: 1, gap: 3 }}>
          <Txt style={{ fontFamily: fonts.display, fontSize: 18, lineHeight: 22, letterSpacing: -0.4 }} numberOfLines={2}>
            {c.name}
          </Txt>
          <Txt style={{ fontSize: 14, lineHeight: 18, color: SOFT }}>{["Not a partner yet", where].filter(Boolean).join(", ")}</Txt>
        </View>
      </Pressable>
      <Pressable
        onPress={want}
        disabled={asked === "busy" || asked === "yes"}
        accessibilityRole="button"
        accessibilityLabel={asked === "yes" ? `You asked for ${c.name}` : `I want to collect ${c.name}`}
        accessibilityState={{ disabled: asked === "busy" || asked === "yes", busy: asked === "busy" }}
        style={({ pressed }) => [s.want, { opacity: pressed || asked === "busy" ? 0.6 : 1 }]}
      >
        <Txt style={{ fontFamily: fonts.bodySemi, fontSize: 15 }}>{asked === "yes" ? "Asked" : asked === "failed" ? "Try again" : "I want it"}</Txt>
      </Pressable>
    </View>
  );
}

/** The club's photos filling the card top. Swipe sideways when there is more than one. */
function PhotoStrip({ photos, onPage }: { photos: Photo[]; onPage: (i: number) => void }) {
  const [width, setWidth] = useState(0);
  const [page, setPage] = useState(0);
  const turn = (x: number) => {
    const i = Math.max(0, Math.min(photos.length - 1, Math.round(x / width)));
    setPage(i);
    onPage(i);
  };
  return (
    <View style={StyleSheet.absoluteFill} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      {width ? (
        <ScrollView
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          scrollEnabled={photos.length > 1}
          onMomentumScrollEnd={(e) => turn(e.nativeEvent.contentOffset.x)}
          onScroll={(e) => turn(e.nativeEvent.contentOffset.x)}
          scrollEventThrottle={64}
        >
          {photos.map((p) => (
            <Image key={p.uri} source={{ uri: p.uri }} style={{ width, height: "100%", backgroundColor: colors.panel2 }} resizeMode="cover" alt="" />
          ))}
        </ScrollView>
      ) : null}
      {photos.length > 1 ? (
        <View style={s.dots} pointerEvents="none">
          {photos.map((p, i) => (
            <View key={p.uri} style={[s.dot, i === page && s.dotOn]} />
          ))}
        </View>
      ) : null}
    </View>
  );
}

const SOFT = "#CFC5BF";

const s = StyleSheet.create({
  search: { height: 58, marginHorizontal: 16, flexDirection: "row", alignItems: "center", gap: 8, paddingLeft: 8, paddingRight: 8 },
  round: { width: 40, height: 44, alignItems: "center", justifyContent: "center" },
  mapBtn: { height: 42, paddingHorizontal: 18, borderRadius: 14, backgroundColor: "rgba(255,255,255,0.14)", alignItems: "center", justifyContent: "center" },
  edge: { borderRadius: CARD_RADIUS + 1.5, padding: 1.5, margin: -1.5 },
  face: { backgroundColor: colors.card, borderRadius: CARD_RADIUS, overflow: "hidden", paddingBottom: 16 },
  photo: {
    height: CARD_PHOTO.height,
    margin: CARD_PHOTO.inset,
    marginBottom: 0,
    borderRadius: CARD_PHOTO.radius,
    overflow: "hidden",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.panel2,
  },
  coin: { position: "absolute", top: 12, right: 12 },
  pills: { position: "absolute", top: 12, left: 12, flexDirection: "row", gap: 6 },
  pill: { height: 34, paddingHorizontal: 14, borderRadius: 99, backgroundColor: "rgba(20,14,12,0.78)", justifyContent: "center" },
  pillText: { fontFamily: fonts.bodySemi, fontSize: 14, lineHeight: 18 },
  words: { alignItems: "center", paddingHorizontal: 20, paddingTop: 16, gap: 3 },
  name: { fontFamily: fonts.display, fontSize: 25, lineHeight: 29, letterSpacing: -0.8, textAlign: "center" },
  where: { fontSize: 16, lineHeight: 22, color: "#DCD4CF", textAlign: "center" },
  facts: {
    height: 46,
    marginHorizontal: 16,
    marginTop: 16,
    paddingHorizontal: 12,
    borderRadius: 99,
    backgroundColor: "rgba(255,255,255,0.07)",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-evenly",
    gap: 10,
  },
  dressFacts: { position: "absolute", left: 0, right: 0, bottom: 16 },
  fact: { fontFamily: fonts.bodyMedium, fontSize: 15, lineHeight: 20 },
  wanted: { flexDirection: "row", alignItems: "center", gap: 10, padding: 14, borderRadius: 32, backgroundColor: "#15100E" },
  wantedMain: { flex: 1, flexDirection: "row", alignItems: "center", gap: 14 },
  wantedCoin: { width: 78, height: 78, borderRadius: 22, overflow: "hidden", alignItems: "center", justifyContent: "center" },
  want: { height: 44, paddingHorizontal: 16, borderRadius: 99, backgroundColor: "rgba(255,255,255,0.12)", alignItems: "center", justifyContent: "center" },
  dots: { position: "absolute", bottom: 14, left: 0, right: 0, flexDirection: "row", justifyContent: "center", gap: 6 },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: "rgba(249,249,249,0.55)" },
  dotOn: { width: 16, backgroundColor: colors.white },
});
