import { LinearGradient } from "expo-linear-gradient";
import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { useVideoPlayer, VideoView } from "expo-video";
import { useCallback, useEffect, useRef, useState } from "react";
import { BackHandler, Image, Linking, Pressable, ScrollView, Share, StyleSheet, View, useWindowDimensions, type ScrollViewInstance } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, { interpolate, runOnJS, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAuth } from "@/lib/auth";
import { env } from "@/lib/env";
import {
  boostNow,
  getBoosts,
  getClubReviews,
  getClubWants,
  getCollection,
  getCrownBoard,
  getFigures,
  getReviewSummary,
  useLoad,
  type Club,
  type ClubWants,
} from "@/lib/data";
import { hoursRows, ordinal, pounds, todayStatus } from "@/lib/hours";
import { WantClub } from "@/ui/WantClub";
import { MetalCoin, initialsOf } from "@/ui/coin";
import { ChevronLeft } from "@/ui/icons";
import { Button, ErrorNote, Kicker, Loading, Txt, tap } from "@/ui/kit";
import { HERO, HeroShade, PAGE_NAME, cameFromCard, cardPhoto, growClose, growForget, growReady, loadGrownClub, useOpening } from "@/ui/grow";
import { Ribbed } from "@/ui/light";
import { EASE, fade, rise } from "@/ui/motion";
import {
  ClubLogo,
  CrownPill,
  GOLD,
  HunterPill,
  InfoChip,
  InfoRow,
  LinkCard,
  PinnedBar,
  RoundButton,
  Section,
  Stars,
  crownNudge,
  openDirections,
} from "@/ui/club";
import { ArrowUpRight, ChatIcon, ClockIcon, CupIcon, FlagIcon, GiftIcon, GlobeIcon, InstaIcon, NavIcon, PhoneIcon, PinIcon, PlayIcon, ScanFrameIcon, ShareIcon } from "@/ui/club-icons";
import { Podium } from "@/ui/podium";
import { colors, fonts, radius, tierColor } from "@/theme";

/** Club coin tiers (Sam, 3 Dec): Bronze on the 1st visit, Silver on the 3rd, Gold on the 5th. */
const TIERS = [
  { tier: "bronze", at: 1 },
  { tier: "silver", at: 3 },
  { tier: "gold", at: 5 },
] as const;

