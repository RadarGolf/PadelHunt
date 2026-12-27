import { LinearGradient } from "expo-linear-gradient";
import { router } from "expo-router";
import { useMemo, useState } from "react";
import { Pressable, ScrollView, Share, StyleSheet, View } from "react-native";
import Animated from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useUserId } from "@/lib/auth";
import { getCollection, useLoad, type CollectedClub } from "@/lib/data";
import { answerGame, getCalendar, getCrew, getForecast, type DayScan, type Game } from "@/lib/plan";
import { addMonths, callOf, cap, clock, forecastLine, longDay, monthGrid, monthTitle, weekday } from "@/lib/plan-words";
import { env } from "@/lib/env";
import { londonToday } from "@/lib/streak";
import { colors, fonts, TAB_SPACE } from "@/theme";
import { Face, GlassButton } from "@/ui/club";
import { initialsOf, MetalCoin } from "@/ui/coin";
import { ShareIcon } from "@/ui/club-icons";
import { ChevronLeft, ChevronOn, PlusIcon } from "@/ui/icons";
import { Chip, ErrorNote, Txt, tap } from "@/ui/kit";
import { Ember } from "@/ui/light";
import { cascade, rise } from "@/ui/motion";
import { Faces, SAND, SOFT } from "@/ui/plan";
import { LitCard, noWidow } from "@/ui/quest";

type Who = "all" | "you" | "crew";
const mineIn = (g: Game) => g.myStatus === "in";

