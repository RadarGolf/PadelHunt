import { LinearGradient } from "expo-linear-gradient";
import { router } from "expo-router";
import { useMemo, useState, type ReactNode } from "react";
import { Pressable, ScrollView, Share, StyleSheet, View } from "react-native";
import Animated from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useUserId } from "@/lib/auth";
import { getCollection, useLoad, type CollectedClub } from "@/lib/data";
import type { Match } from "@/lib/compete";
import { getCourts, getFreeDays, type FreeDays } from "@/lib/courts";
import type { ClubEvent } from "@/lib/events";
import { useNear } from "@/lib/near";
import { answerGame, getCalendar, getCrew, getForecast, type DayScan, type Game } from "@/lib/plan";
import { addDays, addMonths, callOf, cap, clock, forecastLine, londonClock, longDay, monthGrid, monthTitle, weekday } from "@/lib/plan-words";
import { freeLine, matchTitle, partTime } from "@/lib/when-words";
import { env } from "@/lib/env";
import { londonToday } from "@/lib/streak";
import { colors, fonts, TAB_SPACE } from "@/theme";
import { Face, GlassButton } from "@/ui/club";
import { initialsOf, MetalCoin } from "@/ui/coin";
import { CupIcon, ShareIcon } from "@/ui/club-icons";
import { BoltIcon, CalendarIcon, ChevronLeft, FriendsIcon, PlusIcon, TrophyIcon } from "@/ui/icons";
import { Button, Chip, ErrorNote, Txt, tap } from "@/ui/kit";
import { Ember } from "@/ui/light";
import { cascade, rise } from "@/ui/motion";
import { Hot, RoundIcon } from "@/ui/Page";
import { Faces, OpenRow, SAND, SOFT } from "@/ui/plan";
import { LitCard, noWidow } from "@/ui/quest";
import { BoltRow, courtBolt } from "@/ui/when";

type Who = "all" | "you" | "crew" | "events";
const mineIn = (g: Game) => g.myStatus === "in";

