import { LinearGradient } from "expo-linear-gradient";
import { router, useFocusEffect } from "expo-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import { AppState, RefreshControl, ScrollView, StyleSheet, useWindowDimensions, View } from "react-native";
import Animated from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useUserId } from "@/lib/auth";
import { defaultLook, getWardrobe } from "@/lib/character";
import { getCollection, useLoad, type Pin } from "@/lib/data";
import { takeGameLink } from "@/lib/game-link";
import { clubPins, photoOf, TEN_MILES, useNear } from "@/lib/near";
import { getForecast, getHome, type HomeFeed } from "@/lib/plan";
import { cap, countdown, forecastLine, gameHelps, gameWhen, newsLine, scannedLine, scanTime, streakLine, whoLine, type Forecast } from "@/lib/plan-words";
import { useNow } from "@/lib/now";
import { noteSuggested } from "@/lib/usage";
import { inWords } from "@/lib/visit";
import { metres, miles, useAtClub } from "@/lib/where";
import { colors, fonts, TAB_SPACE } from "@/theme";
import { CHAR_RATIO, Character } from "@/ui/Character";
import { AskLift } from "@/ui/AskLift";
import { GlassButton } from "@/ui/club";
import { BellIcon, ScanFrameIcon } from "@/ui/club-icons";
import { questMetal, QuestCoin } from "@/ui/coin";
import { CalendarIcon, FriendsIcon, HomeIcon } from "@/ui/icons";
import { Button, ErrorNote, Loading, Txt } from "@/ui/kit";
import { Ember, Halo } from "@/ui/light";
import { cascade, fade, rise } from "@/ui/motion";
import { Faces, ForecastCoin, OpenRow, PhotoCard, QuestRow, SOFT, WeekStrip } from "@/ui/plan";
import { noWidow } from "@/ui/quest";
import { SavedScanRow } from "@/ui/SavedScan";

/** Home: what's next for you. The app opens here (Sam, 27 Dec). */
export default function HomeScreen() {
  const insets = useSafeAreaInsets();
  const uid = useUserId();
  const home = useLoad(() => (uid ? getHome() : Promise.resolve(null)), [uid]);
  const pins = useLoad(clubPins);
  const near = useNear();
  const [pulled, setPulled] = useState(false);
  if (pulled && !home.loading) setPulled(false);
  // A game link opened before signing in is waiting here once that's done.
  useFocusEffect(
    useCallback(() => {
      const code = takeGameLink();
      if (code) router.push({ pathname: "/g/[code]", params: { code } });
    }, []),
  );
  // Left open overnight, Home would still be showing yesterday.
  const { reload } = home;
  useEffect(() => {
    const sub = AppState.addEventListener("change", (s) => {
      if (s === "active") reload();
    });
    return () => sub.remove();
  }, [reload]);
  const h = home.data;
  const first = !!h && h.clubs === 0 && !h.nextGame;

  return (
    <View style={{ flex: 1, backgroundColor: colors.black }}>
      {first ? null : <Ember shift={110} />}
      <ScrollView
        contentContainerStyle={{ flexGrow: 1, paddingBottom: TAB_SPACE + insets.bottom + 24 }}
        refreshControl={
          <RefreshControl
            refreshing={pulled}
            onRefresh={() => {
              setPulled(true);
              home.reload();
            }}
            tintColor={colors.white}
            progressViewOffset={insets.top}
          />
        }
      >
        {h && first ? (
          <FirstDay h={h} pins={pins.data ?? []} near={near} />
        ) : (
          <View style={{ paddingTop: insets.top + 10, paddingHorizontal: 16, gap: 12 }}>
            {h ? <Main h={h} pins={pins.data ?? []} near={near} /> : <SavedScanRow />}
            {!h && home.error ? <ErrorNote message={home.error} onRetry={home.reload} /> : null}
            {!h && home.loading ? <Loading /> : null}
          </View>
        )}
      </ScrollView>
      <AskLift ready={!!h && h.clubs > 0} />
    </View>
  );
}

type Near = ReturnType<typeof useNear>;

