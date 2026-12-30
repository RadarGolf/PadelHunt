import * as Clipboard from "expo-clipboard";
import { router } from "expo-router";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Image, Pressable, StyleSheet, useWindowDimensions, View } from "react-native";
import Animated, {
  useAnimatedProps,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withTiming,
  type SharedValue,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Path } from "react-native-svg";
import { useAuth } from "@/lib/auth";
import { avatarUri } from "@/lib/character";
import { getCrewLevel } from "@/lib/compete";
import { getCrownBoard, getFigures, getPlayer, getProfile, getQuests, isWaiting, monthName, questShare, timeLeft, useLoad, type PlayerSummary, type Quest } from "@/lib/data";
import { enablePush } from "@/lib/push";
import { describeScan, eventOf, matchOf, revealBeats, type ScanEvent, type RevealBeat, type ScanCrew, seasonCoinLine, seasonMove, seasonTitle, type ScanMatch, type ScanMessage, type ScanPrize, type ScanResult, type ScanSeason } from "@/lib/scan-result";
import { takeReveal } from "@/lib/scanflow";
import { coinLine, nth, nthWord, tierAt } from "@/lib/visit";
import { openTab } from "@/lib/nav";
import { RAISE, fitRow } from "@/lib/lineup";
import { callOf, cap, crewLeft } from "@/lib/plan-words";
import { colors, fonts } from "@/theme";
import { MetalCoin, QuestCoin, initialsOf } from "@/ui/coin";
import { Fade } from "@/ui/fx";
import { Flood, INK, type FloodLevel } from "@/ui/flood";
import { RankRow, WinTitle } from "@/ui/compete";
import { ChevronLeft, CrownIcon, ShareIcon, TrophyIcon } from "@/ui/icons";
import { Button, Txt, tap } from "@/ui/kit";
import { Ember, Heat } from "@/ui/light";
import { EASE, Sheen, fade, rise } from "@/ui/motion";
import { Hot } from "@/ui/Page";
import { CrewCoin, HotBar, LineUp } from "@/ui/plan";
import { QuestCard, noWidow } from "@/ui/quest";
import { SharePreview, type Moment } from "@/ui/SharePicture";
import { ScanTrouble } from "@/ui/ScanTrouble";
import { Ticket } from "@/ui/Ticket";

/** The live quest closest to done that this scan didn't finish: what to chase next. */
export function nextUp(quests: Quest[]): Quest | null {
  const open = quests.filter((q) => !q.completedAt && !isWaiting(q) && (q.goal ?? q.target) > 0);
  if (!open.length) return null;
  return [...open].sort((a, b) => questShare(b) - questShare(a) || (a.goal ?? a.target) - (b.goal ?? b.target))[0]!;
}

type Win = Extract<ScanResult, { result: "collected" | "visited" }>;

export default function RevealScreen() {
  const [reveal] = useState(() => takeReveal());
  const r = reveal?.result;
  const msg = useMemo(() => (r ? describeScan(r) : null), [r]);
  const done = () => openTab("/home");
  const event = r ? eventOf(r) : null;
  const match = r ? matchOf(r) : null;
  const [seen, setSeen] = useState(0);
  // Back at a club that won nothing else, these pages say it all.
  const more = !!r && !!msg && (r.result === "collected" || r.result === "visited") && revealBeats(msg).length + (r.result === "collected" ? 1 : 0) > 1;
  if (match && r && seen < 1 && "club" in r) return <MatchIn m={match} club={r.club ?? ""} slug={reveal?.slug ?? ""} fresh={r.result === "collected"} more={more || !!event} onDone={more || event ? () => setSeen(1) : done} />;
  if (event && r && msg && seen < 2) {
    return <EventIn slug={reveal?.slug ?? ""} e={event} fresh={r.result === "collected"} more={more} onDone={more ? () => setSeen(2) : done} />;
  }
  if (reveal && r && msg && (r.result === "collected" || r.result === "visited")) return <WinReveal r={r as Win} msg={msg} slug={reveal.slug} visits={reveal.visits} done={done} />;
  // A stand opened from the phone's own camera, so there's no scanner behind the panel.
  return (
    <View style={s.fill}>
      <Ember strength={0.6} />
      {msg ? (
        <ScanTrouble msg={msg} onRetry={() => router.replace("/scan")} onLeave={done} />
      ) : (
        <View style={{ flex: 1, justifyContent: "center", padding: 20 }}>
          <Button label="Back to the map" onPress={done} />
        </View>
      )}
    </View>
  );
}

/* ---------- the coins you win: big, then up into the row at the top, then onto the last page ---------- */

type Place = { x: number; y: number; scale: number; opacity: number };