/** Your games, your friends' games and the clubs you bagged, a month at a time. Opens from Home. */
export default function CalendarScreen() {
  const insets = useSafeAreaInsets();
  const uid = useUserId();
  const today = londonToday();
  const [month, setMonth] = useState(today.slice(0, 7));
  const [who, setWho] = useState<Who>("all");
  const [whole, setWhole] = useState(false);
  const thisMonth = month === today.slice(0, 7);
  // This month opens on the two weeks in front of you, which may run into the next one.
  const near2 = thisMonth && !whole;
  const cells = useMemo(() => {
    if (!near2) return monthGrid(month);
    const monday = addDays(today, -((new Date(`${today}T12:00:00Z`).getUTCDay() + 6) % 7));
    return Array.from({ length: 14 }, (_, i) => addDays(monday, i));
  }, [month, near2, today]);
  const inMonthDays = useMemo(() => monthGrid(month).filter((d): d is string => !!d), [month]);
  const shownDays = cells.filter((d): d is string => !!d);
  const from = [inMonthDays[0]!, shownDays[0]!].sort()[0]!;
  const to = [inMonthDays.at(-1)!, shownDays.at(-1)!].sort()[1]!;
  const cal = useLoad(() => (uid ? getCalendar(from, to) : Promise.resolve({ games: [], scans: [], events: [], matches: [] })), [uid, from, to]);
  const free = useLoad(() => (uid ? getFreeDays().catch(() => null) : Promise.resolve(null)), [uid]);
  const near = useNear();
  const courts = useLoad(() => (uid && near.ready ? getCourts(near.at).catch(() => null) : Promise.resolve(null)), [uid, near.ready, near.at?.lat, near.at?.lng]);
  // Useful extras: with none of these the calendar still works.
  const coll = useLoad(() => (uid ? getCollection().catch(() => []) : Promise.resolve([] as CollectedClub[])), [uid]);
  const crew = useLoad(() => (uid ? getCrew().catch(() => null) : Promise.resolve(null)), [uid]);
  const mates = useMemo(() => new Set((crew.data?.members ?? []).filter((m) => !m.me).map((m) => m.handle)), [crew.data]);

  // While the next month loads, the last one's games mustn't show on its days.
  const inMonth = (d: string) => d >= from && d <= to;
  const games = (cal.data?.games ?? []).filter(
    (g) => inMonth(g.day) && who !== "events" && (who === "all" || (who === "you" ? mineIn(g) : mates.has(g.host.handle) || g.players.some((p) => p.status === "in" && mates.has(p.handle)))),
  );
  const scans = who === "crew" || who === "events" ? [] : (cal.data?.scans ?? []).filter((x) => inMonth(x.day));
  const tiers = useMemo(() => new Map((coll.data ?? []).map((c) => [c.slug, c.tier])), [coll.data]);
  const events = who === "crew" ? [] : (cal.data?.events ?? []).filter((e) => inMonth(e.day));
  const matches = who === "events" ? [] : (cal.data?.matches ?? []).filter((m) => inMonth(dayOf(m)) && (who !== "you" || m.i_play));
  const freeDays = new Set((free.data?.slots ?? []).map((x) => x.day));
  const agenda = games.filter((g) => g.day >= today);
  const coming = [
    ...agenda.map((g) => ({ at: g.startsAt ?? `${g.day}T12:00:00Z`, key: g.id, row: <GameRow g={g} have={tiers.has(g.club.slug)} forecast={g === agenda.find(mineIn)} onAnswered={cal.reload} /> })),
    ...events.filter((e) => e.day >= today).map((e) => ({ at: e.startsAt, key: e.id, row: <EventLine e={e} /> })),
    ...matches.filter((m) => dayOf(m) >= today && m.stage !== "counted" && m.stage !== "off").map((m) => ({ at: m.starts_at!, key: m.id, row: <MatchLine m={m} /> })),
  ].sort((a, b) => a.at.localeCompare(b.at));
  const court = courts.data?.courts.find((c) => c.imFree) ?? courts.data?.courts[0];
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
          <Chip label="Events" active={who === "events"} onPress={() => setWho("events")} />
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
                {d ? (
                  <Day
                    day={d}
                    today={today}
                    games={games.filter((g) => g.day === d)}
                    event={events.find((e) => e.day === d && e.mine === "going")}
                    match={matches.find((m) => dayOf(m) === d)}
                    free={d >= today && freeDays.has(d)}
                    scan={scans.find((x) => x.day === d)}
                    tiers={tiers}
                  />
                ) : null}
              </View>
            ))}
          </View>
          <View style={s.months}>
            <MonthLink label={monthTitle(addMonths(month, -1), today)} says="Month before" onPress={() => setMonth(addMonths(month, -1))} />
            {thisMonth ? <MonthLink label={whole ? "Two weeks" : "Whole month"} onPress={() => setWhole(!whole)} /> : null}
            <MonthLink label={monthTitle(addMonths(month, 1), today)} says="Month after" onPress={() => setMonth(addMonths(month, 1))} />
          </View>
        </View>

        <View style={{ gap: 8, marginTop: 8 }}>
          {thisMonth && free.data?.match && who !== "events" ? <FreeMatch m={free.data.match} today={today} /> : null}
          {thisMonth && free.data && who !== "events" ? (
            <OpenRow
              front={
                <RoundIcon>
                  <CalendarIcon color={colors.white} />
                </RoundIcon>
              }
              title={freeLine(free.data.slots, free.data.weekly, today)}
              line={free.data.slots.length ? "Change when you can play" : "We’ll tell you when friends match"}
              onPress={() => router.push("/free-days")}
            />
          ) : null}
          {cal.error ? <ErrorNote message={cal.error} onRetry={cal.reload} /> : null}
          {coming.map((x, i) => (
            <Animated.View key={x.key} entering={rise(cascade(i, 0, 6))}>
              {x.row}
            </Animated.View>
          ))}
          {past
            ? scans.map((x) => <ScanRow key={`${x.day}-${x.slug}`} x={x} tier={tiers.get(x.slug) ?? "bronze"} />)
            : null}
          {cal.data && !cal.error && !coming.length && !(past && scans.length) ? (
            <Txt style={{ color: SOFT, textAlign: "center", marginTop: 14 }}>
              {noWidow(who === "events" ? "You’re not going to any events this month" : past ? "No clubs bagged this month" : who === "crew" ? "Nobody in your Crew has a game this month" : "No games booked this month")}
            </Txt>
          ) : null}
          {past || !uid ? null : (
            <>
              {court && who !== "events" ? <BoltRow title={courtBolt(court, today)[0]} line={`${court.club.name}, and others nearby`} onPress={() => router.navigate("/courts")} /> : null}
              <OpenRow
                front={
                  <RoundIcon>
                    <CupIcon color={colors.white} size={22} />
                  </RoundIcon>
                }
                title="What’s on near you"
                line="Socials, Americanos and open days"
                onPress={() => router.navigate("/whats-on")}
              />
              {court ? null : (
                <OpenRow
                  front={
                    <RoundIcon>
                      <BoltIcon color={colors.white} />
                    </RoundIcon>
                  }
                  title="Last-minute courts"
                  line="We can tell you when one comes up"
                  onPress={() => router.navigate("/courts")}
                />
              )}
            </>
          )}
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