function Tools({ unread, bellOnly }: { unread: number; bellOnly?: boolean }) {
  return (
    <>
      {bellOnly ? null : (
        <GlassButton label="Calendar" onPress={() => router.navigate("/calendar")}>
          <CalendarIcon color={colors.white} />
        </GlassButton>
      )}
      <GlassButton label={unread ? `Notifications, ${unread} new` : "Notifications"} onPress={() => router.push("/inbox")}>
        <BellIcon size={21} color={colors.white} />
        {unread ? <View style={s.dot} /> : null}
      </GlassButton>
    </>
  );
}

function Main({ h, pins, near }: { h: HomeFeed; pins: Pin[]; near: Near }) {
  const g = h.nextGame;
  const booked = useMemo(() => new Set(h.week.games.filter((x) => x.myStatus === "in").map((x) => x.day)), [h.week.games]);
  const bagged = useMemo(() => new Set(h.week.scans.map((x) => x.day)), [h.week.scans]);
  const q = h.nextQuest;
  const crew = h.crew;
  const title = g ? countdown(h.today, g.day, g.club.town) : "Where next?";
  // One line always: a long town name gets smaller letters rather than being cut off.
  const { width } = useWindowDimensions();
  const size = Math.max(19, Math.min(29, (width - 32 - 120) / (title.length * 0.5)));
  const news = crew ? h.latest.find((x) => crew.members.some((m) => m.handle === x.handle)) : undefined;
  return (
    <>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8, minHeight: 48 }}>
        <Txt v="display" style={[s.title, { fontSize: size, lineHeight: size * 1.18 }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} accessibilityRole="header">
          {title}
        </Txt>
        <Tools unread={h.unread} />
      </View>
      <SavedScanRow />
      <Animated.View entering={rise(cascade(0))}>
        <WeekStrip today={h.today} booked={booked} bagged={bagged} foot={h.streak > 0 ? [`${h.streak} week streak`, streakLine(h.today, h.week.scans.length > 0)] : null} onPress={() => router.navigate("/calendar")} />
      </Animated.View>
      <Animated.View entering={rise(cascade(1))}>{g ? <NextGame g={g} today={h.today} photo={photoOf(pins, g.club.slug)} /> : <NextClub pins={pins} near={near} />}</Animated.View>
      {q ? (
        <Animated.View entering={rise(cascade(2))}>
          <QuestRow
            coin={<QuestCoin slug={q.slug} size={74} label={String(q.goal)} metal={questMetal(q)} />}
            title={q.title}
            count={`${q.progress} of ${q.goal}`}
            line={(g && gameHelps(g.forecast, q.slug, h.today, g.day)) || q.description}
            share={q.goal ? q.progress / q.goal : 0}
            onPress={() => router.navigate("/quests")}
          />
        </Animated.View>
      ) : null}
      <Animated.View entering={rise(cascade(3))}>
        {crew ? (
          <OpenRow
            front={<Faces people={crew.members} size={36} ring={colors.card} max={3} />}
            title={crew.name}
            line={news ? `${news.name?.split(/\s+/)[0] || news.handle} ${newsLine(news, h.today)}` : crew.members.length === 1 ? "Just you so far" : crew.streak > 1 ? `${cap(inWords(crew.streak))} weeks in a row together` : `${cap(inWords(crew.members.length))} hunters, one crew`}
            hint="Opens your crew"
            onPress={() => router.navigate("/crew")}
          />
        ) : (
          <StartCrew />
        )}
      </Animated.View>
      {near.homeClub === null ? (
        <Animated.View entering={rise(cascade(4))}>
          <OpenRow front={<View style={s.icon}><HomeIcon color={colors.sand} size={22} /></View>} title="Pick your home club" line="It opens five extra quests" onPress={() => router.push("/home-club")} />
        </Animated.View>
      ) : null}
    </>
  );
}

const StartCrew = () => (
  <OpenRow front={<View style={s.icon}><FriendsIcon color={colors.sand} size={22} /></View>} title="Start a crew" line="Two to eight friends, hunting together" onPress={() => router.push("/crew-name")} />
);