function WonCoin({ size, at, scroll, first, children }: { size: number; at: Place; scroll: SharedValue<number>; first: boolean; children: ReactNode }) {
  const reduce = useReducedMotion();
  const x = useSharedValue(at.x);
  const y = useSharedValue(first && !reduce ? at.y + 90 : at.y);
  const scale = useSharedValue(first && !reduce ? 0.5 : at.scale);
  const opacity = useSharedValue(first && !reduce ? 0 : at.opacity);
  useEffect(() => {
    const t = { duration: reduce ? 0 : 800, easing: EASE };
    x.set(withTiming(at.x, t));
    y.set(withTiming(at.y, t));
    scale.set(withTiming(at.scale, t));
    opacity.set(withTiming(at.opacity, { duration: reduce ? 0 : 420 }));
  }, [at.x, at.y, at.scale, at.opacity, reduce, x, y, scale, opacity]);
  const style = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [{ translateX: x.value - size / 2 }, { translateY: y.value - size / 2 - scroll.value }, { scale: scale.value }],
  }));
  return <Animated.View pointerEvents="none" style={[{ position: "absolute", left: 0, top: 0, width: size, height: size }, style]}>{children}</Animated.View>;
}

/* ---------- visits here, as five strokes around the coin ---------- */

const RING = 290;
const ARC = 134 * ((58 * Math.PI) / 180);
const arc = (i: number) => {
  const p = (deg: number) => `${(145 + 134 * Math.cos((deg * Math.PI) / 180)).toFixed(1)} ${(145 + 134 * Math.sin((deg * Math.PI) / 180)).toFixed(1)}`;
  return `M${p(-90 + i * 72 + 7)}A134 134 0 0 1 ${p(-90 + (i + 1) * 72 - 7)}`;
};
const DrawnPath = Animated.createAnimatedComponent(Path);

function VisitRing({ visits, size }: { visits: number; size: number }) {
  const reduce = useReducedMotion();
  const v = useSharedValue(reduce ? 1 : 0);
  useEffect(() => {
    if (!reduce) v.set(withDelay(500, withTiming(1, { duration: 1000, easing: EASE })));
  }, [reduce, v]);
  const props = useAnimatedProps(() => ({ strokeDashoffset: ARC * (1 - v.value) }));
  const on = Math.min(visits, 5);
  return (
    <Svg width={size} height={size} viewBox={`0 0 ${RING} ${RING}`} fill="none" strokeWidth={10} strokeLinecap="round">
      {[0, 1, 2, 3, 4].map((i) => (
        <Path key={i} d={arc(i)} stroke={i < on - 1 || (i < on && visits > 5) ? colors.white : "rgba(255,255,255,0.16)"} />
      ))}
      {visits <= 5 ? <DrawnPath d={arc(on - 1)} stroke="#FF9347" strokeDasharray={[ARC, ARC]} animatedProps={props} /> : null}
    </Svg>
  );
}

/* ---------- the win ---------- */

/** The metal fills this much of a coin's picture; the rest is its shadow. */
const COIN_FACE = 0.8;

/** How high the light climbs for each kind of win. */
const LEVEL: Record<RevealBeat["kind"], FloodLevel> = { club: 1, quest: 2, step: 2, xp: 3, prize: 3, crew: 3, season: 3, summary: 0 };

/**
 * A win, one page at a time (design overhaul, Sam 22 Dec): the club's coin, each quest coin, the level,
 * each prize, then everything together. The light climbs with every win. Tap anywhere to go on.
 */
