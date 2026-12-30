import { LinearGradient } from "expo-linear-gradient";
import { router, useFocusEffect, type Href } from "expo-router";
import { useCallback, useRef, useState } from "react";
import { Pressable, RefreshControl, ScrollView, StyleSheet, View } from "react-native";
import Animated from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useUserId } from "@/lib/auth";
import { defaultLook, getWardrobe } from "@/lib/character";
import { getCompete, type Compete, type Match, type SeasonCard } from "@/lib/compete";
import { place, plural, seasonGap } from "@/lib/compete-words";
import { useLoad } from "@/lib/data";
import { openTab } from "@/lib/nav";
import { londonToday } from "@/lib/streak";
import { inWords } from "@/lib/visit";
import { colors, fonts, TAB_SPACE } from "@/theme";
import { CHAR_RATIO, Character } from "@/ui/Character";
import { ChevronRight } from "@/ui/club";
import { CrewBadge } from "@/ui/CrewBadge";
import { CoinPill, MatchRow } from "@/ui/compete";
import { TrophyIcon } from "@/ui/icons";
import { Button, ErrorNote, Loading, Txt, tap } from "@/ui/kit";
import { Heat } from "@/ui/light";
import { cascade, rise } from "@/ui/motion";
import { Hot } from "@/ui/Page";
import { Faces, SAND, SOFT } from "@/ui/plan";
import { SampleFaces } from "@/ui/samples";
import { noWidow } from "@/ui/quest";

const TALL = 332;