export default function ClubScreen() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const insets = useSafeAreaInsets();
  const { session } = useAuth();
  const club = useLoad(() => loadGrownClub(slug), [slug]);
  const mine = useLoad(async () => (session ? (await getCollection()).find((c) => c.slug === slug) ?? null : null), [slug, session?.user.id]);
  const gold = club.data?.plan === "gold";
  const crown = useLoad(async () => (gold ? getCrownBoard(slug, 3) : null), [slug, gold, session?.user.id]);
  const figures = useLoad(async () => (session && crown.data ? getFigures(crown.data.rows.map((r) => r.handle).concat(crown.data.near.map((r) => r.handle))) : new Map()), [crown.data?.rows.map((r) => r.handle).join(","), session?.user.id]);
  const wantsLoad = useLoad(() => getClubWants(slug), [slug, session?.user.id]);
  const boosts = useLoad(getBoosts, []);
  const summary = useLoad(async () => (gold && club.data ? getReviewSummary(club.data.id) : null), [club.data?.id, gold]);
  const reviews = useLoad(async () => (gold && club.data ? getClubReviews(club.data.id, "recent", 2) : []), [club.data?.id, gold]);
  const [wantsTap, setWantsTap] = useState<{ key: string; value: ClubWants } | null>(null);
  const wantsKey = `${slug}:${session?.user.id ?? ""}`;
  const wants = wantsTap?.key === wantsKey ? wantsTap.value : wantsLoad.data;
  const [reviewsY, setReviewsY] = useState(0);
  const scroller = useRef<ScrollViewInstance>(null);

  // The card that grew into this page fades away once there is a page to show.
  const settled = !club.loading;
  const opening = useOpening(slug);
  useEffect(() => {
    if (!settled) return;
    const id = requestAnimationFrame(() => growReady(slug));
    return () => cancelAnimationFrame(id);
  }, [settled, slug]);
  useEffect(() => () => growForget(slug), [slug]);
  // Android back goes the same way as the back button: into the card.
  useFocusEffect(
    useCallback(() => {
      const sub = BackHandler.addEventListener("hardwareBackPress", () => {
        if (!cameFromCard(slug)) return false;
        growClose(slug);
        return true;
      });
      return () => sub.remove();
    }, [slug]),
  );
  // Dragging the photo down pulls the whole page away.
  const [atTop, setAtTop] = useState(true);
  const dx = useSharedValue(0);
  const dy = useSharedValue(0);
  const letGo = useCallback((x: number, y: number) => growClose(slug, { x, y }), [slug]);
  const drag = Gesture.Pan()
    .enabled(atTop && !!club.data)
    .activeOffsetY([-10000, 10])
    .failOffsetX([-14, 14])
    .onUpdate((e) => {
      dx.set(e.translationX * 0.4);
      dy.set(Math.max(0, e.translationY) * 0.55);
    })
    .onEnd((e) => {
      if (e.translationY > 110 || e.velocityY > 900) runOnJS(letGo)(dx.get(), dy.get());
      else {
        dx.set(withTiming(0, { duration: 260, easing: EASE }));
        dy.set(withTiming(0, { duration: 260, easing: EASE }));
      }
    });
  const dragged = useAnimatedStyle(() => ({
    transform: [{ translateX: dx.value }, { translateY: dy.value }],
    borderRadius: interpolate(dy.value, [0, 60], [0, 40], "clamp"),
  }));

  const c = club.data;
  if (!c)
    return (
      <View style={{ flex: 1, backgroundColor: colors.black, paddingTop: insets.top + 60, padding: 16 }}>
        <BackFloat />
        {club.error ? <ErrorNote message={club.error} onRetry={club.reload} /> : club.loading ? <Loading /> : <Txt style={{ padding: 20 }}>We couldn&apos;t find that club.</Txt>}
      </View>
    );

  const accent = gold ? GOLD : colors.orange;
  const visit = mine.data;
  const partner = c.partner_status === "active" && !!c.plan;
  const courts = (c.indoor_courts ?? 0) + (c.outdoor_courts ?? 0);
  const facilities = (c.club_facilities ?? [])
    .map((f) => (f as unknown as { facilities: { label: string } | null }).facilities?.label)
    .filter(Boolean) as string[];
  const status = todayStatus(c.hours);
  const boost = gold ? boostNow(boosts.data, slug) : null;
  const go = (page: string) => router.push(`/club/${c.slug}/${page}` as never);
  const myRank = crown.data?.me?.rank ?? null;
  const share = () => Share.share({ message: `${c.name} on PadelHunt: ${env.siteUrl}/clubs/${c.slug}` }).catch(() => {});

  return (
    <Animated.View style={[{ flex: 1, backgroundColor: colors.black, overflow: "hidden" }, dragged]}>
      <ScrollView
        ref={scroller}
        contentContainerStyle={{ paddingBottom: insets.bottom + 120 }}
        scrollEventThrottle={32}
        onScroll={(e) => {
          const top = e.nativeEvent.contentOffset.y < 4;
          if (top !== atTop) setAtTop(top);
        }}
      >
        <GestureDetector gesture={drag}>
          <View collapsable={false}>
            <Hero c={c} gold={gold} onShare={share} onVideo={() => go("video")} />
          </View>
        </GestureDetector>

        {/* Header */}
        <View style={{ paddingHorizontal: 20, marginTop: -104, gap: 12 }}>
          <View style={{ flexDirection: "row", alignItems: "flex-end", gap: 12 }}>
            <View style={gold ? s.goldLogoGlow : undefined}>
              <ClubLogo name={c.name} uri={c.logoUri} size={76} ring={gold ? GOLD : colors.white} />
            </View>
            <View style={{ flex: 1, gap: 2, paddingBottom: 4 }}>
              <Kicker style={{ color: gold ? GOLD : partner ? colors.orange : colors.grey }}>
                {gold ? "★ Gold club" : partner ? "✓ Partner club" : "Not a partner yet"}
              </Kicker>
              {c.town ? <Txt v="small">{c.town}</Txt> : null}
            </View>
          </View>
          <Txt accessibilityRole="header" style={PAGE_NAME}>{c.name}</Txt>

          {gold && summary.data && summary.data.count > 0 ? (
            <Pressable accessibilityRole="button" accessibilityLabel={`${summary.data.average} stars from ${summary.data.count} reviews. Go to reviews`}
              onPress={() => scroller.current?.scrollTo({ y: reviewsY - 80, animated: true })} style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
              <Stars n={summary.data.average ?? 0} size={15} />
              <Txt style={{ fontFamily: fonts.bodyBold }}>{Number(summary.data.average).toFixed(1)}</Txt>
              <Txt v="small" style={{ fontSize: 15, color: colors.white }}>{summary.data.count} hunter {summary.data.count === 1 ? "review" : "reviews"}</Txt>
            </Pressable>
          ) : null}

          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            {gold && crown.data ? (
              <CrownPill label={myRank ? `Club Crown · you're ${ordinal(myRank)}` : "Club Crown"} onPress={() => go("crown")} />
            ) : null}
            {status.chip ? <InfoChip label={status.chip} dot={status.open ? colors.success : colors.greyDim} /> : null}
            {courts ? <InfoChip label={`${courts} courts`} /> : null}
            {c.indoor_courts || c.outdoor_courts ? (
              <InfoChip label={c.indoor_courts && c.outdoor_courts ? "Indoor and outdoor" : c.indoor_courts ? "Indoor" : "Outdoor"} />
            ) : null}
            {c.price_from_pence != null && c.plan ? <InfoChip label={`From ${pounds(c.price_from_pence)} / hour`} /> : null}
          </View>
        </View>

        {/* Everything below waits until the card has finished growing, so the movement stays smooth. */}
        {opening ? null : <Animated.View entering={fade(0, 240)} style={{ paddingHorizontal: 20, gap: 14, marginTop: 18 }}>
          {boost ? (
            <Animated.View entering={rise(40)}>
              <Pressable accessibilityRole="button" accessibilityLabel={`Double XP week, every scan here pays double. Ends ${new Date(boost.endsAt).toLocaleDateString("en-GB")}`} onPress={() => go("double-xp")}>
                <LinearGradient colors={[colors.red, colors.orangeHot]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={s.boost}>
                  <Txt style={{ fontFamily: fonts.display, fontSize: 34, color: GOLD, textShadowColor: "rgba(0,0,0,0.55)", textShadowOffset: { width: 0, height: 2 }, textShadowRadius: 0 }}>
                    {boost.multiplier}×
                  </Txt>
                  <View style={{ flex: 1 }}>
                    <Txt style={{ fontFamily: fonts.bodyBold, fontSize: 16, color: colors.black }}>Double XP week</Txt>
                    <Txt style={{ fontSize: 13, color: colors.black }}>Every scan here pays double</Txt>
                  </View>
                  <View style={s.boostTime}>
                    <Txt style={{ fontFamily: fonts.bodyMedium, fontSize: 14 }}>{leftShort(boost.endsAt)}</Txt>
                  </View>
                </LinearGradient>
              </Pressable>
            </Animated.View>
          ) : null}

          {/* Your coin here */}
          {partner ? (
            <Animated.View entering={rise(60)}>
              <CoinCard name={c.name} tier={visit?.tier ?? null} visits={visit?.visits ?? 0} onPress={visit ? () => go("coin") : undefined} />
            </Animated.View>
          ) : !visit && wants?.open ? (
            <WantClub slug={c.slug} wants={wants} signedIn={!!session} onChange={(value) => setWantsTap({ key: wantsKey, value })} />
          ) : !visit && !wantsLoad.loading ? (
            <View style={s.card}>
              <Txt v="small">This club isn&apos;t collectable yet. Ask them to join PadelHunt and put up a QR stand.</Txt>
            </View>
          ) : null}

          {c.description ? (
            <View style={{ gap: 8 }}>
              <Section>About the club</Section>
              <Txt style={{ lineHeight: 24 }}>{c.description}</Txt>
            </View>
          ) : null}

          {/* Club info: each row is a dropdown that still shows its key line when closed. */}
          <View style={[s.card, { padding: 0, overflow: "hidden" }]}>
            <InfoRow
              first
              accent={accent}
              icon={<ClockIcon color={accent} />}
              title="Opening hours"
              summary={
                status.open == null ? "Ask the club" : (
                  <Txt v="small">
                    <Txt v="small" style={{ color: status.open ? colors.success : colors.grey }}>{status.open ? "Open now" : "Closed now"}</Txt>
                    {status.today ? ` · today ${status.today}` : ""}
                  </Txt>
                )
              }
            >
              {c.hours.length
                ? hoursRows(c.hours).map((r) => (
                    <View key={r.days} style={{ flexDirection: "row", justifyContent: "space-between" }}>
                      <Txt style={{ fontSize: 14, fontFamily: r.today ? fonts.bodyBold : fonts.body, color: r.today ? colors.white : colors.grey }}>
                        {r.days}{r.today ? " · today" : ""}
                      </Txt>
                      <Txt style={{ fontSize: 14, fontFamily: r.today ? fonts.bodyBold : fonts.body }}>{r.time}</Txt>
                    </View>
                  ))
                : undefined}
            </InfoRow>
            {facilities.length ? (
              <InfoRow accent={accent} icon={<CupIcon color={accent} />} title="Facilities"
                summary={facilities.length > 3 ? `${facilities.slice(0, 3).join(", ")} +${facilities.length - 3}` : facilities.join(", ")}>
                <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
                  {facilities.map((f) => (
                    <View key={f} style={s.tag}><Txt style={{ fontSize: 13 }}>{f}</Txt></View>
                  ))}
                </View>
              </InfoRow>
            ) : null}
            <InfoRow accent={accent} icon={<PinIcon color={accent} />} title="Getting there"
              summary={[c.address_line, c.town, c.postcode].filter(Boolean).join(", ") || c.town || "Open in maps"}
              right={<Pressable accessibilityRole="button" accessibilityLabel="Directions" onPress={() => { tap(); openDirections(c); }} style={s.goBtn}><Txt style={{ fontFamily: fonts.bodyBold, fontSize: 14 }}>Go</Txt></Pressable>} />
            {c.website_url || c.instagram_handle || c.public_phone ? (
              <InfoRow accent={accent} icon={<ChatIcon color={accent} />} title="Contact"
                right={
                  <View style={{ flexDirection: "row", gap: 8 }}>
                    {c.website_url ? <RoundButton label="Club website" onPress={() => Linking.openURL(c.website_url!).catch(() => {})}><GlobeIcon color={colors.white} /></RoundButton> : null}
                    {c.instagram_handle ? <RoundButton label="Instagram" onPress={() => Linking.openURL(`https://instagram.com/${c.instagram_handle!.replace(/^@/, "")}`).catch(() => {})}><InstaIcon color={colors.white} /></RoundButton> : null}
                    {c.public_phone ? <RoundButton label={`Call ${c.public_phone}`} onPress={() => Linking.openURL(`tel:${c.public_phone!.replace(/[^0-9+]/g, "")}`).catch(() => {})}><PhoneIcon color={colors.white} /></RoundButton> : null}
                  </View>
                } />
            ) : null}
          </View>

          {c.perk && partner ? (
            <LinkCard dashed label={`Club perk: ${c.perk.title}`} onPress={() => go("perk")}>
              <View style={[s.iconTile, { backgroundColor: gold ? "rgba(242,193,78,0.14)" : "rgba(232,80,2,0.14)" }]}><GiftIcon color={accent} /></View>
              <View style={{ flex: 1, gap: 2 }}>
                <Txt style={{ fontFamily: fonts.bodyBold, fontSize: 16 }}>Club perk: {c.perk.title}</Txt>
                <Txt v="small">{visit ? "Tap to show your pass at the desk" : "Unlocks when you bag this club"}</Txt>
              </View>
            </LinkCard>
          ) : null}

          {c.photos.length || c.video ? (
            <LinkCard label={c.video ? `Video and ${c.photos.length} photos` : `See all ${c.photos.length} photos`} onPress={() => go("gallery")}>
              <View style={{ flexDirection: "row" }}>
                {c.photos.slice(0, 3).map((p, i) => (
                  <Image key={p.uri} source={{ uri: p.uri }} style={[s.thumb, { marginLeft: i ? -14 : 0, zIndex: 3 - i }]} accessibilityIgnoresInvertColors />
                ))}
              </View>
              <Txt style={{ flex: 1, fontFamily: fonts.bodyBold, fontSize: 16 }}>{c.video ? `Video and ${c.photos.length} photos` : `See all ${c.photos.length} photos`}</Txt>
            </LinkCard>
          ) : null}

          {/* Club Crown preview (Gold) */}
          {gold && crown.data ? (
            <View style={{ gap: 10 }}>
              <Section color={GOLD} right={<Txt v="mono">{daysLeft(crown.data.ends_at)}</Txt>}>{`Club Crown · ${monthLong(crown.data.month)}`}</Section>
              <Pressable accessibilityRole="button" accessibilityLabel="Open the Club Crown leaderboard" onPress={() => go("crown")} style={s.crownCard}>
                <LinearGradient colors={["#2A1F05", "#0B0B0B"]} style={StyleSheet.absoluteFill} />
                {crown.data.rows.length ? (
                  <View style={{ paddingTop: 34 }}>
                    <Podium rows={crown.data.rows} figures={figures.data ?? new Map()} size={0.62} min={crown.data.min_visits} />
                  </View>
                ) : (
                  <Txt style={{ padding: 18 }}>Nobody has scanned here this month. The first hunter in takes the lead.</Txt>
                )}
                <View style={{ padding: 14, gap: 10, borderTopWidth: 1, borderTopColor: colors.line }}>
                  <Txt style={{ fontSize: 14 }}>
                    <Txt style={{ fontFamily: fonts.bodyBold, fontSize: 14 }}>Prize: </Txt>
                    {crown.data.prize ? `${crown.data.prize.title} and the Crown coin` : "The Crown coin"}
                  </Txt>
                  {crown.data.me ? (
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
                      <HunterPill handle={myRank ? `${ordinal(myRank)}` : "not on it yet"} head={figures.data?.get(crown.data.rows.find((r) => r.me)?.handle ?? "")?.head} me />
                      <Txt v="small" style={{ flex: 1 }}>{crownNudge(crown.data.me)}</Txt>
                    </View>
                  ) : null}
                </View>
              </Pressable>
            </View>
          ) : null}

          {/* Reviews (Gold) */}
          {gold ? (
            <View onLayout={(e) => setReviewsY(e.nativeEvent.layout.y + HERO)} style={{ gap: 12 }}>
              <Section color={GOLD}>Hunter reviews</Section>
              {summary.data && summary.data.count ? (
                <View style={{ flexDirection: "row", gap: 18, alignItems: "center" }}>
                  <View style={{ alignItems: "center" }}>
                    <Txt style={{ fontFamily: fonts.display, fontSize: 46, lineHeight: 50 }}>{Number(summary.data.average).toFixed(1)}</Txt>
                    <Stars n={summary.data.average ?? 0} />
                    <Txt v="small">{summary.data.count} reviews</Txt>
                  </View>
                  <View style={{ flex: 1, gap: 6 }}>
                    {summary.data.stars.map((n, i) => (
                      <View key={i} style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                        <Txt v="small" style={{ width: 10 }}>{5 - i}</Txt>
                        <View style={{ flex: 1, height: 6, borderRadius: 3, backgroundColor: colors.greyDark }}>
                          <View style={{ width: `${summary.data!.count ? (n / summary.data!.count) * 100 : 0}%`, height: 6, borderRadius: 3, backgroundColor: GOLD }} />
                        </View>
                      </View>
                    ))}
                  </View>
                </View>
              ) : (
                <Txt v="small">No reviews yet. Bag this club with a scan, then be the first to rate it.</Txt>
              )}
              {(reviews.data ?? []).map((rv) => (
                <View key={rv.id} style={s.card}>
                  <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
                    <Txt style={{ fontFamily: fonts.bodyBold, fontSize: 14 }}>{rv.handle ?? rv.author ?? "A hunter"}</Txt>
                    <Stars n={rv.overall} />
                  </View>
                  {rv.body ? <Txt style={{ fontSize: 15, lineHeight: 22, marginTop: 8 }}>{rv.body}</Txt> : null}
                  {rv.reply ? (
                    <View style={s.reply}>
                      <Txt style={{ fontSize: 13 }} numberOfLines={2}><Txt style={{ fontFamily: fonts.bodyBold, fontSize: 13 }}>{c.name} replied: </Txt>{rv.reply}</Txt>
                    </View>
                  ) : null}
                </View>
              ))}
              <View style={{ flexDirection: "row", gap: 10 }}>
                {summary.data && summary.data.count > 2 ? <Button kind="secondary" style={{ flex: 1 }} label={`Read all ${summary.data.count}`} onPress={() => go("reviews")} /> : null}
                {visit ? (
                  <Button kind="secondary" style={{ flex: 1, borderColor: GOLD }} label="Rate this club" onPress={() => router.push({ pathname: "/review/[slug]", params: { slug: c.slug } })} />
                ) : null}
              </View>
            </View>
          ) : null}

          {session ? (
            <Pressable accessibilityRole="link" onPress={() => go("report")} style={{ alignSelf: "center", flexDirection: "row", alignItems: "center", gap: 6, padding: 12 }}>
              <FlagIcon color={colors.grey} />
              <Txt v="small" style={{ fontFamily: fonts.bodySemi, fontSize: 14 }}>Something wrong on this page? Tell us</Txt>
            </Pressable>
          ) : null}
        </Animated.View>}
      </ScrollView>

      <PinnedBar>
        <RoundButton size={56} label="Directions" onPress={() => openDirections(c)}><NavIcon color={colors.white} /></RoundButton>
        {partner ? <RoundButton size={56} label="Scan at this club" onPress={() => router.push("/scan")}><ScanFrameIcon color={colors.white} /></RoundButton> : null}
        {c.booking_url ? (
          <Button style={{ flex: 1 }} label="Book a court" icon={<ArrowUpRight color={colors.black} />} onPress={() => Linking.openURL(c.booking_url!).catch(() => {})} />
        ) : (
          <Button style={{ flex: 1 }} kind={partner ? "primary" : "secondary"} label="Directions" onPress={() => openDirections(c)} />
        )}
      </PinnedBar>
    </Animated.View>
  );
}