function WinReveal({ r, msg, slug, visits, done }: { r: Win; msg: ScanMessage; slug: string; visits: number | null; done: () => void }) {
  const insets = useSafeAreaInsets();
  const { width: W, height: H } = useWindowDimensions();
  const reduce = useReducedMotion();
  const { session } = useAuth();
  const uid = session?.user.id;
  const beats = useMemo(() => revealBeats(msg), [msg]);
  const [at, setAt] = useState(0);
  const beat = beats[at]!;
  const back = r.result === "visited";
  const only = beats.length === 1;
  const player = useLoad(() => (uid ? getPlayer(uid) : Promise.resolve(null)), [uid]);
  const crown = useLoad(() => getCrownBoard(slug, 3).catch(() => null), [slug]);

  // The coin arrives first; nothing can be tapped past until it has landed.
  const [landed, setLanded] = useState(!!reduce);
  useEffect(() => {
    const t = setTimeout(() => {
      setLanded(true);
      tap("success");
    }, reduce ? 0 : 620);
    return () => clearTimeout(t);
  }, [reduce]);
  useEffect(() => {
    if (at > 0) tap(beat.kind === "summary" ? "light" : "medium");
    // A good moment to ask for notifications: they've just won something worth hearing about.
    if (beat.kind === "summary") enablePush("first-time").catch(() => {});
  }, [at, beat.kind]);

  const next = () => {
    if (landed) setAt((n) => Math.min(n + 1, beats.length - 1));
  };

  /* What this page's picture says. The last page shares the crew's one if they were here too, or else the club's. */
  const [sharing, setSharing] = useState<Moment | null>(null);
  const clubMoment: Moment = { kind: "club", club: r.club, slug, visits: back ? visits : 1, clubs: back ? null : r.collection_count };
  const crewMoment: Moment | null = msg.crew?.together.length ? { kind: "crew", crew: msg.crew.name, club: r.club, slug, visits: back ? visits : 1, others: msg.crew.together } : null;
  const moment: Moment | null =
    beat.kind === "club"
      ? clubMoment
      : beat.kind === "quest"
        ? { kind: "quest", slug: beat.quest.slug ?? "", title: beat.quest.title, metal: "gold" }
        : beat.kind === "step"
          ? { kind: "quest", slug: beat.step.slug ?? "", title: beat.step.title, metal: beat.step.tier, tier: beat.step.tier }
          : beat.kind === "xp"
            ? beat.level
              ? { kind: "level", level: beat.level, clubs: r.collection_count }
              : null
            : beat.kind === "crew"
              ? crewMoment
              : beat.kind === "summary"
                ? (crewMoment ?? clubMoment)
                : null;

  /* Where every coin sits on this page. */
  const big = Math.min(270, H * 0.31);
  const heroY = insets.top + Math.max(76, H * 0.12) + big / 2;
  const coinBeats = beats.map((b, i) => ({ b, i })).filter(({ b }) => b.kind === "club" || b.kind === "quest" || b.kind === "step");
  const past = coinBeats.filter(({ i }) => i < at).length;
  const tray = Math.min(54, (W - 180) / Math.max(1, coinBeats.length));
  const last = beat.kind === "summary";
  const rowGap = Math.min(coinBeats.length > 2 ? 104 : 116, (W - 40) / coinBeats.length);
  const rowSize = Math.min(104, rowGap - 8);
  const rowY = insets.top + 74;
  const place = (n: number, i: number): Place => {
    if (last) return { x: W / 2 + (n - (coinBeats.length - 1) / 2) * rowGap, y: rowY, scale: rowSize / big, opacity: 1 };
    if (i === at) return { x: W / 2, y: heroY, scale: 1, opacity: 1 };
    if (i > at) return { x: W / 2, y: heroY + 60, scale: 0.7, opacity: 0 };
    return { x: W / 2 + (n - (past - 1) / 2) * tray, y: insets.top + 30, scale: Math.min(46, tray - 6) / big, opacity: 1 };
  };
  const scroll = useSharedValue(0);
  const onScroll = useAnimatedScrollHandler((e) => {
    scroll.value = e.contentOffset.y;
  });

  const words = heroY + big / 2 + Math.min(52, H * 0.06);
  const clubSize = back ? big * 0.78 : big;

  return (
    <View style={s.fill}>
      <Flood level={only ? 0.5 : LEVEL[beat.kind]} />
      {last ? (
        <Animated.View entering={fade(0, 500)} style={[StyleSheet.absoluteFill, { backgroundColor: colors.black }]} pointerEvents="none">
          <Ember />
        </Animated.View>
      ) : null}

      {last ? (
        <Animated.ScrollView
          onScroll={onScroll}
          scrollEventThrottle={16}
          contentContainerStyle={{ paddingTop: rowY + rowSize / 2 + 18, paddingBottom: insets.bottom + 120, paddingHorizontal: 16 }}
        >
          <Summary r={r} msg={msg} slug={slug} player={player.data ?? null} rank={crown.data?.me?.rank ?? null} />
        </Animated.ScrollView>
      ) : null}

      {coinBeats.map(({ b, i }, n) => (
        <WonCoin key={i} size={big} at={place(n, i)} scroll={scroll} first={i === 0}>
          {b.kind === "club" ? (
            <View style={{ width: big, height: big, alignItems: "center", justifyContent: "center" }}>
              <MetalCoin size={clubSize} tier={back ? tierAt(visits ?? 1) : "bronze"} initials={initialsOf(r.club)} club={slug} />
              {landed ? <Sheen size={clubSize * COIN_FACE} delay={80} duration={1100} /> : null}
            </View>
          ) : b.kind === "quest" ? (
            <QuestCoin slug={b.quest.slug ?? ""} size={big} label="✓" metal="gold" />
          ) : b.kind === "step" ? (
            <QuestCoin slug={b.step.slug ?? ""} size={big} label="✓" metal={b.step.tier} />
          ) : null}
        </WonCoin>
      ))}

      {back && visits && beat.kind === "club" ? (
        <View pointerEvents="none" style={{ position: "absolute", left: W / 2 - (big * 1.08) / 2, top: heroY - (big * 1.08) / 2 }}>
          <VisitRing visits={visits} size={big * 1.08} />
        </View>
      ) : null}

      {last ? null : (
        <Pressable style={StyleSheet.absoluteFill} disabled={only} onPress={next} accessible={!only} accessibilityRole="button" accessibilityLabel="Go on">
          {beat.kind === "club" && landed ? (
            <Animated.View entering={rise(120, 600)} style={[s.words, { top: words }]}>
              {back ? (
                <Visit visits={visits} club={r.club} xp={msg.xp ?? 0} rank={crown.data?.me?.rank ?? null} month={crown.data?.month ?? null} />
              ) : (
                <>
                  <Txt v="win" style={s.win} accessibilityRole="header">Bagged</Txt>
                  <Txt v="display" style={s.centre}>{noWidow(r.club)}</Txt>
                  <Txt style={s.line}>{r.collection_count === 1 ? "Your first club" : `Your ${nthWord(r.collection_count).toLowerCase()} club`}</Txt>
                </>
              )}
              {r.flagged ? <Txt style={[s.line, { fontSize: 15 }]}>{noWidow("You got here very fast, so we'll double-check this one.")}</Txt> : null}
            </Animated.View>
          ) : null}
          {beat.kind === "quest" || beat.kind === "step" ? (
            <Animated.View key={at} entering={rise(220, 700)} style={[s.words, { top: words }]}>
              <Txt v="win" style={[s.win, { fontSize: 31, lineHeight: 40 }]} numberOfLines={2} adjustsFontSizeToFit accessibilityRole="header">
                {noWidow(beat.kind === "quest" ? beat.quest.title : beat.step.title)}
              </Txt>
              <Txt style={[s.line, { marginTop: 12 }]}>{beat.kind === "quest" ? "Quest complete" : `You’ve reached ${cap(beat.step.tier)}`}</Txt>
            </Animated.View>
          ) : null}
          {beat.kind === "xp" ? <Level key={at} xp={beat.xp} level={beat.level} coins={beat.coins} player={player.data ?? null} top={insets.top + H * 0.14} /> : null}
          {beat.kind === "crew" ? <Together key={at} crew={beat.crew} club={r.club} /> : null}
          {beat.kind === "season" ? <SeasonIn key={at} x={beat.season} /> : null}
          {beat.kind === "prize" ? <Prize key={at} prize={beat.prize} top={insets.top + H * 0.17} /> : null}
        </Pressable>
      )}

      {!last && !only && landed ? (
        <>
          {moment ? (
            <Animated.View key={`share${at}`} entering={fade(400)} style={[s.actions, { bottom: insets.bottom + 62 }]}>
              <Button label="Share this" icon={<ShareIcon color={colors.black} />} onPress={() => setSharing(moment)} />
            </Animated.View>
          ) : null}
          <Animated.View entering={fade(400)} pointerEvents="none" style={[s.foot, { bottom: insets.bottom + 26 }]}>
            <Txt style={{ fontFamily: fonts.bodySemi, color: INK }}>Tap to go on</Txt>
          </Animated.View>
          <Pressable onPress={() => setAt(beats.length - 1)} accessibilityRole="button" accessibilityLabel="Skip to the end" style={[s.skip, { top: insets.top + 8 }]}>
            <Txt style={{ fontFamily: fonts.bodySemi }}>Skip</Txt>
          </Pressable>
        </>
      ) : null}

      {only && landed ? (
        <Animated.View entering={fade(500)} style={[s.actions, { bottom: insets.bottom + 20, gap: 10 }]}>
          <View style={{ flexDirection: "row", gap: 10 }}>
            <Button label="Share it" style={{ flex: 1 }} onPress={() => setSharing(moment)} />
            <Button kind="secondary" label="Done" style={{ flex: 1, backgroundColor: "rgba(20,5,0,0.6)" }} onPress={done} />
          </View>
          <Button kind="secondary" label={`Open ${r.club}`} style={{ backgroundColor: "rgba(20,5,0,0.6)" }} onPress={() => router.replace({ pathname: "/club/[slug]", params: { slug } })} />
        </Animated.View>
      ) : null}
      {last ? (
        <Animated.View entering={fade(200)} style={[s.actions, s.pair, { left: 0, right: 0, bottom: 0, paddingTop: 34, paddingHorizontal: 16, paddingBottom: insets.bottom + 20 }]}>
          <Fade colour={colors.black} />
          <Button
            label="Share it"
            style={{ flex: 1 }}
            onPress={() => setSharing(moment)}
          />
          <Button kind="secondary" label="Done" style={{ flex: 1 }} onPress={done} />
        </Animated.View>
      ) : null}
      {sharing ? <SharePreview moment={sharing} onClose={() => setSharing(null)} /> : null}
    </View>
  );
}