/** Your games, your friends' games and the clubs you bagged, a month at a time. Opens from Home. */
export default function CalendarScreen() {
  const insets = useSafeAreaInsets();
  const uid = useUserId();
  const today = londonToday();
  const [month, setMonth] = useState(today.slice(0, 7));
  const [who, setWho] = useState<Who>("all");
  const cells = useMemo(() => monthGrid(month), [month]);
  const days = cells.filter((d): d is string => !!d);
  const cal = useLoad(() => (uid ? getCalendar(days[0]!, days.at(-1)!) : Promise.resolve({ games: [], scans: [] })), [uid, month]);
  // Useful extras: with none of these the calendar still works.
  const coll = useLoad(() => (uid ? getCollection().catch(() => []) : Promise.resolve([] as CollectedClub[])), [uid]);
  const crew = useLoad(() => (uid ? getCrew().catch(() => null) : Promise.resolve(null)), [uid]);
  const mates = useMemo(() => new Set((crew.data?.members ?? []).filter((m) => !m.me).map((m) => m.handle)), [crew.data]);

  // While the next month loads, the last one's games mustn't show on its days.
  const inMonth = (d: string) => d.slice(0, 7) === month;
  const games = (cal.data?.games ?? []).filter(
    (g) => inMonth(g.day) && (who === "all" || (who === "you" ? mineIn(g) : mates.has(g.host.handle) || g.players.some((p) => p.status === "in" && mates.has(p.handle)))),
  );
  const scans = who === "crew" ? [] : (cal.data?.scans ?? []).filter((x) => inMonth(x.day));
  const tiers = useMemo(() => new Map((coll.data ?? []).map((c) => [c.slug, c.tier])), [coll.data]);
  const agenda = games.filter((g) => g.day >= today);
  const open = agenda.filter((g) => g.isHost && g.spotsLeft > 0 && g.linkCode);
  const past = month < today.slice(0, 7);

  return (
    <View style={{ flex: 1, backgroundColor: colors.black }}>
      <Ember shift={110} />
      <ScrollView contentContainerStyle={{ paddingTop: insets.top + 10, paddingHorizontal: 16, paddingBottom: TAB_SPACE + insets.bottom + 24 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <GlassButton label="Back" onPress={() => (router.canGoBack() ? router.back() : router.navigate("/home"))}>
            <ChevronLeft color={colors.white} size={23} />
          </GlassButton>
          <Txt v="display" style={{ flex: 1, paddingLeft: 6, fontSize: 30, lineHeight: 35 }} numberOfLines={1} adjustsFontSizeToFit accessibilityRole="header" accessibilityLiveRegion="polite">
            {monthTitle(month, today)}
          </Txt>
          {open.length ? (
            <GlassButton label="Share the games you have spots in" onPress={() => shareOpen(open)}>
              <ShareIcon color={colors.white} />
            </GlassButton>
          ) : null}
          <Pressable
            onPress={() => {
              tap("medium");
              router.push("/plan");
            }}
            accessibilityRole="button"
            accessibilityLabel="Plan a game"
            style={({ pressed }) => [s.plan, { transform: [{ scale: pressed ? 0.96 : 1 }] }]}
          >
            <PlusIcon color={colors.black} size={20} />
            <Txt style={{ fontFamily: fonts.bodySemi, color: colors.black }}>Plan</Txt>
          </Pressable>
        </View>

        <View style={{ flexDirection: "row", gap: 8, marginTop: 14 }}>
          <Chip label="Everyone" active={who === "all"} onPress={() => setWho("all")} />
          <Chip label="You" active={who === "you"} onPress={() => setWho("you")} />
          {crew.data ? <Chip label="Crew" active={who === "crew"} onPress={() => setWho("crew")} /> : null}
          <View style={{ flex: 1 }} />
          <GlassButton size={40} label="Month before" onPress={() => setMonth(addMonths(month, -1))}>
            <ChevronLeft color={colors.white} size={18} />
          </GlassButton>
          <GlassButton size={40} label="Month after" onPress={() => setMonth(addMonths(month, 1))}>
            <ChevronOn color={colors.white} size={18} />
          </GlassButton>
        </View>

        <View style={{ marginTop: 18 }}>
          <View style={{ flexDirection: "row" }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
            {["M", "T", "W", "T", "F", "S", "S"].map((d, i) => (
              <Txt key={i} style={{ flex: 1, textAlign: "center", fontFamily: fonts.bodyMedium, fontSize: 13, color: "#CFC5BF", paddingBottom: 4 }}>
                {d}
              </Txt>
            ))}
          </View>
          <View style={{ flexDirection: "row", flexWrap: "wrap" }}>
            {cells.map((d, i) => (
              <View key={d ?? `x${i}`} style={s.cell}>
                {d ? <Day day={d} today={today} games={games.filter((g) => g.day === d)} scan={scans.find((x) => x.day === d)} tiers={tiers} /> : null}
              </View>
            ))}
          </View>
        </View>

        <View style={{ gap: 8, marginTop: 18 }}>
          {cal.error ? <ErrorNote message={cal.error} onRetry={cal.reload} /> : null}
          {agenda.map((g, i) => (
            <Animated.View key={g.id} entering={rise(cascade(i, 0, 6))}>
              <GameRow g={g} have={tiers.has(g.club.slug)} forecast={i === agenda.findIndex(mineIn)} onAnswered={cal.reload} />
            </Animated.View>
          ))}
          {past
            ? scans.map((x) => <ScanRow key={`${x.day}-${x.slug}`} x={x} tier={tiers.get(x.slug) ?? "bronze"} />)
            : null}
          {cal.data && !cal.error && !agenda.length && !(past && scans.length) ? (
            <Txt style={{ color: SOFT, textAlign: "center", marginTop: 14 }}>
              {noWidow(past ? "No clubs bagged this month" : who === "crew" ? "None of your crew has a game this month" : "No games booked this month")}
            </Txt>
          ) : null}
        </View>
      </ScrollView>
    </View>
  );
}

/** Every game you're hosting with room in it, each with its own link. */
const shareOpen = (games: Game[]) => {
  const lines = games.map((g) => `${longDay(g.day)}${g.startsAt ? `, ${clock(g.startsAt)}` : ""}, ${g.club.name}: ${env.siteUrl}/g/${g.linkCode}`);
  Share.share({ message: `Fancy a game of padel?\n${lines.join("\n")}` }).catch(() => {});
};
const openGame = (id: string) => router.push({ pathname: "/game/[id]", params: { id } });
const openClub = (slug: string) => router.push({ pathname: "/club/[slug]", params: { slug } });

/** One day: a coin where you bagged a club, lit when you're playing, a face when a friend is. */
function Day({ day, today, games, scan, tiers }: { day: string; today: string; games: Game[]; scan?: DayScan; tiers: Map<string, CollectedClub["tier"]> }) {
  const n = Number(day.slice(8));
  const mine = games.find(mineIn);
  const maybe = games.find((g) => g.myStatus === "invited" || g.myStatus === "interested");
  const friend = games.find((g) => !g.isHost);
  const on = day === today;
  const what = scan ? `Bagged ${scan.name}` : mine ? `You're playing at ${mine.club.name}` : friend ? `${callOf(friend.host)} is playing at ${friend.club.name}` : null;
  const game = mine ?? maybe ?? friend;
  let body;
  if (scan) body = <MetalCoin size={44} tier={tiers.get(scan.slug) ?? "bronze"} initials={initialsOf(scan.name)} />;
  else if (friend && !mine && !maybe) body = <Face handle={friend.host.handle} head={friend.host.head} size={36} ground="#7A3216" />;
  else
    body = (
      <View style={[s.day, on && { backgroundColor: colors.white }, maybe && !mine && !on && { backgroundColor: "#4A1A0C" }]}>
        {mine && !on ? <LinearGradient colors={["#C10801", "#D94A00"]} style={StyleSheet.absoluteFill} /> : null}
        <Txt style={{ fontFamily: mine || maybe || on ? fonts.bodySemi : fonts.bodyMedium, fontSize: 16, color: on ? colors.black : day < today ? "#A79C95" : colors.white }}>{n}</Txt>
        {on && (mine || friend) ? <View style={s.mark} /> : null}
      </View>
    );
  const label = `${weekday(day)} ${n}${on ? ", today" : ""}${what ? `. ${what}` : ""}`;
  if (!scan && !game) return <View accessible accessibilityLabel={label} style={s.fill}>{body}</View>;
  return (
    <Pressable
      onPress={() => {
        tap();
        if (scan) openClub(scan.slug);
        else openGame(game!.id);
      }}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={scan ? "Opens the club" : "Opens the game"}
      style={({ pressed }) => [s.fill, { transform: [{ scale: pressed ? 0.94 : 1 }] }]}
    >
      {body}
    </Pressable>
  );
}

const DayMark = ({ day }: { day: string }) => (
  <View style={{ width: 42, alignItems: "center" }}>
    <Txt style={{ fontFamily: fonts.bodyMedium, fontSize: 13, lineHeight: 17, color: SAND }}>{weekday(day, "short")}</Txt>
    <Txt style={{ fontFamily: fonts.bodySemi, fontSize: 20, lineHeight: 23 }}>{Number(day.slice(8))}</Txt>
  </View>
);

const ANSWERS: Record<string, string> = { full: "It’s full now", past: "It’s been played", cancelled: "It’s been called off", held: "You can’t join right now" };

/** One game under the month. */
function GameRow({ g, have, forecast, onAnswered }: { g: Game; have: boolean; forecast: boolean; onAnswered: () => void }) {
  const mine = mineIn(g);
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<string | null>(null);
  const f = useLoad(() => (forecast && g.club.canScan ? getForecast(g.club.slug, g.startsAt ?? undefined).catch(() => null) : Promise.resolve(null)), [forecast, g.club.slug, g.startsAt]);
  const does = forecastLine(f.data);
  const playing = g.players.filter((p) => p.status === "in").sort((a, b) => Number(b.me) - Number(a.me));
  const fresh = g.club.canScan && !have;
  const title = mine ? g.club.name : g.isHost ? g.club.name : `${callOf(g.host)} is playing${g.club.town ? ` in ${g.club.town}` : ""}`;
  const time = g.startsAt ? clock(g.startsAt) : null;
  const more = mine ? (does ? `${does.title[0]!.toLowerCase()}${does.title.slice(1)}` : (g.club.town ?? null)) : fresh ? "a new club for you too" : g.club.name;
  const line = said ?? cap([time, more].filter(Boolean).join(", "));
  const answer = async (a: "in" | "interested") => {
    setBusy(true);
    const r = await answerGame(g.id, a).catch(() => null);
    setBusy(false);
    if (r === a) tap("success");
    setSaid(r === a ? null : r ? (ANSWERS[r] ?? "Couldn’t do that. Try again.") : "Couldn’t send that. Try again.");
    onAnswered();
  };
  const ask = g.myStatus === "invited" ? (["in", "I’m in"] as const) : g.myStatus == null ? (["interested", "Interested"] as const) : null;
  const inside = (
    <>
      <DayMark day={g.day} />
      <View style={{ flex: 1 }}>
        <Txt style={{ fontFamily: fonts.bodySemi, fontSize: 16.5, lineHeight: 21 }} numberOfLines={2}>
          {title}
        </Txt>
        <Txt style={{ fontSize: 14.5, color: SOFT }} numberOfLines={1}>
          {line}
        </Txt>
      </View>
      {ask ? (
        <Pressable disabled={busy} onPress={() => answer(ask[0])} accessibilityRole="button" accessibilityLabel={`${ask[1]}. ${title}`} style={({ pressed }) => [s.answer, { opacity: busy ? 0.5 : pressed ? 0.8 : 1 }]}>
          <Txt style={{ fontFamily: fonts.bodySemi, fontSize: 14.5 }}>{ask[1]}</Txt>
        </Pressable>
      ) : playing.length ? (
        <Faces people={playing} size={32} ring={mine ? "#1C0D08" : colors.card} max={3} />
      ) : (
        <Txt style={{ fontSize: 14.5, color: SAND }}>Interested</Txt>
      )}
    </>
  );
  return (
    <Pressable
      onPress={() => {
        tap();
        openGame(g.id);
      }}
      accessibilityRole="button"
      accessibilityLabel={`${weekday(g.day)} ${Number(g.day.slice(8))}. ${title}. ${line}`}
      accessibilityHint="Opens the game"
      style={({ pressed }) => ({ transform: [{ scale: pressed ? 0.985 : 1 }] })}
    >
      {mine ? (
        <LitCard share={0.5} style={s.row}>
          {inside}
        </LitCard>
      ) : (
        <View style={[s.row, { backgroundColor: colors.card }]}>{inside}</View>
      )}
    </Pressable>
  );
}

/** In a month that's gone, the clubs you scanned at. */
function ScanRow({ x, tier }: { x: DayScan; tier: CollectedClub["tier"] }) {
  return (
    <Pressable
      onPress={() => {
        tap();
        openClub(x.slug);
      }}
      accessibilityRole="button"
      accessibilityLabel={`${weekday(x.day)} ${Number(x.day.slice(8))}. ${x.name}. ${x.new ? "A new club" : "Another visit"}`}
      style={({ pressed }) => [s.row, { backgroundColor: colors.card, transform: [{ scale: pressed ? 0.985 : 1 }] }]}
    >
      <DayMark day={x.day} />
      <View style={{ flex: 1 }}>
        <Txt style={{ fontFamily: fonts.bodySemi, fontSize: 16.5 }} numberOfLines={1}>
          {x.name}
        </Txt>
        <Txt style={{ fontSize: 14.5, color: SOFT }}>{x.new ? "New club bagged" : "Another visit"}</Txt>
      </View>
      <MetalCoin size={46} tier={tier} initials={initialsOf(x.name)} />
    </Pressable>
  );
}

const s = StyleSheet.create({
  plan: { flexDirection: "row", alignItems: "center", gap: 7, height: 48, paddingLeft: 14, paddingRight: 18, borderRadius: 24, backgroundColor: colors.white },
  cell: { width: `${100 / 7}%`, height: 51, paddingHorizontal: 2, paddingBottom: 3 },
  fill: { flex: 1, alignItems: "center", justifyContent: "center" },
  day: { alignSelf: "stretch", flex: 1, borderRadius: 16, alignItems: "center", justifyContent: "center", overflow: "hidden" },
  mark: { position: "absolute", bottom: 5, width: 5, height: 5, borderRadius: 3, backgroundColor: colors.orangeHot },
  row: { flexDirection: "row", alignItems: "center", gap: 14, minHeight: 70, paddingVertical: 10, paddingLeft: 12, paddingRight: 14, borderRadius: 26 },
  answer: { height: 44, paddingHorizontal: 14, borderRadius: 22, backgroundColor: "#3A2A24", justifyContent: "center" },
});
