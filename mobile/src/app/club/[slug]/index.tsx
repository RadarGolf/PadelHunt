import { LinearGradient } from "expo-linear-gradient";
import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { useVideoPlayer, VideoView } from "expo-video";
import { useCallback, useEffect, useId, useState } from "react";
import { BackHandler, Image, Linking, Pressable, ScrollView, Share, StyleSheet, View, useWindowDimensions } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, {
  interpolate,
  runOnJS,
  useAnimatedReaction,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
  type SharedValue,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Defs, RadialGradient, Rect, Stop } from "react-native-svg";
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
  monthName,
  useLoad,
  type Boost,
  type Club,
  type ClubWants,
  type CrownBoard,
  type Figure,
} from "@/lib/data";
import type { Court } from "@/lib/courts";
import { followClub, getClubWhatsOn } from "@/lib/events";
import { hoursRows, pounds, todayStatus } from "@/lib/hours";
import { enablePush } from "@/lib/push";
import { londonToday } from "@/lib/streak";
import { countClub } from "@/lib/usage";
import { coinNext, inWords } from "@/lib/visit";
import { metres, miles, useFix } from "@/lib/where";
import { WantClub } from "@/ui/WantClub";
import { MetalCoin, initialsOf } from "@/ui/coin";
import { BackButton, ChevronRight, ClubLogo, Face, GlassButton, InfoRow, Pill, PinnedBar, SOFT, Star, Stars, Steps, crownNudge, daysLeftWords, openDirections } from "@/ui/club";
import { BellIcon, NavIcon, PlayIcon, ScanFrameIcon, ShareIcon } from "@/ui/club-icons";
import { HERO, HeroShade, PAGE_NAME, PAGE_NAME_TOP, cameFromCard, cardPhoto, growClose, growForget, growReady, loadGrownClub, useOpening } from "@/ui/grow";
import { CalendarIcon } from "@/ui/icons";
import { Button, ErrorNote, Loading, Txt, tap } from "@/ui/kit";
import { Grain, Ribbed } from "@/ui/light";
import { EASE, fade } from "@/ui/motion";
import { noWidow } from "@/ui/quest";
import { ReportLift } from "@/ui/ReportLift";
import { Ticket } from "@/ui/Ticket";
import { BoltRow, courtBolt, EventRow, openCourt } from "@/ui/when";
import { colors, fonts } from "@/theme";

const GROUND = colors.club;