const monthLong = (m: string) => new Date(`${m}T12:00:00Z`).toLocaleDateString("en-GB", { month: "long" });
const daysLeft = (end: string) => {
  const d = Math.ceil((new Date(end).getTime() - Date.now()) / 86_400_000);
  return d <= 1 ? "last day" : `${d} days left`;
};
const leftShort = (end: string) => {
  const ms = Math.max(new Date(end).getTime() - Date.now(), 0);
  const d = Math.floor(ms / 86_400_000);
  const h = Math.floor((ms % 86_400_000) / 3_600_000);
  return d ? `${d}d ${String(h).padStart(2, "0")}h` : `${h}h`;
};
function BackFloat() {
  const insets = useSafeAreaInsets();
  return (
    <Pressable onPress={() => (router.canGoBack() ? router.back() : router.replace("/map"))} accessibilityRole="button" accessibilityLabel="Back" style={[s.float, { top: insets.top + 8, left: 16 }]}>
      <ChevronLeft color={colors.white} size={24} />
    </Pressable>
  );
}

/** The full-width photo hero. A Gold club's video is the first slide, playing muted. */
function Hero({ c, gold, onShare, onVideo }: { c: Club; gold: boolean; onShare: () => void; onVideo: () => void }) {
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  // Open on the photo that was showing on the card.
  const [start] = useState(() => {
    const uri = cardPhoto(c.slug);
    const i = uri ? c.photos.findIndex((p) => p.uri === uri) : -1;
    return i < 0 ? 0 : i + (c.video ? 1 : 0);
  });
  const [page, setPage] = useState(start);
  const slides = (c.video ? 1 : 0) + c.photos.length;
  return (
    <View style={{ height: HERO, backgroundColor: colors.panel }}>
      {slides ? (
        <ScrollView horizontal pagingEnabled showsHorizontalScrollIndicator={false} contentOffset={{ x: start * width, y: 0 }}
          onMomentumScrollEnd={(e) => setPage(Math.round(e.nativeEvent.contentOffset.x / width))}>
          {c.video ? <VideoSlide uri={c.video.uri} name={c.name} width={width} onPress={onVideo} /> : null}
          {c.photos.map((p, i) => (
            <Image key={p.uri} source={{ uri: p.uri }} style={{ width, height: HERO }} resizeMode="cover" fadeDuration={0}
              accessibilityLabel={`${c.name}, photo ${i + 1} of ${c.photos.length}`} />
          ))}
        </ScrollView>
      ) : (
        <View style={{ flex: 1, alignItems: "center", justifyContent: "center" }}>
          <Ribbed />
          <View style={s.bigLogo}>
            <Txt style={{ fontFamily: fonts.display, fontSize: 44, color: colors.black }}>{initialsOf(c.name)}</Txt>
          </View>
          {c.plan ? <Txt v="small" style={{ marginTop: 14 }}>Photos coming soon from the club</Txt> : null}
        </View>
      )}
      <HeroShade />
      <Pressable onPress={() => growClose(c.slug)} accessibilityRole="button" accessibilityLabel="Back" style={[s.float, { top: insets.top + 8, left: 16 }]}>
        <ChevronLeft color={colors.white} size={24} />
      </Pressable>
      <Pressable onPress={onShare} accessibilityRole="button" accessibilityLabel={`Share ${c.name}`} style={[s.float, { top: insets.top + 8, right: 16 }]}>
        <ShareIcon color={colors.white} />
      </Pressable>
      {gold ? (
        <View style={[s.featured, { top: insets.top + 64 }]}>
          <Txt style={{ fontFamily: fonts.bodyBold, fontSize: 12, color: "#2A1C02" }}>★ Featured{c.town ? ` in ${c.town}` : ""}</Txt>
        </View>
      ) : null}
      {slides > 1 ? (
        <View style={s.counter} accessibilityLabel={`${page + 1} of ${slides}`}>
          {c.video && page === 0 ? <PlayIcon size={10} color={colors.white} /> : null}
          <Txt style={{ fontFamily: fonts.bodyMedium, fontSize: 12 }}>{page + 1} / {slides}</Txt>
        </View>
      ) : null}
    </View>
  );
}