/** Going back: which visit this is and what it did. */
function Visit({ visits, club, xp, rank, month }: { visits: number | null; club: string; xp: number; rank: number | null; month: string | null }) {
  const line = visits ? coinLine(visits) : null;
  const race = rank && month ? `you're ${nth(rank)} for the ${monthName(month)} Crown` : null;
  return (
    <>
      <Txt v="display" style={[s.centre, { fontSize: 38, lineHeight: 43 }]} accessibilityRole="header">{visits ? `${nthWord(visits)} visit` : "Welcome back"}</Txt>
      <Txt style={s.line}>{line ?? noWidow(club)}</Txt>
      {xp || race ? (
        <Txt style={[s.line, { fontFamily: fonts.bodySemi, marginTop: 20 }]}>
          {xp && race ? `+${xp} XP, and ${race.replace(" for ", "\nfor ")}` : xp ? `+${xp} XP` : race!.replace("you're", "You're")}
        </Txt>
      ) : null}
    </>
  );
}

/** "You're in": your Hunter, what you're here for, and what the scan did for it. */
function YoureIn({ place, title, children, done, onDone }: { place: string; title: string; children: ReactNode; done: string; onDone: () => void }) {
  const insets = useSafeAreaInsets();
  const { height: H } = useWindowDimensions();
  const { session } = useAuth();
  const uid = session?.user.id;
  const me = useLoad(async () => {
    const handle = uid ? ((await getProfile(uid))?.handle ?? "") : "";
    return { handle, me: true, full: (await getFigures([handle])).get(handle)?.full ?? null };
  }, [uid]);
  useEffect(() => tap("success"), []);
  const tall = Math.max(170, Math.min(350, H - insets.top - insets.bottom - 500));
  return (
    <View style={s.fill}>
      <Heat height={H * 0.72} at={0.3} />
      <View style={{ flex: 1, paddingTop: insets.top + Math.max(16, H * 0.03), paddingBottom: insets.bottom + 20, paddingHorizontal: 16 }}>
        <Animated.View entering={rise(80, 700)} style={{ alignItems: "center" }}>
          <Txt style={{ fontFamily: fonts.bodySemi, textAlign: "center" }}>{place}</Txt>
          <Txt v="win" style={[s.win, { fontSize: 32, lineHeight: 42, marginTop: 8 }]} accessibilityRole="header">
            {"You\u2019re in"}
          </Txt>
        </Animated.View>
        <View style={{ flex: 1, justifyContent: "flex-end", alignItems: "center" }}>{me.data ? <LineUp people={[me.data]} height={tall} tappable={false} /> : null}</View>
        <Animated.View entering={rise(260, 700)} style={{ gap: 10 }}>
          <Txt v="display" style={[s.centre, { fontSize: 28, lineHeight: 34, marginVertical: 8 }]} numberOfLines={2}>
            {noWidow(title)}
          </Txt>
          {children}
          <Button label={done} onPress={onDone} style={{ borderRadius: 28, marginTop: 14 }} />
        </Animated.View>
      </View>
    </View>
  );
}

