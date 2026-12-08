import { LinearGradient } from "expo-linear-gradient";
import { useState } from "react";
import { FlatList, Image, Linking, Pressable, ScrollView, StyleSheet, View } from "react-native";
import Animated from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Line, Rect } from "react-native-svg";
import type { Photo, Pin } from "@/lib/data";
import { kmToMiles, type Ranked } from "@/lib/places";
import { colors, fonts, radius, TAB_SPACE, tierColor } from "@/theme";
import { MetalCoin, initialsOf } from "./coin";
import { Glow } from "./fx";
import { ChevronLeft, MapIcon } from "./icons";
import { Button, Chip, Empty, Kicker, Txt, tap } from "./kit";
import { cascade, fade, rise } from "./motion";

export type Tier = "bronze" | "silver" | "gold";
export type ListFilter = "all" | "partner" | "todo" | "quest";

const FILTERS: { key: ListFilter; label: string }[] = [
  { key: "all", label: "All clubs" },
  { key: "partner", label: "Partner clubs" },
  { key: "todo", label: "Not bagged yet" },
  { key: "quest", label: "In a live quest" },
];

const mi = (k: number) => {
  const m = kmToMiles(k);
  return m < 0.2 ? "In the centre" : `${m < 10 ? m.toFixed(1) : Math.round(m)} mi`;
};

/**
 * Town and city results as a scrolling list of club cards (Airbnb's "Homes in York" was the model,
 * Sam 7 Dec). Sits over the map; the floating Map pill goes back to the map at the same place.
 */
export function PlaceList({
  title,
  subtitle,
  from,
  results,
  tiers,
  filter,
  onFilter,
  onBack,
  onMap,
  onOpen,
}: {
  title: string;
  subtitle: string;
  /** "York" for "2.1 mi from York", or null when results are a name search. */
  from: string | null;
  results: Ranked<Pin>[];
  tiers: Map<number, Tier>;
  filter: ListFilter;
  onFilter: (f: ListFilter) => void;
  onBack: () => void;
  onMap: () => void;
  onOpen: (p: Pin) => void;
}) {
  const insets = useSafeAreaInsets();
  return (
    <Animated.View entering={fade(0, 280)} style={[StyleSheet.absoluteFill, { backgroundColor: colors.black }]}>
      <View style={[s.head, { paddingTop: insets.top + 8 }]}>
        <View style={s.headRow}>
          <Pressable onPress={onBack} accessibilityRole="button" accessibilityLabel="Back to search" hitSlop={8} style={s.round}>
            <ChevronLeft color={colors.white} size={24} />
          </Pressable>
          <Pressable onPress={onBack} accessibilityRole="button" accessibilityLabel={`Change search. ${title}`} style={s.pill}>
            <Txt v="h2" style={{ fontSize: 16, textAlign: "center" }} numberOfLines={1}>
              {title}
            </Txt>
            <Txt v="small" style={{ textAlign: "center", fontSize: 12 }} numberOfLines={1}>
              {subtitle}
            </Txt>
          </Pressable>
          <View style={{ width: 44 }} />
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingHorizontal: 16, paddingTop: 12 }}>
          {FILTERS.map((f) => (
            <Chip key={f.key} label={f.label} active={filter === f.key} onPress={() => onFilter(f.key)} />
          ))}
        </ScrollView>
      </View>

      <FlatList
        data={results}
        keyExtractor={(r) => String(r.club.id)}
        contentContainerStyle={{ padding: 16, paddingBottom: TAB_SPACE + insets.bottom + 90, gap: 18 }}
        keyboardShouldPersistTaps="handled"
        ListHeaderComponent={
          results.length ? (
            <Kicker style={{ color: colors.grey, textAlign: "center", paddingBottom: 2 }}>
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
        renderItem={({ item, index }) => (
          <Animated.View entering={rise(cascade(index, 60, 6))}>
            <ClubCard r={item} tier={tiers.get(item.club.id) ?? null} from={from} onPress={() => onOpen(item.club)} />
          </Animated.View>
        )}
      />

      <View pointerEvents="box-none" style={[s.mapWrap, { bottom: TAB_SPACE + insets.bottom + 14 }]}>
        <Pressable
          onPress={() => {
            tap();
            onMap();
          }}
          accessibilityRole="button"
          accessibilityLabel="Show these clubs on the map"
          style={({ pressed }) => [s.mapPill, { transform: [{ scale: pressed ? 0.97 : 1 }] }]}
        >
          <Txt style={{ fontFamily: fonts.bodyBold, color: colors.black, fontSize: 16 }}>Map</Txt>
          <MapIcon size={20} color={colors.black} />
        </Pressable>
      </View>
    </Animated.View>
  );
}

/** Gold frame colours (the club's Gold plan, not a player's gold bag). */
const GOLD = ["#FBE29A", "#E0A93A", "#B9812A", "#F2C14E"] as const;

/**
 * One club. Clubs on a plan show their own photos (Gold: swipe through up to 5) with the coin in the
 * corner; free clubs show the coin on a court. Gold clubs get a gold frame, Featured badge, rating
 * and a Book a court button, and sit at the top of the list.
 */