export default function ClubScreen() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const insets = useSafeAreaInsets();
  const { session } = useAuth();
  const club = useLoad(() => loadGrownClub(slug), [slug]);
  const mine = useLoad(async () => (session ? ((await getCollection()).find((c) => c.slug === slug) ?? null) : null), [slug, session?.user.id]);
  const gold = club.data?.plan === "gold";
  const crown = useLoad(async () => (gold ? getCrownBoard(slug, 3) : null), [slug, gold, session?.user.id]);
  const figures = useLoad(
    async () => (session && crown.data ? getFigures(crown.data.rows.map((r) => r.handle).concat(crown.data.near.map((r) => r.handle))) : new Map()),
    [crown.data?.rows.map((r) => r.handle).join(","), session?.user.id],
  );
  const wantsLoad = useLoad(() => getClubWants(slug), [slug, session?.user.id]);
  const boosts = useLoad(getBoosts, []);
  const summary = useLoad(async () => (gold && club.data ? getReviewSummary(club.data.id) : null), [club.data?.id, gold]);
  const reviews = useLoad(async () => (gold && club.data ? getClubReviews(club.data.id, "highest", 12) : []), [club.data?.id, gold]);
  const [wantsTap, setWantsTap] = useState<{ key: string; value: ClubWants } | null>(null);
  const wantsKey = `${slug}:${session?.user.id ?? ""}`;
  const wants = wantsTap?.key === wantsKey ? wantsTap.value : wantsLoad.data;
  const on = useLoad(() => (session ? getClubWhatsOn(slug).catch(() => null) : Promise.resolve(null)), [slug, session?.user.id]);
  const [reporting, setReporting] = useState(false);
  const here = useFix();
  // The best review with something to say, and the face of whoever wrote it.
  const quote = (reviews.data ?? []).find((r) => r.body) ?? null;
  const writer = useLoad(async () => (quote?.handle ? ((await getFigures([quote.handle])).get(quote.handle)?.head ?? null) : null), [quote?.handle]);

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
  // The photo moves at half the speed of the page and dims as the words pass over it.
  const y = useSharedValue(0);
  const onScroll = useAnimatedScrollHandler((e) => {
    y.set(e.contentOffset.y);
  });
  useAnimatedReaction(
    () => y.value < 4,
    (now, before) => {
      if (now !== before) runOnJS(setAtTop)(now);
    },
  );
  const dragged = useAnimatedStyle(() => ({
    transform: [{ translateX: dx.value }, { translateY: dy.value }],
    borderRadius: interpolate(dy.value, [0, 60], [0, 40], "clamp"),
  }));

  const c = club.data;
  const known = !!c;
  useEffect(() => {
    if (known) countClub("club_view", slug);
  }, [known, slug]);
  if (!c)
    return (
      <View style={{ flex: 1, backgroundColor: GROUND, paddingTop: insets.top + 76, padding: 16 }}>
        {club.error ? <ErrorNote message={club.error} onRetry={club.reload} /> : club.loading ? <Loading /> : <Txt style={{ padding: 20 }}>We couldn&apos;t find that club.</Txt>}
        <BackButton onPress={() => growClose(slug)} />
      </View>
    );

  const visit = mine.data;
  const partner = c.partner_status === "active" && !!c.plan;
  const courts = (c.indoor_courts ?? 0) + (c.outdoor_courts ?? 0);
  const facilities = (c.club_facilities ?? []).map((f) => (f as unknown as { facilities: { label: string } | null }).facilities?.label).filter(Boolean) as string[];
  const status = todayStatus(c.hours);
  const kind = c.indoor_courts && !c.outdoor_courts ? ", indoor" : c.outdoor_courts && !c.indoor_courts ? ", outdoor" : "";
  const courtsLine = courts ? `${courts} ${courts === 1 ? "court" : "courts"}${kind}` : null;
  const boost = gold ? boostNow(boosts.data, slug) : null;
  const go = (page: string) => router.push(`/club/${c.slug}/${page}` as never);
  const share = () => Share.share({ message: `${c.name} on PadelHunt: ${env.siteUrl}/clubs/${c.slug}` }).catch(() => {});
  const away = here && c.pin?.lat != null && c.pin.lng != null ? miles(metres(here, { lat: c.pin.lat, lng: c.pin.lng })) : null;
  const place = [c.town, away?.replace(/ mi$/, " miles")].filter(Boolean).join(", ");
  const address = [c.address_line, c.town, c.postcode].filter(Boolean).join(", ");
  const contacts = [
    c.website_url ? { label: "Website", url: c.website_url } : null,
    c.instagram_handle ? { label: "Instagram", url: `https://instagram.com/${c.instagram_handle.replace(/^@/, "")}` } : null,
    c.public_phone ? { label: "Call", url: `tel:${c.public_phone.replace(/[^0-9+]/g, "")}` } : null,
  ].filter((x) => x !== null);
  const sm = summary.data;
  /** How many facts already sit under the name. Three fit on one line; the courts join in when there's room. */
  const facts = [sm?.count, status.chip, c.price_from_pence != null && c.plan].filter(Boolean).length;

  return (
    <Animated.View style={[{ flex: 1, backgroundColor: GROUND, overflow: "hidden" }, dragged]}>
      <Animated.ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + 130 }} scrollEventThrottle={16} onScroll={onScroll}>
        <GestureDetector gesture={drag}>
          <View collapsable={false} style={{ height: HERO }}>
            <Hero c={c} partner={partner} y={y} onVideo={() => go("video")} />
          </View>
        </GestureDetector>

        <View style={{ paddingHorizontal: 20, marginTop: PAGE_NAME_TOP - HERO }}>
          {c.logoUri ? (
            <View style={{ position: "absolute", left: 20, top: -72 }}>
              <ClubLogo name={c.name} uri={c.logoUri} size={58} />
            </View>
          ) : null}
          <Txt accessibilityRole="header" style={PAGE_NAME}>
            {c.name}
          </Txt>
          {place ? <Txt style={{ fontSize: 17, lineHeight: 23, color: "#EDE5E0", marginTop: 5 }}>{place}</Txt> : null}
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 14 }}>
            {sm && sm.count > 0 ? (
              <Pill label={`${Number(sm.average).toFixed(1)} stars from ${sm.count} reviews. Read them`} onPress={() => go("reviews")}>
                <Star size={14} />
                <Txt style={{ fontFamily: fonts.bodySemi, fontSize: 15 }}>{Number(sm.average).toFixed(1)}</Txt>
              </Pill>
            ) : null}
            {status.chip ? <Pill>{status.chip}</Pill> : null}
            {c.price_from_pence != null && c.plan ? <Pill>{`From ${pounds(c.price_from_pence)} an hour`}</Pill> : null}
            {courtsLine && facts < 3 ? <Pill>{courtsLine}</Pill> : null}
          </View>
        </View>

        {/* Everything below waits until the card has finished growing, so the movement stays smooth. */}
        {opening ? null : (
          <Animated.View entering={fade(0, 240)} style={{ paddingHorizontal: 18, marginTop: 22, gap: 12 }}>
            {boost ? <BoostCard boost={boost} onPress={() => go("double-xp")} /> : null}

            {on.data && (on.data.events.length || on.data.courts.length) ? <WhatsOn slug={slug} on={on.data} photo={c.photos[0]?.uri ?? null} /> : null}

            {partner ? (
              <CoinCard slug={c.slug} name={c.name} tier={visit?.tier ?? null} visits={visit?.visits ?? 0} onPress={visit ? () => go("coin") : undefined} />
            ) : !visit && wants?.open ? (
              <WantClub slug={c.slug} wants={wants} signedIn={!!session} onChange={(value) => setWantsTap({ key: wantsKey, value })} />
            ) : !visit && !wantsLoad.loading ? (
              <Txt style={s.about}>There&apos;s no Coin to collect here yet.</Txt>
            ) : null}

            {c.description ? <Txt style={s.about}>{noWidow(c.description)}</Txt> : null}

            <View style={{ paddingHorizontal: 2 }}>
              {c.hours.length ? (
                <InfoRow title="Opening hours" summary={status.open ? `Open now, until ${closesAt(status.today)}` : (status.chip ?? "Closed now")}>
                  {hoursRows(c.hours).map((r) => (
                    <View key={r.days} style={{ flexDirection: "row", justifyContent: "space-between" }}>
                      <Txt style={{ fontSize: 16, fontFamily: r.today ? fonts.bodySemi : fonts.body, color: r.today ? colors.white : SOFT }}>
                        {r.today ? `${r.days}, today` : r.days}
                      </Txt>
                      <Txt style={{ fontSize: 16, fontFamily: r.today ? fonts.bodySemi : fonts.body, color: r.today ? colors.white : SOFT }}>{r.time}</Txt>
                    </View>
                  ))}
                </InfoRow>
              ) : null}
              {facilities.length ? (
                <InfoRow title="Facilities" summary={listWords(facilities.length > 4 ? [...facilities.slice(0, 3), `${facilities.length - 3} more`] : facilities)}>
                  <View style={s.pills}>
                    {courtsLine && facts > 2 ? <Pill>{courtsLine}</Pill> : null}
                    {facilities.map((f) => (
                      <Pill key={f}>{f}</Pill>
                    ))}
                  </View>
                </InfoRow>
              ) : null}
              {address ? (
                <InfoRow title="Getting there" summary={address}>
                  <Txt style={{ fontSize: 16, lineHeight: 23, color: SOFT }}>{address}</Txt>
                  <View style={s.pills}>
                    <Pill label="Open directions" onPress={() => openDirections(c)}>
                      Open in maps
                    </Pill>
                  </View>
                </InfoRow>
              ) : null}
              {contacts.length ? (
                <InfoRow title="Contact" summary={listWords(contacts.map((x) => (x.label === "Call" ? "Phone" : x.label)))}>
                  <View style={s.pills}>
                    {contacts.map((x) => (
                      <Pill key={x.label} label={`${x.label}, ${c.name}`} onPress={() => {
                          countClub(x.label === "Website" ? "club_website" : "club_contact", c.slug);
                          Linking.openURL(x.url).catch(() => {});
                        }}>
                        {x.label}
                      </Pill>
                    ))}
                  </View>
                </InfoRow>
              ) : null}
            </View>

            {c.perk && partner ? (
              <Ticket
                title={c.perk.title}
                from={c.perk.details || (c.perk.first_scan_only ? "On your first visit" : "On the day you scan")}
                action={visit ? "Show pass" : "See pass"}
                held={!visit}
                ground={GROUND}
                onPress={() => go("perk")}
              />
            ) : null}

            {gold && crown.data ? <CrownCard b={crown.data} figures={figures.data ?? new Map()} onPress={() => go("crown")} /> : null}

            {c.photos.length > 1 || c.video ? <Mosaic c={c} onPress={() => go("gallery")} /> : null}

            {gold && sm ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={sm.count ? `${Number(sm.average).toFixed(1)} from ${sm.count} Hunter reviews. Read them` : "No reviews yet"}
                onPress={() => {
                  tap();
                  go("reviews");
                }}
                style={{ marginTop: 24, paddingHorizontal: 4 }}
              >
                {sm.count ? (
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
                    <Txt style={{ fontFamily: fonts.display, fontSize: 54, lineHeight: 58, letterSpacing: -2.6 }}>{Number(sm.average).toFixed(1)}</Txt>
                    <View style={{ gap: 5 }}>
                      <Stars n={sm.average ?? 0} />
                      <Txt style={{ fontSize: 16, color: SOFT }}>{`${sm.count} Hunter ${sm.count === 1 ? "review" : "reviews"}`}</Txt>
                    </View>
                  </View>
                ) : (
                  <View style={{ gap: 4 }}>
                    <Txt v="title">No reviews yet</Txt>
                    <Txt style={{ fontSize: 17, color: SOFT }}>Bag this club, then be the first to rate it.</Txt>
                  </View>
                )}
                {quote ? (
                  <>
                    <Txt style={{ fontSize: 19, lineHeight: 27, marginTop: 14 }} numberOfLines={5}>{`“${noWidow(quote.body!)}”`}</Txt>
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 10, marginTop: 14 }}>
                      <Face handle={quote.handle ?? quote.author ?? "H"} head={writer.data} size={40} />
                      <Txt style={{ fontFamily: fonts.bodySemi }}>{quote.handle ?? quote.author ?? "A Hunter"}</Txt>
                    </View>
                  </>
                ) : null}
              </Pressable>
            ) : null}

            <Pressable accessibilityRole="button" onPress={() => setReporting(true)} style={{ height: 48, justifyContent: "center", marginTop: 16 }}>
              <Txt style={{ textAlign: "center", fontFamily: fonts.bodyMedium, color: "#D5C9C2" }}>Something wrong on this page?</Txt>
            </Pressable>
          </Animated.View>
        )}
      </Animated.ScrollView>

      <TopShade y={y} />
      <BackButton onPress={() => growClose(c.slug)} />
      <View style={{ position: "absolute", top: insets.top + 8, right: 16, zIndex: 6, flexDirection: "row", gap: 8 }}>
        {session ? (
          <GlassButton label={`Plan a game at ${c.name}`} onPress={() => router.push({ pathname: "/plan", params: { club: c.slug } })}>
            <CalendarIcon color={colors.white} />
          </GlassButton>
        ) : null}
        <GlassButton label={`Share ${c.name}`} onPress={share}>
          <ShareIcon color={colors.white} />
        </GlassButton>
      </View>

      <PinnedBar ground={GROUND}>
        {c.booking_url ? (
          <GlassButton size={56} label="Directions" onPress={() => openDirections(c)}>
            <NavIcon color={colors.white} />
          </GlassButton>
        ) : null}
        <Button
          style={{ flex: 1, borderRadius: 28 }}
          label={c.booking_url ? "Book a court" : "Directions"}
          onPress={() => {
            if (!c.booking_url) return openDirections(c);
            countClub("club_book", c.slug);
            Linking.openURL(c.booking_url).catch(() => {});
          }}
        />
        {partner ? (
          <GlassButton size={56} label="Scan at this club" onPress={() => router.push("/scan")}>
            <ScanFrameIcon color={colors.white} />
          </GlassButton>
        ) : null}
      </PinnedBar>
      <ReportLift slug={c.slug} club={c.name} open={reporting} onClose={() => setReporting(false)} />
    </Animated.View>
  );
}