/** Everything you're competing in: the Season, your Crew, its Rivals and your matches. */
export default function CompeteScreen() {
  const insets = useSafeAreaInsets();
  const uid = useUserId();
  const load = useLoad(() => (uid ? getCompete() : Promise.resolve(null)), [uid]);
  const wardrobe = useLoad(() => (uid ? getWardrobe(uid).catch(() => null) : Promise.resolve(null)), [uid]);
  const [pulled, setPulled] = useState(false);
  if (pulled && !load.loading) setPulled(false);
  const c = load.data;
  // The first visit explains Seasons, and a finished Season shows how you did. Each opens by itself once.
  const first = c && !c.intro_seen ? "/season-intro" : c?.ending ? "/season-won" : null;
  const shown = useRef<string | null>(null);
  useFocusEffect(
    useCallback(() => {
      if (!first || shown.current === first) return;
      shown.current = first;
      router.push(first);
    }, [first]),
  );
  const w = wardrobe.data;
  const look = w ? (w.look ?? defaultLook(w)) : null;

  return (
    <View style={{ flex: 1, backgroundColor: colors.black }}>
      <ScrollView
        contentContainerStyle={{ paddingBottom: TAB_SPACE + insets.bottom + 24 }}
        refreshControl={
          <RefreshControl
            refreshing={pulled}
            onRefresh={() => {
              setPulled(true);
              load.reload();
            }}
            tintColor={colors.white}
            progressViewOffset={insets.top}
          />
        }
      >
        <Heat height={insets.top + 540} at={0.24} />
        <View style={{ paddingTop: insets.top + 10, paddingHorizontal: 16 }}>
          <View pointerEvents="none" style={[s.hunter, { top: insets.top + 64 }]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
            {w && look ? <Character wardrobe={w} look={look} width={TALL / CHAR_RATIO} /> : null}
          </View>
          <View style={{ flexDirection: "row", alignItems: "center", minHeight: 48 }}>
            <Txt v="display" style={{ flex: 1, fontSize: 28, lineHeight: 33 }} accessibilityRole="header">
              Compete
            </Txt>
            <CoinPill coins={c?.coins} />
          </View>
          <View style={{ height: 282, paddingTop: 16 }}>{c ? c.season ? <Season x={c.season} /> : <Standing c={c} /> : null}</View>
          {/* The hunter's feet sink into the dark behind the first card. */}
          <LinearGradient pointerEvents="none" colors={["rgba(20,6,3,0)", "rgba(12,5,4,0.92)", "rgba(12,5,4,0.92)", "rgba(12,5,4,0)"]} locations={[0, 0.15, 0.45, 1]} style={[s.foot, { top: insets.top + 294 }]} />
          {c ? <Rest c={c} /> : load.error ? <ErrorNote message={load.error} onRetry={load.reload} /> : <Loading />}
        </View>
      </ScrollView>
    </View>
  );
}

function Season({ x }: { x: SeasonCard }) {
  const started = x.points > 0;
  const gap = seasonGap(x);
  return (
    <View style={{ width: "62%" }}>
      {started && x.rank ? (
        <>
          <Txt style={s.big} accessibilityRole="header">
            {place(x.rank)}
          </Txt>
          <Txt style={s.where} numberOfLines={2}>{`in ${x.area ?? "the app"}`}</Txt>
        </>
      ) : (
        <>
          <Txt v="display" style={{ fontSize: 33, lineHeight: 39, marginTop: 8 }} numberOfLines={1} adjustsFontSizeToFit accessibilityRole="header">
            {started ? plural(x.points, "point") : "New Season"}
          </Txt>
          <Txt style={[s.where, { marginTop: 6 }]}>{started ? "this Season" : "Bag a club to join in"}</Txt>
        </>
      )}
      <Txt style={s.line}>{!started ? "A new club is worth\nfive points" : x.rank ? `${plural(x.points, "Season point")}${gap ? `,\n${gap}` : ""}` : "Private players\nstay off the table"}</Txt>
      <Pressable
        onPress={() => {
          tap();
          if (started) router.push("/season");
          else router.navigate("/map");
        }}
        accessibilityRole="button"
        style={({ pressed }) => [s.pill, { transform: [{ scale: pressed ? 0.96 : 1 }] }]}
      >
        <Txt style={{ fontFamily: fonts.bodySemi, color: colors.black }}>{started ? "See the table" : "Find a club"}</Txt>
      </Pressable>
    </View>
  );
}

/** Until the first Season starts, the top of the page is your place in your own Crew. */
function Standing({ c }: { c: Compete }) {
  const b = c.board;
  const placed = !!b?.played && !!b.rank;
  const line = !c.crew ? "Your Crew against\neveryone else" : !placed ? "A win is worth\nthree points" : b.level ? "All level" : b.lead != null ? `${plural(b.lead, "point")} ahead` : `${plural(b.behind ?? 0, "point")} behind`;
  return (
    <View style={{ width: "62%" }}>
      {placed ? (
        <>
          <Txt style={s.big} accessibilityRole="header">
            {place(b.rank!)}
          </Txt>
          <Txt style={s.where} numberOfLines={2}>{`in ${c.crew!.name}`}</Txt>
        </>
      ) : (
        <Txt v="display" style={{ fontSize: 33, lineHeight: 39, marginTop: 8 }} accessibilityRole="header">
          {c.crew ? "Play your\nCrew" : "Better in\na Crew"}
        </Txt>
      )}
      <Txt style={s.line}>{line}</Txt>
      {c.crew ? (
        <Pressable
          onPress={() => {
            tap();
            router.push("/crew-table");
          }}
          accessibilityRole="button"
          style={({ pressed }) => [s.pill, { transform: [{ scale: pressed ? 0.96 : 1 }] }]}
        >
          <Txt style={{ fontFamily: fonts.bodySemi, color: colors.black }}>See the table</Txt>
        </Pressable>
      ) : null}
    </View>
  );
}

function Rest({ c }: { c: Compete }) {
  const today = londonToday();
  const m = c.matches;
  const list: Match[] = [...m.to_confirm, ...m.to_pick, ...m.to_answer, ...m.to_score, ...m.coming, ...m.waiting].slice(0, 6);
  return (
    <View style={{ gap: 12 }}>
      {c.crew ? (
        <Animated.View entering={rise(cascade(0))}>
          <CrewCard c={c} />
        </Animated.View>
      ) : (
        <NoCrew c={c} />
      )}
      {c.league ? (
        <Animated.View entering={rise(cascade(1))}>
          <LeagueRow l={c.league} />
        </Animated.View>
      ) : null}
      {list.map((x, i) => (
        <Animated.View key={x.id} entering={rise(cascade(i + 2))}>
          <MatchRow m={x} today={today} />
        </Animated.View>
      ))}
      {c.crew ? <Button label="Start a Crew Match" onPress={() => router.push("/start-match")} style={{ borderRadius: 28, marginTop: 4 }} /> : null}
    </View>
  );
}

function CrewCard({ c }: { c: Compete }) {
  const crew = c.crew!;
  const b = c.board;
  const table: [string, string] = !b?.played || !b.rank ? ["New", "Play each other"] : [place(b.rank), b.level ? "All level" : b.lead != null ? `${plural(b.lead, "point")} ahead` : `${plural(b.behind ?? 0, "point")} behind`];
  const n = c.rivals?.count ?? 0;
  const up = c.rivals?.ahead ?? 0;
  const rivals: [string, string] = !n ? ["None", "Challenge a Crew"] : [plural(n, "Crew"), up === n ? (n === 1 ? "You’re ahead" : "Ahead of them all") : up ? `Ahead of ${inWords(up)}` : "Catch them up"];
  return (
    <View style={s.crew}>
      <Pressable
        onPress={() => {
          tap();
          openTab("/crew");
        }}
        accessibilityRole="button"
        accessibilityLabel={`${crew.name}. Crew Level ${crew.level}`}
        accessibilityHint="Opens your Crew"
        style={({ pressed }) => [s.crewTop, { opacity: pressed ? 0.8 : 1 }]}
      >
        <Faces people={crew.people} size={38} ring="#160C09" max={3} />
        <View style={{ flex: 1 }}>
          <Txt style={{ fontFamily: fonts.bodySemi, fontSize: 16.5 }} numberOfLines={1}>
            {crew.name}
          </Txt>
          <Txt style={{ fontSize: 14.5, color: SAND }}>{`Crew Level ${crew.level}`}</Txt>
        </View>
        <CrewBadge level={crew.level} initials={crew.initials} size={42} small />
        <ChevronRight color={SAND} />
      </Pressable>
      <View style={{ flexDirection: "row", gap: 8 }}>
        <Tile label="Crew" value={table[0]} line={table[1]} to="/crew-table" />
        <Tile label="Rivals" value={rivals[0]} line={rivals[1]} to={n ? { pathname: "/crew-table", params: { show: "rivals" } } : "/challenge"} />
      </View>
    </View>
  );
}

function Tile({ label, value, line, to }: { label: string; value: string; line: string; to: Href }) {
  return (
    <Pressable
      onPress={() => {
        tap();
        router.push(to);
      }}
      accessibilityRole="button"
      accessibilityLabel={`${label}. ${value}. ${line}`}
      style={({ pressed }) => [s.tile, { transform: [{ scale: pressed ? 0.97 : 1 }] }]}
    >
      <Txt style={{ fontSize: 14.5, color: SAND }}>{label}</Txt>
      <Txt style={{ fontFamily: fonts.display, fontSize: 27, lineHeight: 32, letterSpacing: -1 }} numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </Txt>
      <Txt style={{ fontSize: 14 }} numberOfLines={1}>
        {line}
      </Txt>
    </Pressable>
  );
}

function LeagueRow({ l }: { l: NonNullable<Compete["league"]> }) {
  const line = l.status === "open" ? (l.in ? `${l.entered} of ${l.need} Crews are in` : "Enter your Crew") : l.in && l.rank ? `Your Crew is ${place(l.rank)} of ${inWords(l.entered)}` : l.status === "done" ? "It’s finished" : "It’s on now";
  return (
    <Pressable
      onPress={() => {
        tap();
        router.push("/league");
      }}
      accessibilityRole="button"
      accessibilityLabel={`${l.city} City League. ${line}`}
      style={({ pressed }) => ({ transform: [{ scale: pressed ? 0.985 : 1 }] })}
    >
      <Hot style={{ borderRadius: 26, flexDirection: "row", alignItems: "center", gap: 14, minHeight: 76, paddingHorizontal: 18, paddingVertical: 10 }}>
        <TrophyIcon color={colors.white} size={24} />
        <View style={{ flex: 1 }}>
          <Txt style={{ fontFamily: fonts.bodySemi, fontSize: 16.5 }} numberOfLines={1}>{`${l.city} City League`}</Txt>
          <Txt style={{ fontSize: 14.5, color: "#FFE3D2" }}>{line}</Txt>
        </View>
        {l.in && l.pts != null ? <Txt style={{ fontFamily: fonts.bodySemi, fontSize: 22 }}>{l.pts}</Txt> : <ChevronRight color={colors.white} />}
      </Hot>
    </Pressable>
  );
}

function NoCrew({ c }: { c: Compete }) {
  const asked = c.crew_invites > 0;
  const title = !c.allowed ? "Crews come with Hunter Pro" : asked ? "A Crew wants you in" : "Start your own Crew";
  const line = !c.allowed ? "Start a Crew and take on others." : asked ? "See who’s asking." : "Play your Crew mates and take on other Crews.";
  return (
    <View style={{ gap: 28 }}>
      <View style={[s.crew, { alignItems: "center", paddingTop: 24, paddingHorizontal: 18, paddingBottom: 18, marginTop: 16 }]}>
        <SampleFaces ring="#160C09" />
        <Txt v="title" style={{ textAlign: "center", marginTop: 14 }}>
          {title}
        </Txt>
        <Txt style={{ color: SOFT, fontSize: 15, textAlign: "center", marginTop: 4, marginBottom: 18 }}>{noWidow(line)}</Txt>
        <Button label={!c.allowed ? "See Hunter Pro" : asked ? "See the invite" : "Start a Crew"} onPress={() => (!c.allowed ? router.push("/crew-pro") : asked ? openTab("/crew") : router.push("/crew-name"))} style={{ borderRadius: 28, alignSelf: "stretch" }} />
      </View>
      {c.allowed && !asked ? <Txt style={{ textAlign: "center", fontSize: 15, color: SAND }}>Got an invite? Open the link to join.</Txt> : null}
    </View>
  );
}

const s = StyleSheet.create({
  hunter: { position: "absolute", right: -6 },
  foot: { position: "absolute", left: 0, right: 0, height: 330 },
  big: { fontFamily: fonts.display, fontSize: 76, lineHeight: 82, letterSpacing: -4 },
  where: { fontFamily: fonts.display, fontSize: 20, lineHeight: 25, letterSpacing: -0.4 },
  line: { fontSize: 15, lineHeight: 20, marginTop: 3 },
  pill: { alignSelf: "flex-start", height: 48, borderRadius: 24, paddingHorizontal: 20, justifyContent: "center", backgroundColor: colors.white, marginTop: 16 },
  crew: { zIndex: 2, borderRadius: 28, padding: 10, backgroundColor: "#160C09" },
  crewTop: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 56, paddingLeft: 8, paddingRight: 6, marginBottom: 8 },
  tile: { flex: 1, minHeight: 94, borderRadius: 20, paddingHorizontal: 15, paddingVertical: 11, justifyContent: "center", backgroundColor: "#241A17" },
});