/** The tour video as the first hero slide: muted and looping (still when Reduce Motion is on). Tap for full screen. */
function VideoSlide({ uri, name, width, onPress }: { uri: string; name: string; width: number; onPress: () => void }) {
  const reduce = useReducedMotion();
  const player = useVideoPlayer(uri, (p) => {
    p.muted = true;
    p.loop = true;
    if (!reduce) p.play();
  });
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={`Play the ${name} club tour with sound`} style={{ width, height: HERO }}>
      <VideoView player={player} style={{ width, height: HERO }} contentFit="cover" nativeControls={false} pointerEvents="none" />
      <View style={[s.tourChip]}>
        <PlayIcon size={12} color={colors.white} />
        <Txt style={{ fontFamily: fonts.bodySemi, fontSize: 13 }}>Club tour</Txt>
      </View>
    </Pressable>
  );
}

/** Your coin at this club, with the bronze to gold track. */
function CoinCard({ name, tier, visits, onPress }: { name: string; tier: "bronze" | "silver" | "gold" | null; visits: number; onPress?: () => void }) {
  const next = TIERS.find((t) => visits < t.at);
  const body = (
    <View style={[s.card, { gap: 12 }]}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
        <MetalCoin size={64} tier={tier} initials={initialsOf(name)} />
        <View style={{ flex: 1, gap: 2 }}>
          <Kicker style={{ color: colors.grey }}>Your coin</Kicker>
          <Txt style={{ fontFamily: fonts.bodyBold, fontSize: 17, color: tier ? tierColor(tier) : colors.white }}>
            {tier ? `${tier[0]!.toUpperCase()}${tier.slice(1)} · ${visits} ${visits === 1 ? "visit" : "visits"}` : "Not bagged yet"}
          </Txt>
          <Txt v="small">
            {!tier ? "Scan the QR at the desk" : next ? `${next.at - visits} more ${next.at - visits === 1 ? "visit" : "visits"} for ${next.tier}` : "Top tier. Nice."}
          </Txt>
        </View>
        {!tier ? (
          <View style={{ paddingHorizontal: 10, paddingVertical: 5, borderRadius: 8, backgroundColor: "rgba(232,80,2,0.16)" }}>
            <Txt style={{ fontFamily: fonts.bodySemi, fontSize: 12, color: colors.orange }}>+100 XP</Txt>
          </View>
        ) : null}
      </View>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }} accessibilityElementsHidden>
        {TIERS.map((t, i) => (
          <View key={t.tier} style={{ flexDirection: "row", alignItems: "center", gap: 6, ...(i ? { flex: 1 } : null) }}>
            {i ? <View style={{ flex: 1, height: 3, borderRadius: 2, backgroundColor: visits >= t.at ? tierColor(t.tier) : colors.greyDark }} /> : null}
            <View style={{ width: 9, height: 9, borderRadius: 5, backgroundColor: visits >= t.at ? tierColor(t.tier) : "transparent", borderWidth: 1.5, borderColor: tierColor(t.tier) }} />
            <Txt style={{ fontSize: 12, color: tierColor(t.tier), flexShrink: 0 }} numberOfLines={1}>{t.tier[0]!.toUpperCase() + t.tier.slice(1)} · {t.at}</Txt>
          </View>
        ))}
      </View>
    </View>
  );
  return onPress ? (
    <Pressable accessibilityRole="button" accessibilityLabel="Your coin at this club" onPress={onPress}>{body}</Pressable>
  ) : body;
}