const MonthLink = ({ label, says, onPress }: { label: string; says?: string; onPress: () => void }) => (
  <Pressable
    onPress={() => {
      tap();
      onPress();
    }}
    accessibilityRole="button"
    accessibilityLabel={says ? `${says}, ${label}` : label}
    style={({ pressed }) => ({ height: 44, justifyContent: "center", paddingHorizontal: 6, opacity: pressed ? 0.6 : 1 })}
  >
    <Txt style={{ fontFamily: fonts.bodyMedium, fontSize: 14.5, color: "#CFC5BF" }}>{label}</Txt>
  </Pressable>
);

/** Enough friends are free at the same time, so all that's missing is a court. */
function FreeMatch({ m, today }: { m: NonNullable<FreeDays["match"]>; today: string }) {
  const others = m.people.filter((p) => !p.me).map((p) => p.handle);
  return (
    <Hot style={{ padding: 18 }}>
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", minHeight: 40 }}>
        <Txt style={{ fontFamily: fonts.bodySemi, fontSize: 15 }}>It’s a match</Txt>
        <Faces people={m.people} size={36} ring="#C61D02" />
      </View>
      <Txt v="title" style={{ marginTop: 6, marginBottom: 14 }}>
        {noWidow(matchTitle(m.people.length, m, today))}
      </Txt>
      <Button label="Suggest a game" onPress={() => router.push({ pathname: "/plan", params: { day: m.day, time: partTime(m.part), who: others.join(",") } })} style={{ borderRadius: 28 }} />
    </Hot>
  );
}

const STATE = { waiting: "You’re on the waiting list", offered: "A place has opened up for you" } as const;
/** An event you've got a place at. */
function EventLine({ e }: { e: ClubEvent }) {
  const line = e.mine === "waiting" || e.mine === "offered" ? STATE[e.mine] : `${clock(e.startsAt)}, ${e.club.name}`;
  return <Line day={e.day} title={e.title} line={line} lit={e.mine !== "waiting"} hint="Opens the event" onPress={() => router.push({ pathname: "/event/[id]", params: { id: e.id } })} right={
        e.friends.length ? (
          <Faces people={e.friends} size={32} ring="#1C0D08" max={3} />
        ) : (
          <RoundIcon size={42}>
            <FriendsIcon color={colors.white} size={20} />
          </RoundIcon>
        )
      } />;
}
const dayOf = (m: Match) => londonClock(m.starts_at!).day;
const openMatch = (id: string) => router.push({ pathname: "/match/[id]", params: { id } });
/** A Crew Match, mine or one my Crew is playing. */
function MatchLine({ m }: { m: Match }) {
  const asked = m.i_play && !m.my_answer;
  return (
    <Line
      day={dayOf(m)}
      title={m.kind === "league" ? "League match" : "Crew Match"}
      line={asked ? "Can you play?" : [clock(m.starts_at!), m.club?.name].filter(Boolean).join(", ")}
      lit={m.i_play}
      hint="Opens the match"
      onPress={() => openMatch(m.id)}
      right={
        <RoundIcon size={42}>
          <TrophyIcon color={colors.white} size={20} />
        </RoundIcon>
      }
    />
  );
}
function Line({ day, title, line, lit, hint, right, onPress }: { day: string; title: string; line: string; lit: boolean; hint: string; right?: ReactNode; onPress: () => void }) {
  const inside = (
    <>
      <DayMark day={day} />
      <View style={{ flex: 1 }}>
        <Txt style={{ fontFamily: fonts.bodySemi, fontSize: 16.5, lineHeight: 21 }} numberOfLines={2}>
          {title}
        </Txt>
        <Txt style={{ fontSize: 14.5, color: SOFT }} numberOfLines={1}>
          {line}
        </Txt>
      </View>
      {right}
    </>
  );
  return (
    <Pressable
      onPress={() => {
        tap();
        onPress();
      }}
      accessibilityRole="button"
      accessibilityLabel={`${weekday(day)} ${Number(day.slice(8))}. ${title}. ${line}`}
      accessibilityHint={hint}
      style={({ pressed }) => ({ transform: [{ scale: pressed ? 0.985 : 1 }] })}
    >
      {lit ? (
        <LitCard share={0.5} style={s.row}>
          {inside}
        </LitCard>
      ) : (
        <View style={[s.row, { backgroundColor: colors.card }]}>{inside}</View>
      )}
    </Pressable>
  );
}