/** One thing the scan did, on a "You're in" page. */
function InRow({ front, title, right, line, value }: { front: ReactNode; title: string; right?: string | null; line: string; value?: number }) {
  return (
    <View style={s.crewQuest}>
      {front}
      <View style={{ flex: 1 }}>
        <View style={{ flexDirection: "row", alignItems: "baseline", gap: 10 }}>
          <Txt style={{ flex: 1, fontFamily: fonts.bodySemi, fontSize: 17 }} numberOfLines={1}>
            {title}
          </Txt>
          {right ? <Txt style={{ fontFamily: fonts.bodySemi, fontSize: 14.5 }}>{right}</Txt> : null}
        </View>
        <Txt style={{ fontSize: 14.5, color: "#EBD9CD", marginTop: 3, marginBottom: value == null ? 0 : 9 }}>{line}</Txt>
        {value == null ? null : <HotBar value={value} />}
      </View>
    </View>
  );
}

/** Scanned in at a Crew Match: it counts, and what that gave your Crew. */
function MatchIn({ m, club, slug, fresh, more, onDone }: { m: ScanMatch; club: string; slug: string; fresh: boolean; more: boolean; onDone: () => void }) {
  const level = useLoad(() => (m.level ? getCrewLevel().catch(() => null) : Promise.resolve(null)), [m.level]);
  const l = level.data;
  return (
    <YoureIn place={club} title="Your match counts" done={more ? "See what you won" : "Go and play"} onDone={onDone}>
      {m.level ? (
        <InRow
          front={
            <Hot style={{ width: 62, height: 62, borderRadius: 31, alignItems: "center", justifyContent: "center" }}>
              <TrophyIcon size={27} color={colors.white} />
            </Hot>
          }
          title={`Crew Level ${l?.level ?? m.level}`}
          right={m.crew_xp ? `${m.crew_xp} XP` : null}
          line={m.crew_xp ? "For playing another Crew" : l?.to_go ? `${l.to_go.toLocaleString("en-GB")} XP to Level ${l.level + 1}` : "Add the score when you’re done"}
          value={l ? (l.next_xp ? (l.xp - l.from) / (l.next_xp - l.from) : 1) : 0}
        />
      ) : null}
      {m.club_xp || fresh ? <InRow front={<MetalCoin size={62} tier="bronze" initials={initialsOf(club)} club={slug} />} title={m.club_xp?.new ? "New for your Crew" : fresh ? "A new club for you" : "Here together"} line={m.club_xp ? `${m.club_xp.amount} XP for your Crew` : "It’s in your collection"} /> : null}
    </YoureIn>
  );
}

/** Scanned in at a club event: you're in, and what it did for your event Quest. */
function EventIn({ e, slug, fresh, more, onDone }: { e: ScanEvent; slug: string; fresh: boolean; more: boolean; onDone: () => void }) {
  const q = e.quest;
  const left = q ? q.goal - q.progress : 0;
  return (
    <YoureIn place={[e.club, e.town].filter(Boolean).join(", ")} title={e.title} done={more ? "See what you won" : "Go and play"} onDone={onDone}>
      {q ? <InRow front={<QuestCoin slug={q.slug} size={62} label="✓" metal={q.done ? "gold" : "bronze"} />} title={q.title} right={q.done ? "Done" : `${q.progress} of ${q.goal}`} line={q.done ? "Quest complete" : left === 1 ? "One more to go" : `${left} more to go`} value={q.done ? 1 : q.goal ? q.progress / q.goal : 0} /> : null}
      <InRow front={<MetalCoin size={62} tier={tierAt(Math.max(1, e.visits))} initials={initialsOf(e.club)} club={slug} />} title={fresh ? "A new club for you" : `Your ${nthWord(e.visits).toLowerCase()} visit here`} line={e.again ? "You’d already scanned in today" : `${e.xp} XP for ${fresh ? "bagging it" : "scanning in"}`} />
    </YoureIn>
  );
}