const closesAt = (today: string | null) => today?.split(" to ")[1] ?? "late";
const listWords = (all: string[]) => {
  const t = all.map((w, i) => (i && w !== "Instagram" && /^[A-Z][a-z]+( |$)/.test(w) ? w[0]!.toLowerCase() + w.slice(1) : w));
  return t.length < 2 ? t.join("") : `${t.slice(0, -1).join(", ")} and ${t[t.length - 1]}`;
};

/** The club's next few events, any court it has going spare, and a way to hear about more. */
function WhatsOn({ slug, on, photo }: { slug: string; on: NonNullable<Awaited<ReturnType<typeof getClubWhatsOn>>>; photo: string | null }) {
  const [following, setFollowing] = useState(on.following);
  const [all, setAll] = useState(false);
  const follow = async () => {
    const next = !following;
    tap(next ? "success" : "light");
    setFollowing(next);
    const ok = await followClub(slug, next).then(
      () => true,
      () => false,
    );
    if (!ok) setFollowing(!next);
    // They've just asked to hear from a club, so it's the right time for the phone's question.
    else if (next) enablePush("first-time").catch(() => {});
  };
  const events = all ? on.events : on.events.slice(0, 3);
  const court = on.courts[0];
  return (
    <View style={{ gap: 10, marginBottom: 6 }}>
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 2, minHeight: 44 }}>
        <Txt v="title" style={{ fontSize: 23 }} accessibilityRole="header">
          What’s on
        </Txt>
        <Pressable onPress={follow} accessibilityRole="button" accessibilityState={{ selected: following }} accessibilityLabel={following ? "Following. Stop hearing about new events" : "Follow this club to hear about new events"} style={({ pressed }) => [s.follow, following && { backgroundColor: colors.white }, { opacity: pressed ? 0.8 : 1 }]}>
          <BellIcon size={18} color={following ? colors.black : colors.white} />
          <Txt style={{ fontFamily: fonts.bodySemi, fontSize: 15, color: following ? colors.black : colors.white }}>{following ? "Following" : "Follow"}</Txt>
        </Pressable>
      </View>
      {events.map((e) => (
        <EventRow key={e.id} e={e} photo={photo} at="club" />
      ))}
      {on.events.length > events.length ? (
        <Pressable onPress={() => setAll(true)} accessibilityRole="button" style={{ height: 44, justifyContent: "center" }}>
          <Txt style={{ textAlign: "center", fontFamily: fonts.bodySemi, fontSize: 15.5 }}>{`See all ${on.events.length}`}</Txt>
        </Pressable>
      ) : null}
      {court ? <BoltRow {...bolt(court)} onPress={() => openCourt(court.id)} /> : null}
    </View>
  );
}
const bolt = (c: Court) => {
  const [title, line] = courtBolt(c, londonToday());
  return { title, line };
};