/** The big card: where and when you play next, who with, and what scanning in will do. */
function NextGame({ g, today, photo }: { g: NonNullable<HomeFeed["nextGame"]>; today: string; photo: string | null }) {
  const playing = g.players.filter((p) => p.status === "in");
  const when = gameWhen(today, g.day, g.startsAt);
  const here = useAtClub()?.slug === g.club.slug;
  const now = useNow();
  const scanned = !!g.players.find((p) => p.me)?.scanned;
  const scan = g.club.canScan && !scanned && scanTime(g, today, now, here);
  const who = scannedLine(g.players) ?? whoLine(playing, g.spotsLeft);
  const card = (
    <PhotoCard photo={photo} height={318} label={`${when}, ${g.club.name}. ${who}`} hint="Opens the game" onPress={() => router.push({ pathname: "/game/[id]", params: { id: g.id } })}>
      <Txt style={s.over}>{when}</Txt>
      <Txt v="title" style={s.club} numberOfLines={2}>
        {g.club.name}
      </Txt>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
        <Faces people={[...playing].sort((a, b) => Number(b.me) - Number(a.me))} size={34} ring="#2A120A" />
        <Txt style={{ flex: 1, fontSize: 15, lineHeight: 20 }}>{noWidow(who)}</Txt>
      </View>
      <ForecastStrip f={g.forecast} />
    </PhotoCard>
  );
  if (!scan) return card;
  return (
    <View style={{ gap: 10 }}>
      {card}
      <Button label="Scan the stand" icon={<ScanFrameIcon color={colors.black} />} onPress={() => router.push("/scan")} style={{ borderRadius: 28 }} />
    </View>
  );
}

/** With no game booked, the big card is the closest partner club still to bag. */
function NextClub({ pins, near }: { pins: Pin[]; near: Near }) {
  const uid = useUserId();
  const mine = useLoad(() => (uid ? getCollection() : Promise.resolve([])), [uid]);
  const at = near.at;
  const club = useMemo(() => {
    if (!at || !mine.data) return null;
    const have = new Set(mine.data.map((c) => c.clubId));
    let best: { p: Pin; d: number } | null = null;
    for (const p of pins) {
      if (!p.partner || have.has(p.id)) continue;
      const d = metres(at, p);
      if (!best || d < best.d) best = { p, d };
    }
    return best;
  }, [at, mine.data, pins]);
  const slug = club?.p.slug;
  const forecast = useLoad(() => (slug ? getForecast(slug).catch(() => null) : Promise.resolve(null)), [slug]);
  if (!club) {
    return near.ready && mine.data && pins.length ? <Button label="Find a club" onPress={() => router.navigate("/map")} /> : <View style={[s.wait, { height: 318 }]} />;
  }
  const far = miles(club.d);
  return (
    <PhotoCard photo={club.p.photos[0]?.uri ?? null} height={318} label={`Your nearest club to bag. ${club.p.name}, ${far}`} hint="Opens the club"
      onPress={() => {
        noteSuggested(club.p.slug, "home");
        router.push({ pathname: "/club/[slug]", params: { slug: club.p.slug } });
      }}
    >
      <Txt style={s.over}>Your nearest club to bag</Txt>
      <Txt v="title" style={s.club} numberOfLines={2}>
        {club.p.name}
      </Txt>
      <Txt style={{ fontSize: 15, lineHeight: 20 }}>{[club.p.town, far === "You're here" ? far : near.here ? `${far} away` : null].filter(Boolean).join(", ")}</Txt>
      <ForecastStrip f={forecast.data} />
    </PhotoCard>
  );
}

function ForecastStrip({ f }: { f: Forecast | null }) {
  const x = forecastLine(f);
  if (!x) return null;
  return (
    <View style={s.strip}>
      <ForecastCoin f={f} size={50} />
      <View style={{ flex: 1 }}>
        <Txt style={{ fontFamily: fonts.bodySemi }} numberOfLines={1}>
          {x.title}
        </Txt>
        {x.line ? (
          <Txt style={{ fontSize: 14.5, color: SOFT }} numberOfLines={1}>
            {x.line}
          </Txt>
        ) : null}
      </View>
    </View>
  );
}