/** What the scan did for your Season: the points, your place now, and who's either side of you. */
function SeasonIn({ x }: { x: ScanSeason }) {
  const insets = useSafeAreaInsets();
  const { height: H } = useWindowDimensions();
  const n = useCount(x.points, 500);
  const [title, line] = seasonMove(x);
  const coin = seasonCoinLine(x);
  const size = Math.min(128, H * 0.15);
  return (
    <View style={[StyleSheet.absoluteFill, { paddingTop: insets.top + 66 + H * 0.01, paddingHorizontal: 16 }]}>
      <Animated.View entering={rise(120, 700)} style={{ alignItems: "center" }} accessible accessibilityLabel={`${seasonTitle(x).join(" ")}. Plus ${x.points} Season ${x.points === 1 ? "point" : "points"}`}>
        <WinTitle lines={seasonTitle(x)} />
        <Txt style={{ fontFamily: fonts.display, fontSize: size, lineHeight: size * 1.16, letterSpacing: -size * 0.05, marginTop: 10 }} allowFontScaling={false}>{`+${n}`}</Txt>
        <Txt style={{ fontFamily: fonts.bodySemi, fontSize: 17 }}>{x.points === 1 ? "Season point" : "Season points"}</Txt>
      </Animated.View>
      <Animated.View entering={rise(420, 700)} style={{ marginTop: H * 0.04, borderRadius: 28, backgroundColor: "rgba(14,7,5,0.88)", paddingVertical: 16, paddingHorizontal: 8 }}>
        <View style={{ paddingHorizontal: 14, marginBottom: x.near ? 10 : 0 }}>
          <Txt style={{ fontFamily: fonts.bodySemi, fontSize: 17 }}>{title}</Txt>
          {line ? <Txt style={{ fontSize: 14.5, color: "#EBD9CD", marginTop: 2 }}>{line}</Txt> : null}
        </View>
        {x.near?.map((p) => (
          <RankRow key={p.handle} rank={p.rank} face={{ handle: p.handle, head: p.head_path ? avatarUri(p.head_path) : null }} name={callOf(p)} under={p.clubs === 1 ? "1 club" : `${p.clubs} clubs`} end={String(p.points)} hot={p.me} label={`${p.rank}. ${callOf(p)}. ${p.points} points`} height={62} />
        ))}
      </Animated.View>
      {coin ? <Animated.View entering={fade(600)}><Txt style={{ fontFamily: fonts.bodySemi, fontSize: 15, textAlign: "center", marginTop: 20 }}>{coin}</Txt></Animated.View> : null}
    </View>
  );
}

/** Counts a number up. */
function useCount(to: number, ms = 800) {
  const reduce = useReducedMotion();
  const [n, set] = useState(reduce ? to : 0);
  useEffect(() => {
    if (reduce) return;
    const t0 = Date.now();
    const id = setInterval(() => {
      const k = Math.min(1, (Date.now() - t0) / ms);
      set(Math.round(to * (1 - Math.pow(1 - k, 3))));
      if (k >= 1) clearInterval(id);
    }, 30);
    return () => clearInterval(id);
  }, [to, ms, reduce]);
  return n;
}

/** A new level, or the XP on its own when there isn't one. */
function Level({ xp, level, coins, player, top }: { xp: number; level: number | null; coins: number; player: PlayerSummary | null; top: number }) {
  const { width: W, height: H } = useWindowDimensions();
  const reduce = useReducedMotion();
  const count = useCount(xp);
  const text = level ? String(level) : `+${count}`;
  const digits = level ? String(level).length : `+${xp}`.length;
  // Michroma is very wide: a digit is nearly as wide as it is tall.
  const size = Math.min(H * 0.3, (W - 56) / (digits * 0.86));
  const bar = useSharedValue(0);
  const share = player?.bar ?? 0;
  useEffect(() => {
    bar.set(reduce ? share : withDelay(500, withTiming(share, { duration: 1300, easing: EASE })));
  }, [bar, reduce, share]);
  const fill = useAnimatedStyle(() => ({ width: `${bar.value * 100}%` }));
  const left = player?.nextXp != null && player.nextLevel ? `${(player.nextXp - player.xp).toLocaleString("en-GB")} XP to Level ${player.nextLevel}` : null;
  return (
    <Animated.View entering={rise(220, 700)} style={[s.words, { top }]} accessible accessibilityLabel={level ? `You're now Level ${level}. Plus ${xp} XP${coins ? `, plus ${coins} Coins` : ""}` : `Plus ${xp} XP`}>
      <Txt style={{ fontFamily: fonts.bodySemi, fontSize: 19, lineHeight: 25 }}>{level ? "You're now" : "You've earned"}</Txt>
      {level ? <Txt v="win" style={[s.win, { marginTop: 8 }]}>Level</Txt> : null}
      <Txt style={{ fontFamily: fonts.win, fontSize: size, lineHeight: size * 1.24, letterSpacing: -size * 0.05, color: "#FFEBD9", marginVertical: H * 0.012 }} allowFontScaling={false}>{text}</Txt>
      {level ? null : <Txt v="win" style={[s.win, { marginBottom: 26 }]}>XP</Txt>}
      <View style={s.track}>
        <Animated.View style={[{ height: "100%", borderRadius: 8, backgroundColor: colors.white }, fill]} />
      </View>
      <View style={s.under}>
        <Txt style={s.fact}>{level ? `+${xp} XP` : (left ?? "Top level")}</Txt>
        {coins ? (
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <Image source={require("../../assets/coins/coin-circle-gold-blank.webp")} style={{ width: 26, height: 26 }} alt="" />
            <Txt style={s.fact}>+{coins} Coins</Txt>
          </View>
        ) : null}
      </View>
    </Animated.View>
  );
}