/** One day: a coin where you bagged a club, lit when you're playing, a face when a friend is. */
function Day({ day, today, games, event, match, free, scan, tiers }: { day: string; today: string; games: Game[]; event?: ClubEvent; match?: Match; /** You said you could play. */ free: boolean; scan?: DayScan; tiers: Map<string, CollectedClub["tier"]> }) {
  const n = Number(day.slice(8));
  const mine = games.find(mineIn);
  const maybe = games.find((g) => g.myStatus === "invited" || g.myStatus === "interested");
  const friend = games.find((g) => !g.isHost);
  const on = day === today;
  const booked = mine || event || match?.i_play;
  const what = scan ? `Bagged ${scan.name}` : mine ? `You're playing at ${mine.club.name}` : event ? `${event.title} at ${event.club.name}` : match ? (match.i_play ? "You have a Crew Match" : "Your Crew has a match") : friend ? `${callOf(friend.host)} is playing at ${friend.club.name}` : free ? "You’re free" : null;
  const game = mine ?? maybe ?? friend;
  let body;
  if (scan) body = <MetalCoin size={44} tier={tiers.get(scan.slug) ?? "bronze"} initials={initialsOf(scan.name)} club={scan.slug} />;
  else if (friend && !booked && !maybe && !match) body = <Face handle={friend.host.handle} head={friend.host.head} size={36} ground="#7A3216" />;
  else
    body = (
      <View style={[s.day, on && { backgroundColor: colors.white }, (maybe || match) && !booked && !on && { backgroundColor: "#4A1A0C" }, free && !booked && !maybe && !match && !on && { backgroundColor: "#1F1714" }]}>
        {booked && !on ? <LinearGradient colors={["#C10801", "#D94A00"]} style={StyleSheet.absoluteFill} /> : null}
        <Txt style={{ fontFamily: booked || maybe || match || free || on ? fonts.bodySemi : fonts.bodyMedium, fontSize: 16, color: on ? colors.black : day < today ? "#A79C95" : colors.white }}>{n}</Txt>
        {on && (booked || friend) ? <View style={s.mark} /> : free && !booked && !maybe && !match ? <View style={s.free} /> : null}
      </View>
    );
  const label = `${weekday(day)} ${n}${on ? ", today" : ""}${what ? `. ${what}` : ""}`;
  if (!scan && !game && !event && !match) return <View accessible accessibilityLabel={label} style={s.fill}>{body}</View>;
  return (
    <Pressable
      onPress={() => {
        tap();
        if (scan) openClub(scan.slug);
        else if (mine) openGame(mine.id);
        else if (event) router.push({ pathname: "/event/[id]", params: { id: event.id } });
        else if (match) openMatch(match.id);
        else openGame(game!.id);
      }}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={scan ? "Opens the club" : "Opens it"}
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
  const more = mine ? (does ? does.title.replace(/^(Takes|Finishes|A new)/, (w) => w.toLowerCase()) : (g.club.town ?? null)) : fresh ? "a new club for you too" : g.club.name;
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
      <MetalCoin size={46} tier={tier} initials={initialsOf(x.name)} club={x.slug} />
    </Pressable>
  );
}

const s = StyleSheet.create({
  plan: { flexDirection: "row", alignItems: "center", gap: 7, height: 48, paddingLeft: 14, paddingRight: 18, borderRadius: 24, backgroundColor: colors.white },
  cell: { width: `${100 / 7}%`, height: 51, paddingHorizontal: 2, paddingBottom: 3 },
  fill: { flex: 1, alignItems: "center", justifyContent: "center" },
  day: { alignSelf: "stretch", flex: 1, borderRadius: 16, alignItems: "center", justifyContent: "center", overflow: "hidden" },
  free: { position: "absolute", bottom: 6, width: 18, height: 4, borderRadius: 2, backgroundColor: "#FFB27A" },
  months: { flexDirection: "row", justifyContent: "space-between" },
  mark: { position: "absolute", bottom: 5, width: 5, height: 5, borderRadius: 3, backgroundColor: colors.orangeHot },
  row: { flexDirection: "row", alignItems: "center", gap: 14, minHeight: 70, paddingVertical: 10, paddingLeft: 12, paddingRight: 14, borderRadius: 26 },
  answer: { height: 44, paddingHorizontal: 14, borderRadius: 22, backgroundColor: "#3A2A24", justifyContent: "center" },
});