export function ClubCard({ r, tier, from, onPress }: { r: Ranked<Pin>; tier: Tier | null; from: string | null; onPress: () => void }) {
  const c = r.club;
  const gold = c.plan === "gold";
  const photos = c.plan ? (gold ? c.photos : c.photos.slice(0, 1)) : [];
  const courts = c.courts ? `${c.courts} ${c.courts === 1 ? "court" : "courts"}${c.indoor ? ` · ${c.indoor === c.courts ? "all" : c.indoor} indoor` : ""}` : null;
  const where = from ? (mi(r.km) === "In the centre" ? `In ${from} centre` : `${mi(r.km)} from ${from} centre`) : c.town;
  const tags = [c.hasPerk ? "Club perk" : null, c.inQuest ? "Live quest" : null, c.chappers ? "Chappers Tour" : null].filter(Boolean) as string[];
  const label = [
    c.name,
    gold ? "Featured Gold club" : c.partner ? "Partner club" : "Not a partner yet",
    tier ? `Bagged, ${tier}` : null,
    where,
    courts,
    c.score ? `Rated ${c.score.toFixed(1)} from ${c.reviews} reviews` : null,
    r.scans ? `${r.scans} scans in the last 90 days` : null,
    photos.length > 1 ? `${photos.length} photos` : null,
    ...tags,
  ]
    .filter(Boolean)
    .join(". ");

  const body = (
    <Pressable
      onPress={() => {
        tap();
        onPress();
      }}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [gold ? s.goldInner : s.card, { transform: [{ scale: pressed ? 0.985 : 1 }] }]}
    >
      <View style={[s.hero, gold && { height: 214 }]}>
        {photos.length ? (
          <>
            <PhotoStrip photos={photos} />
            <LinearGradient
              colors={["rgba(0,0,0,0.45)", "rgba(0,0,0,0)", "rgba(0,0,0,0.55)"]}
              locations={[0, 0.4, 1]}
              style={StyleSheet.absoluteFill}
              pointerEvents="none"
            />
            <View style={s.coinCorner} pointerEvents="none">
              <MetalCoin size={50} tier={tier} initials={initialsOf(c.name)} />
            </View>
          </>
        ) : (
          <>
            <LinearGradient
              colors={c.partner ? ["#1A0701", "#070302", colors.black] : [colors.panel2, colors.panel, colors.black]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={StyleSheet.absoluteFill}
            />
            <Court partner={c.partner} />
            {c.partner ? <Glow size={240} opacity={tier ? 0.55 : 0.35} style={{ left: "50%", top: "50%", marginLeft: -120, marginTop: -120 }} /> : null}
            <MetalCoin size={104} tier={tier} initials={initialsOf(c.name)} />
          </>
        )}

        {gold ? (
          <LinearGradient colors={GOLD} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[s.badge, { borderWidth: 0 }]} pointerEvents="none">
            <Txt style={[s.badgeText, { color: colors.black, fontFamily: fonts.bodyBold }]}>★ Featured</Txt>
          </LinearGradient>
        ) : (
          <View style={[s.badge, c.partner ? s.badgeOn : null]} pointerEvents="none">
            <Txt style={[s.badgeText, c.partner ? { color: colors.black } : null]}>{c.partner ? "Partner club" : "Not a partner yet"}</Txt>
          </View>
        )}
        {tier ? (
          <View style={[s.badge, s.badgeRight, { borderColor: tierColor(tier) }]} pointerEvents="none">
            <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: tierColor(tier) }} />
            <Txt style={[s.badgeText, { color: colors.white }]}>Bagged</Txt>
          </View>
        ) : null}
      </View>

      <View style={{ padding: 16, paddingTop: 14, gap: 3 }}>
        {gold ? <Kicker style={{ color: GOLD[3] }}>Gold club</Kicker> : null}
        <View style={{ flexDirection: "row", gap: 10, alignItems: "center" }}>
          {c.logo ? <Image source={{ uri: c.logo }} style={s.logo} resizeMode="contain" accessibilityIgnoresInvertColors alt="" /> : null}
          <Txt v="h2" style={{ flex: 1, fontSize: gold ? 20 : 18 }} numberOfLines={2}>
            {c.name}
          </Txt>
          {c.score ? (
            <Txt style={{ fontFamily: fonts.bodySemi, fontSize: 15, color: colors.white }}>
              ★ {c.score.toFixed(1)} <Txt style={{ fontSize: 14, color: colors.grey }}>({c.reviews})</Txt>
            </Txt>
          ) : null}
        </View>
        {where ? <Txt style={s.line}>{where}</Txt> : null}
        {courts ? <Txt style={s.line}>{courts}</Txt> : null}
        {r.scans ? (
          <Txt style={[s.line, { color: colors.orange, fontFamily: fonts.bodySemi }]}>
            {`${r.scans} ${r.scans === 1 ? "scan" : "scans"} in the last 90 days`}
          </Txt>
        ) : null}
        {tags.length ? (
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 8 }}>
            {tags.map((t) => (
              <View key={t} style={s.tag}>
                <Txt style={s.tagText}>{t}</Txt>
              </View>
            ))}
          </View>
        ) : null}
        {gold && c.bookingUrl ? (
          <Button label="Book a court" style={{ marginTop: 12 }} onPress={() => Linking.openURL(c.bookingUrl!).catch(() => {})} />
        ) : null}
      </View>
    </Pressable>
  );

  if (!gold) return body;
  return (
    <View style={s.goldGlow}>
      <LinearGradient colors={GOLD} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={s.goldFrame}>
        {body}
      </LinearGradient>
    </View>
  );
}