/** The crew's page: everyone here today, and what the scan did for your Crew Quests. */
function Together({ crew, club }: { crew: ScanCrew; club: string }) {
  const insets = useSafeAreaInsets();
  const { width: W, height: H } = useWindowDimensions();
  const { session } = useAuth();
  const uid = session?.user.id;
  const me = useLoad(async () => {
    const handle = uid ? ((await getProfile(uid))?.handle ?? "") : "";
    return { handle, me: true, full: (await getFigures([handle])).get(handle)?.full ?? null };
  }, [uid]);
  const others = crew.together.slice(0, 7).map((p) => ({ handle: p.handle, me: false, full: p.full_path ? avatarUri(p.full_path) : null }));
  const quests = crew.quests.slice(0, 2);
  const top = insets.top + Math.max(56, H * 0.075);
  // "Share this" and "Tap to go on" sit under the crew; without friends here there's only the second.
  const foot = insets.bottom + (others.length ? 62 + 56 + 18 : 62);
  // The crew gets all the room the words and the quests leave.
  const room = Math.max(150, H - top - foot - 126 - quests.length * 102);
  // On a tall phone they're as big as its width allows, and stand in the middle of what's left.
  const fit = fitRow(others.length + 1, W, room);
  const tall = Math.min(room, others.length > 3 ? fit.h * (1 + RAISE) : fit.h);
  return (
    <View style={[StyleSheet.absoluteFill, { paddingTop: top, paddingBottom: foot }]}>
      <Animated.View entering={rise(120, 700)} style={{ alignItems: "center", paddingHorizontal: 24 }}>
        <Txt style={{ fontFamily: fonts.bodySemi, textAlign: "center" }}>{noWidow(club)}</Txt>
        <Txt v="win" style={[s.win, { fontSize: 33, lineHeight: 42, letterSpacing: -1.8, marginTop: 8 }]} accessibilityRole="header">
          {others.length ? "Bagged\ntogether" : "One for\nthe Crew"}
        </Txt>
      </Animated.View>
      <View style={{ flex: 1, justifyContent: quests.length ? "flex-end" : "center" }}>{me.data ? <LineUp people={[me.data, ...others]} height={tall} tappable={false} /> : <View style={{ height: tall }} />}</View>
      <View style={{ paddingHorizontal: 16, gap: 10, marginTop: quests.length ? -tall * 0.05 : 0 }}>
        {quests.map((q, i) => (
          <Animated.View key={q.slug} entering={rise(420 + i * 120, 700)} style={s.crewQuest}>
            <CrewCoin slug={q.slug} coinStyle={q.coin_style} goal={q.goal} size={62} />
            <View style={{ flex: 1 }}>
              <View style={{ flexDirection: "row", alignItems: "baseline", gap: 10 }}>
                <Txt style={{ flex: 1, fontFamily: fonts.display, fontSize: 19, lineHeight: 23, letterSpacing: -0.4 }} numberOfLines={1}>
                  {q.title}
                </Txt>
                <Txt style={{ fontFamily: fonts.bodySemi, fontSize: 14.5 }}>{q.completed ? "Done" : `${q.progress} of ${q.goal ?? 0}`}</Txt>
              </View>
              <Txt style={{ fontSize: 14.5, color: "#EBD9CD", marginTop: 3, marginBottom: 9 }}>{crewLeft(q)}</Txt>
              <HotBar value={q.completed ? 1 : q.goal ? q.progress / q.goal : 0} />
            </View>
          </Animated.View>
        ))}
      </View>
    </View>
  );
}

const heldFor = (p: ScanPrize) => (p.hold_until ? timeLeft(p.hold_until) : "30 days");