/** Keeps the back and share buttons readable once the page has scrolled under them. */
function TopShade({ y }: { y: SharedValue<number> }) {
  const insets = useSafeAreaInsets();
  const st = useAnimatedStyle(() => ({ opacity: interpolate(y.value, [PAGE_NAME_TOP - 160, PAGE_NAME_TOP - 60], [0, 1], "clamp") }));
  return (
    <Animated.View pointerEvents="none" style={[{ position: "absolute", left: 0, right: 0, top: 0, height: insets.top + 92 }, st]}>
      <LinearGradient colors={[GROUND, `${GROUND}E6`, `${GROUND}00`]} locations={[0, 0.55, 1]} style={StyleSheet.absoluteFill} />
    </Animated.View>
  );
}

/** The full-width photo. A Gold club's video is the first slide, playing muted. */
function Hero({ c, partner, y, onVideo }: { c: Club; partner: boolean; y: SharedValue<number>; onVideo: () => void }) {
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
  const drift = useAnimatedStyle(() => ({
    opacity: interpolate(y.value, [60, HERO - 60], [1, 0.15], "clamp"),
    transform: [{ translateY: Math.max(0, y.value) * 0.4 }],
  }));
  return (
    <Animated.View style={[{ height: HERO, backgroundColor: GROUND }, drift]}>
      {slides ? (
        <ScrollView
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          contentOffset={{ x: start * width, y: 0 }}
          onMomentumScrollEnd={(e) => setPage(Math.round(e.nativeEvent.contentOffset.x / width))}
        >
          {c.video ? <VideoSlide uri={c.video.uri} name={c.name} width={width} onPress={onVideo} /> : null}
          {c.photos.map((p, i) => (
            <Image
              key={p.uri}
              source={{ uri: p.uri }}
              style={{ width, height: HERO }}
              resizeMode="cover"
              fadeDuration={0}
              accessibilityLabel={`${c.name}, photo ${i + 1} of ${c.photos.length}`}
            />
          ))}
        </ScrollView>
      ) : (
        <>
          <Ribbed />
          <View style={{ alignItems: "center", paddingTop: insets.top + 74 }}>
            <MetalCoin size={196} tier={partner ? "bronze" : null} initials={partner ? initialsOf(c.name) : undefined} club={c.slug} />
          </View>
        </>
      )}
      <HeroShade />
      {slides > 1 ? (
        <View pointerEvents="none" style={s.dots} accessible accessibilityLabel={`${page + 1} of ${slides}`}>
          {Array.from({ length: Math.min(slides, 6) }, (_, i) => (
            <View key={i} style={[s.dot, i === Math.min(page, 5) && { width: 18, backgroundColor: colors.white }]} />
          ))}
        </View>
      ) : null}
    </Animated.View>
  );
}