const s = StyleSheet.create({
  float: { position: "absolute", width: 44, height: 44, borderRadius: 22, backgroundColor: "rgba(20,14,12,0.62)", alignItems: "center", justifyContent: "center" },
  featured: { position: "absolute", left: 16, backgroundColor: GOLD, paddingHorizontal: 12, paddingVertical: 6, borderRadius: radius.pill },
  counter: { position: "absolute", right: 16, bottom: 122, flexDirection: "row", alignItems: "center", gap: 6, backgroundColor: "rgba(0,0,0,0.6)", paddingHorizontal: 10, paddingVertical: 5, borderRadius: radius.pill },
  tourChip: { position: "absolute", left: 16, bottom: 122, flexDirection: "row", alignItems: "center", gap: 6, backgroundColor: "rgba(0,0,0,0.6)", paddingHorizontal: 10, paddingVertical: 6, borderRadius: radius.pill },
  bigLogo: { width: 130, height: 130, borderRadius: 34, backgroundColor: colors.white, alignItems: "center", justifyContent: "center" },
  goldLogoGlow: { borderRadius: 23, backgroundColor: colors.black, shadowColor: GOLD, shadowOpacity: 0.5, shadowRadius: 18, shadowOffset: { width: 0, height: 0 } },
  card: { padding: 18, borderRadius: radius.lg, backgroundColor: colors.panel },
  boost: { flexDirection: "row", alignItems: "center", gap: 14, padding: 16, borderRadius: 20 },
  boostTime: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 10, backgroundColor: "rgba(0,0,0,0.75)" },
  tag: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: radius.pill, backgroundColor: colors.panel2, borderWidth: 1, borderColor: colors.line },
  goBtn: { paddingHorizontal: 14, height: 40, borderRadius: 12, borderWidth: 1, borderColor: colors.greyDark, alignItems: "center", justifyContent: "center" },
  iconTile: { width: 42, height: 42, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  thumb: { width: 48, height: 48, borderRadius: 10, borderWidth: 2, borderColor: colors.panel, backgroundColor: colors.greyDark },
  crownCard: { borderRadius: 22, overflow: "hidden", borderWidth: 1.5, borderColor: "rgba(242,193,78,0.4)" },
  reply: { marginTop: 10, paddingLeft: 10, borderLeftWidth: 2, borderLeftColor: GOLD },
});