function Prize({ prize, top }: { prize: ScanPrize; top: number }) {
  const [copied, setCopied] = useState(false);
  const ready = prize.state === "code";
  return (
    <Animated.View entering={rise(220, 700)} style={[s.words, { top }]}>
      <Txt style={{ fontFamily: fonts.bodySemi, fontSize: 19, lineHeight: 25 }}>{prize.level ? `Level ${prize.level} prize` : "Your prize"}</Txt>
      <Txt v="display" style={[s.centre, { fontSize: 40, lineHeight: 43, marginTop: 10, marginBottom: 26 }]} numberOfLines={3} adjustsFontSizeToFit accessibilityRole="header">
        {noWidow(prize.title)}
      </Txt>
      <View style={s.box}>
        {prize.retailer ? <Txt style={{ fontSize: 16 }}>{prize.retailer}</Txt> : null}
        {ready ? (
          <>
            <Txt selectable style={{ fontFamily: fonts.display, fontSize: 34, letterSpacing: 1.4, marginBottom: 8 }} numberOfLines={1} adjustsFontSizeToFit>{prize.code}</Txt>
            <Button
              label={copied ? "Copied" : "Copy code"}
              style={{ alignSelf: "stretch" }}
              onPress={() => {
                Clipboard.setStringAsync(prize.code ?? "").catch(() => {});
                setCopied(true);
              }}
            />
          </>
        ) : (
          <>
            <Txt style={{ fontFamily: fonts.bodySemi, fontSize: 19, lineHeight: 25, textAlign: "center", marginBottom: 10 }}>{`We'll hold it for you\nfor ${heldFor(prize)}`}</Txt>
            <Button label="Claim with Hunter Pro" style={{ alignSelf: "stretch" }} onPress={() => router.push("/pro")} />
          </>
        )}
      </View>
      <Txt style={[s.line, { marginTop: 16 }]}>{ready ? "It's saved in Rewards for later." : "Prizes are part of Hunter Pro."}</Txt>
    </Animated.View>
  );
}

/** Everything this scan won, together, and what to chase next. */
function Summary({ r, msg, slug, player, rank }: { r: Win; msg: ScanMessage; slug: string; player: PlayerSummary | null; rank: number | null }) {
  const quests = useLoad(() => getQuests().catch(() => []), []);
  const q = quests.data ? nextUp(quests.data) : null;
  const facts = [r.collection_count === 1 ? "1 club" : `${r.collection_count} clubs`, player ? `Level ${player.level}` : null, msg.xp ? `+${msg.xp} XP` : null].filter(Boolean).join(", ");
  return (
    <Animated.View entering={rise(180, 700)} style={{ gap: 10 }}>
      <Txt v="display" style={s.centre} accessibilityRole="header">{noWidow(r.club)}</Txt>
      <Txt style={[s.line, { marginTop: -4, marginBottom: 10, color: "#EBD9CD" }]}>{facts}</Txt>
      {msg.prizes?.map((p, i) => (
        <Ticket
          key={i}
          title={p.title}
          from={p.state === "code" ? (p.retailer ?? "In your Rewards") : `Held for ${heldFor(p)}`}
          action={p.state === "code" ? "Open" : "Go Pro"}
          held={p.state !== "code"}
          onPress={() => router.push(p.state === "code" ? "/rewards" : "/pro")}
        />
      ))}
      {msg.perk ? <Ticket title={msg.perk.title} from={`Show it at ${r.club}`} action="Open" onPress={() => router.push("/passes")} /> : null}
      {rank ? (
        <Pressable onPress={() => router.push(`/club/${slug}/crown` as never)} accessibilityRole="button" style={({ pressed }) => [s.row, { opacity: pressed ? 0.8 : 1 }]}>
          <CrownIcon size={24} color={colors.gold} />
          <Txt style={{ flex: 1, fontFamily: fonts.bodyMedium, fontSize: 17 }}>{`You're ${nth(rank)} for the Club Crown`}</Txt>
          <View style={{ transform: [{ rotate: "180deg" }] }}>
            <ChevronLeft size={20} color={colors.white} />
          </View>
        </Pressable>
      ) : null}
      {q ? (
        <Animated.View entering={fade(0, 400)} style={{ gap: 10, marginTop: 12 }}>
          <Txt v="h2" style={{ marginLeft: 4 }}>Next up</Txt>
          <QuestCard q={q} />
        </Animated.View>
      ) : null}
    </Animated.View>
  );
}

const s = StyleSheet.create({
  fill: { flex: 1, backgroundColor: colors.black },
  words: { position: "absolute", left: 24, right: 24, alignItems: "center" },
  win: { fontSize: 38, lineHeight: 48, letterSpacing: -2, textAlign: "center" },
  centre: { textAlign: "center" },
  line: { fontSize: 18, lineHeight: 25, textAlign: "center", marginTop: 6 },
  fact: { fontFamily: fonts.bodySemi, fontSize: 17, lineHeight: 23 },
  track: { alignSelf: "stretch", height: 16, borderRadius: 8, backgroundColor: "rgba(20,5,0,0.3)", overflow: "hidden" },
  under: { alignSelf: "stretch", flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginTop: 12 },
  box: { alignSelf: "stretch", alignItems: "center", gap: 4, padding: 20, borderRadius: 28, backgroundColor: INK },
  foot: { position: "absolute", left: 0, right: 0, alignItems: "center" },
  skip: { position: "absolute", right: 8, height: 44, paddingHorizontal: 14, justifyContent: "center" },
  crewQuest: { flexDirection: "row", alignItems: "center", gap: 14, paddingVertical: 14, paddingHorizontal: 16, borderRadius: 26, backgroundColor: "#160502" },
  actions: { position: "absolute", left: 16, right: 16 },
  pair: { flexDirection: "row", gap: 10 },
  row: { flexDirection: "row", alignItems: "center", gap: 14, minHeight: 64, borderRadius: 22, backgroundColor: "#1C1817", paddingHorizontal: 18 },
});