/** The club's photos filling the card top. Swipe sideways when there is more than one. */
function PhotoStrip({ photos }: { photos: Photo[] }) {
  const [width, setWidth] = useState(0);
  const [page, setPage] = useState(0);
  return (
    <View style={StyleSheet.absoluteFill} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      {width ? (
        <ScrollView
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          scrollEnabled={photos.length > 1}
          onMomentumScrollEnd={(e) => setPage(Math.round(e.nativeEvent.contentOffset.x / width))}
          onScroll={(e) => setPage(Math.round(e.nativeEvent.contentOffset.x / width))}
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

/** Faint padel court lines behind the coin. */
function Court({ partner }: { partner: boolean }) {
  const stroke = partner ? "rgba(232,80,2,0.22)" : "rgba(249,249,249,0.07)";
  return (
    <Svg style={StyleSheet.absoluteFill} viewBox="0 0 340 170" preserveAspectRatio="xMidYMid slice" pointerEvents="none">
      <Rect x="40" y="22" width="260" height="126" rx="4" stroke={stroke} strokeWidth="1.5" fill="none" />
      <Line x1="170" y1="16" x2="170" y2="154" stroke={stroke} strokeWidth="2.5" />
      <Line x1="96" y1="22" x2="96" y2="148" stroke={stroke} strokeWidth="1.5" />
      <Line x1="244" y1="22" x2="244" y2="148" stroke={stroke} strokeWidth="1.5" />
      <Line x1="96" y1="85" x2="244" y2="85" stroke={stroke} strokeWidth="1.5" />
    </Svg>
  );
}

const s = StyleSheet.create({
  head: { backgroundColor: colors.black, paddingBottom: 10, borderBottomWidth: 1, borderBottomColor: colors.line },
  headRow: { flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 12 },
  round: { width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center" },
  pill: {
    flex: 1,
    minHeight: 58,
    borderRadius: radius.pill,
    backgroundColor: colors.panel2,
    borderWidth: 1,
    borderColor: "rgba(249,249,249,0.14)",
    justifyContent: "center",
    paddingHorizontal: 18,
    shadowColor: "#000",
    shadowOpacity: 0.6,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 6 },
  },
  card: { backgroundColor: colors.panel, borderRadius: radius.xl, borderWidth: 1, borderColor: colors.line, overflow: "hidden" },
  hero: { height: 176, margin: 8, marginBottom: 0, borderRadius: radius.lg, overflow: "hidden", alignItems: "center", justifyContent: "center" },
  badge: {
    position: "absolute",
    top: 12,
    left: 12,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 12,
    height: 30,
    borderRadius: radius.pill,
    backgroundColor: "rgba(14,14,14,0.85)",
    borderWidth: 1,
    borderColor: "rgba(249,249,249,0.16)",
  },
  badgeOn: { backgroundColor: colors.orange, borderColor: colors.orange },
  badgeRight: { left: undefined, right: 12 },
  badgeText: { fontFamily: fonts.bodySemi, fontSize: 13, color: colors.grey },
  line: { fontFamily: fonts.body, fontSize: 15, lineHeight: 21, color: colors.grey },
  tag: { paddingHorizontal: 10, height: 26, borderRadius: radius.pill, backgroundColor: colors.panel2, justifyContent: "center", borderWidth: 1, borderColor: colors.line },
  tagText: { fontFamily: fonts.bodyMedium, fontSize: 12, color: colors.white },
  logo: { width: 30, height: 30, borderRadius: 8, backgroundColor: colors.black, borderWidth: 1, borderColor: colors.line },
  coinCorner: { position: "absolute", left: 12, bottom: 12 },
  dots: { position: "absolute", bottom: 14, left: 0, right: 0, flexDirection: "row", justifyContent: "center", gap: 6 },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: "rgba(249,249,249,0.55)" },
  dotOn: { width: 16, backgroundColor: colors.white },
  goldGlow: { borderRadius: radius.xl + 2, shadowColor: GOLD[3], shadowOpacity: 0.35, shadowRadius: 22, shadowOffset: { width: 0, height: 0 }, elevation: 10 },
  goldFrame: { borderRadius: radius.xl + 2, padding: 2 },
  goldInner: { backgroundColor: colors.panel, borderRadius: radius.xl, overflow: "hidden" },
  mapWrap: { position: "absolute", left: 0, right: 0, alignItems: "center" },
  mapPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    height: 48,
    paddingHorizontal: 22,
    borderRadius: radius.pill,
    backgroundColor: colors.white,
    shadowColor: "#000",
    shadowOpacity: 0.5,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 8 },
    elevation: 8,
  },
});