/** The tour video as the first slide: muted and looping (still when Reduce Motion is on). Tap for full screen. */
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
    </Pressable>
  );
}

/** The one lit thing on a club's page in its Double XP week. */
function BoostCard({ boost, onPress }: { boost: Boost; onPress: () => void }) {
  const left = daysLeftWords(boost.endsAt);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Double XP week, ${left}`}
      onPress={() => {
        tap();
        onPress();
      }}
      style={({ pressed }) => [s.boost, { transform: [{ scale: pressed ? 0.98 : 1 }] }]}
    >
      <LinearGradient
        colors={["#FFB070", colors.orangeHot, colors.orange]}
        locations={[0, 0.42, 1]}
        start={{ x: 0, y: 1 }}
        end={{ x: 0.9, y: 0 }}
        style={StyleSheet.absoluteFill}
      />
      <Grain opacity={0.07} />
      <Txt style={{ fontFamily: fonts.win, fontSize: 31, letterSpacing: -2.6, color: "#140500" }}>{`${boost.multiplier}×`}</Txt>
      <View style={{ flex: 1 }}>
        <Txt style={{ fontFamily: fonts.bodySemi, fontSize: 20, letterSpacing: -0.4, color: "#140500" }}>Double XP week</Txt>
        <Txt style={{ fontSize: 16, color: "#140500" }}>{left[0]!.toUpperCase() + left.slice(1)}</Txt>
      </View>
      <ChevronRight color="#140500" size={20} />
    </Pressable>
  );
}

/** Your coin at this club, and how far it is from the next metal. */
function CoinCard({ name, slug, tier, visits, onPress }: { name: string; slug: string; tier: "bronze" | "silver" | "gold" | null; visits: number; onPress?: () => void }) {
  const { width } = useWindowDimensions();
  const title = tier ? `Your Coin is ${tier}` : "Bag your Coin here";
  const line = tier ? coinNext(visits) : "Scan the stand on the desk";
  return (
    <Pressable
      disabled={!onPress}
      accessibilityRole={onPress ? "button" : undefined}
      accessibilityLabel={`${title}. ${line}. ${inWords(visits)} ${visits === 1 ? "visit" : "visits"} so far`}
      onPress={() => {
        tap();
        onPress?.();
      }}
      style={({ pressed }) => [s.coin, { transform: [{ scale: pressed ? 0.98 : 1 }] }]}
    >
      <MetalCoin size={width < 380 ? 76 : 90} tier={tier} initials={initialsOf(name)} club={slug} />
      <View style={{ flex: 1 }}>
        <Txt style={{ fontFamily: fonts.bodySemi, fontSize: 20, letterSpacing: -0.4 }}>{title}</Txt>
        <Txt style={{ fontSize: 16, color: SOFT, marginTop: 1, marginBottom: 12 }} numberOfLines={1} adjustsFontSizeToFit>
          {line}
        </Txt>
        <Steps of={5} on={Math.min(visits, 5)} />
      </View>
    </Pressable>
  );
}

const PLACES = [
  { at: 1, tall: 74 },
  { at: 0, tall: 104 },
  { at: 2, tall: 58 },
];

/** This month's race for the Club Crown, in gold light. */
function CrownCard({ b, figures, onPress }: { b: CrownBoard; figures: Map<string, Figure>; onPress: () => void }) {
  const id = `race${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  const left = daysLeftWords(b.ends_at);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${monthName(b.month)} Crown, ${left}. ${b.me ? crownNudge(b.me, !b.rows.length) : ""}`}
      onPress={() => {
        tap();
        onPress();
      }}
      style={({ pressed }) => [s.crown, { transform: [{ scale: pressed ? 0.985 : 1 }] }]}
    >
      <Svg width="100%" height="100%" viewBox="0 0 100 100" preserveAspectRatio="none" style={StyleSheet.absoluteFill}>
        <Defs>
          <RadialGradient id={id} gradientUnits="userSpaceOnUse" cx={50} cy={74} fx={50} fy={74} r={80}>
            <Stop offset="0" stopColor="#E0A93A" />
            <Stop offset="0.46" stopColor="#7A4C11" />
            <Stop offset="0.88" stopColor="#2B1804" />
          </RadialGradient>
        </Defs>
        <Rect width={100} height={100} fill={`url(#${id})`} />
      </Svg>
      <Grain opacity={0.07} />
      <View style={s.crownHead}>
        <Txt v="title" style={{ fontSize: 23 }}>{`${monthName(b.month)} Crown`}</Txt>
        <Txt style={{ fontSize: 15, color: "#F6E6C2" }}>{left[0]!.toUpperCase() + left.slice(1)}</Txt>
      </View>
      {b.rows.length ? (
        <View style={s.stand}>
          {PLACES.map(({ at, tall }) => {
            const r = b.rows[at];
            return (
              <View key={at} style={{ flex: 1, alignItems: "center" }}>
                {r ? <Face handle={r.handle} head={figures.get(r.handle)?.head} size={64} ground="rgba(40,20,0,0.6)" style={{ marginBottom: 8 }} /> : null}
                <LinearGradient colors={["#FFE6A6", "#D79A2C"]} style={[s.block, { height: tall }]}>
                  <Txt style={{ fontFamily: fonts.bodySemi, fontSize: 21, color: "#2B1804" }}>{at + 1}</Txt>
                </LinearGradient>
              </View>
            );
          })}
        </View>
      ) : (
        <Txt style={{ position: "absolute", left: 22, right: 22, top: 104, fontSize: 18, lineHeight: 25, textAlign: "center" }}>
          {"Nobody has scanned here this month.\nThe first one in takes the lead."}
        </Txt>
      )}
      <View style={s.crownFoot}>
        <Txt style={{ fontFamily: fonts.bodySemi, textAlign: "center" }} numberOfLines={1} adjustsFontSizeToFit>
          {b.me ? crownNudge(b.me, !b.rows.length) : "Most visits this month wins"}
        </Txt>
      </View>
    </Pressable>
  );
}

/** A first look at the club's photos, with its video leading on Gold. */
function Mosaic({ c, onPress }: { c: Club; onPress: () => void }) {
  // The page opened on the first photo, so this starts with the next one.
  const [a, b, d] = c.video ? c.photos : [...c.photos.slice(1), ...c.photos.slice(0, 1)];
  const more = c.photos.length - (d ? 3 : 1);
  const label = `${c.video ? "Video and " : ""}${c.photos.length} ${c.photos.length === 1 ? "photo" : "photos"}`;
  const count = (t: string) => (
    <View style={[StyleSheet.absoluteFill, s.middle, { backgroundColor: "rgba(0,0,0,0.45)" }]}>
      <Txt style={{ fontFamily: fonts.bodySemi, fontSize: 21 }}>{t}</Txt>
    </View>
  );
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${label}. See them all`}
      onPress={() => {
        tap();
        onPress();
      }}
      style={s.mosaic}
    >
      <View style={{ flex: d ? 2 : 1, backgroundColor: colors.panel2 }}>
        {a ? <Image source={{ uri: a.uri }} style={StyleSheet.absoluteFill} accessibilityIgnoresInvertColors /> : null}
        {c.video ? (
          <View style={[StyleSheet.absoluteFill, s.middle]}>
            <View style={s.play}>
              <PlayIcon size={26} color="#000" />
            </View>
          </View>
        ) : !d && c.photos.length > 1 ? (
          count(label)
        ) : null}
      </View>
      {b && d ? (
        <View style={{ flex: 1, gap: 6 }}>
          <Image source={{ uri: b.uri }} style={{ flex: 1 }} accessibilityIgnoresInvertColors />
          <View style={{ flex: 1 }}>
            <Image source={{ uri: d.uri }} style={StyleSheet.absoluteFill} accessibilityIgnoresInvertColors />
            {more > 0 ? count(`+${more}`) : null}
          </View>
        </View>
      ) : null}
    </Pressable>
  );
}

const s = StyleSheet.create({
  follow: { flexDirection: "row", alignItems: "center", gap: 7, height: 42, paddingHorizontal: 16, borderRadius: 21, backgroundColor: "#2A211E" },
  about: { fontSize: 18, lineHeight: 26, paddingHorizontal: 2, marginTop: 14, marginBottom: 4 },
  pills: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  dots: { position: "absolute", right: 20, top: PAGE_NAME_TOP - 26, flexDirection: "row", gap: 5 },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: "rgba(255,255,255,0.5)" },
  boost: { flexDirection: "row", alignItems: "center", gap: 16, height: 84, borderRadius: 28, paddingLeft: 20, paddingRight: 22, overflow: "hidden" },
  coin: { flexDirection: "row", alignItems: "center", gap: 14, borderRadius: 30, padding: 14, backgroundColor: "rgba(0,0,0,0.32)" },
  crown: { height: 292, borderRadius: 34, overflow: "hidden", marginTop: 4 },
  crownHead: { position: "absolute", left: 22, right: 22, top: 20, flexDirection: "row", justifyContent: "space-between", alignItems: "baseline" },
  stand: { position: "absolute", bottom: 62, width: 270, alignSelf: "center", flexDirection: "row", alignItems: "flex-end", gap: 8 },
  block: { width: "100%", borderTopLeftRadius: 18, borderTopRightRadius: 18, alignItems: "center", paddingTop: 8 },
  crownFoot: { position: "absolute", left: 0, right: 0, bottom: 0, height: 62, paddingHorizontal: 18, justifyContent: "center", backgroundColor: "#1A0F03" },
  mosaic: { flexDirection: "row", gap: 6, height: 242, borderRadius: 34, overflow: "hidden", marginTop: 4 },
  middle: { alignItems: "center", justifyContent: "center" },
  play: { width: 64, height: 64, borderRadius: 32, paddingLeft: 3, alignItems: "center", justifyContent: "center", backgroundColor: colors.white },
});