/** Before the first scan: your hunter, and one thing to do. */
function FirstDay({ h, pins, near }: { h: HomeFeed; pins: Pin[]; near: Near }) {
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const uid = useUserId();
  const wardrobe = useLoad(() => (uid ? getWardrobe(uid).catch(() => null) : Promise.resolve(null)), [uid]);
  const w = wardrobe.data;
  const look = w ? (w.look ?? defaultLook(w)) : null;
  const tall = Math.min(400, height * 0.45);
  const at = near.at;
  const count = at ? pins.filter((p) => p.partner && metres(at, p) <= TEN_MILES * 2).length : 0;
  const where = near.here || !near.town ? "near you" : `near ${near.town}`;
  const find = () => router.navigate(near.town && !near.here ? { pathname: "/map", params: { town: near.town } } : "/map");
  return (
    <View style={{ flex: 1 }}>
      <View style={{ height: insets.top + 14 + tall, alignItems: "center", justifyContent: "flex-end", overflow: "hidden" }}>
        <Halo width={tall * 1.5} height={tall * 1.35} style={{ top: insets.top - tall * 0.1 }} />
        {w && look ? (
          <Animated.View entering={fade(0, 700)} accessible accessibilityLabel="Your hunter">
            <Character wardrobe={w} look={look} width={tall / CHAR_RATIO} />
          </Animated.View>
        ) : null}
        <LinearGradient pointerEvents="none" colors={["rgba(5,4,4,0)", colors.black]} style={s.ground} />
        <View pointerEvents="box-none" style={{ position: "absolute", top: insets.top + 10, left: 16, right: 16, flexDirection: "row", justifyContent: "space-between" }}>
          <GlassButton label="Calendar" onPress={() => router.navigate("/calendar")}>
            <CalendarIcon color={colors.white} />
          </GlassButton>
          <Tools unread={h.unread} bellOnly />
        </View>
      </View>
      <View style={{ paddingHorizontal: 16, marginTop: -18, gap: 12 }}>
        <View style={{ gap: 6, marginBottom: 10 }}>
          <Txt v="display" style={{ fontSize: 31, lineHeight: 35, textAlign: "center" }} accessibilityRole="header">
            Bag your first club
          </Txt>
          <Txt style={{ textAlign: "center", color: SOFT }}>
            {noWidow(count > 1 ? `${cap(inWords(count))} partner clubs ${where} are waiting` : count === 1 ? `One partner club ${where} is waiting` : "Play at a partner club, then scan in at the desk")}
          </Txt>
        </View>
        <SavedScanRow />
        <Button label={count ? "Find a club near you" : "Find a club"} onPress={find} style={{ height: 52, borderRadius: 26 }} />
        {h.crew ? (
          <OpenRow front={<Faces people={h.crew.members} size={36} ring={colors.card} max={3} />} title={h.crew.name} line={h.crew.members.length === 1 ? "Just you so far" : `${cap(inWords(h.crew.members.length))} hunters, one crew`} onPress={() => router.navigate("/crew")} />
        ) : (
          <StartCrew />
        )}
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  title: { flex: 1, letterSpacing: -0.9 },
  dot: { position: "absolute", top: 12, right: 13, width: 9, height: 9, borderRadius: 5, backgroundColor: colors.orangeHot },
  over: { fontFamily: fonts.bodySemi, fontSize: 15, lineHeight: 20 },
  club: { fontSize: 28, lineHeight: 32, marginTop: 2, marginBottom: 8 },
  strip: { flexDirection: "row", alignItems: "center", gap: 11, marginTop: 12, borderRadius: 22, paddingVertical: 8, paddingLeft: 8, paddingRight: 12, backgroundColor: "rgba(5,4,4,0.62)" },
  icon: { width: 44, height: 44, borderRadius: 22, backgroundColor: "#2A211E", alignItems: "center", justifyContent: "center" },
  wait: { borderRadius: 30, backgroundColor: colors.card },
  ground: { position: "absolute", left: 0, right: 0, bottom: 0, height: 110 },
});
