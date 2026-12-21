import { LinearGradient } from "expo-linear-gradient";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import Animated from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAuth } from "@/lib/auth";
import { getCrownBoard, getFigures, monthName, useLoad, type CrownBoard, type CrownRow, type Figure } from "@/lib/data";
import { countdown, ordinal } from "@/lib/hours";
import { GOLD, HunterPill, PinnedBar, Section, crownNudge } from "@/ui/club";
import { ClubPage } from "@/ui/club-page";
import { Button, ErrorNote, Kicker, Loading, Txt } from "@/ui/kit";
import { cascade, rise } from "@/ui/motion";
import { Crown, Podium } from "@/ui/podium";
import { colors, fonts, radius } from "@/theme";
import { openHunter } from "@/lib/hunter";

/** The Club Crown: who has scanned here most this month. Gold clubs only. Open to every player. */
export default function CrownScreen() {
  return <ClubPage gold>{(c) => <Board slug={c.slug} />}</ClubPage>;
}

function Board({ slug }: { slug: string }) {
  const insets = useSafeAreaInsets();
  const { session } = useAuth();
  const board = useLoad(() => getCrownBoard(slug, 10), [slug, session?.user.id]);
  const b = board.data;
  const handles = b ? b.rows.concat(b.near).map((r) => r.handle).join(",") : "";
  const figures = useLoad(async () => (b ? getFigures(handles.split(",")) : new Map<string, Figure>()), [handles]);
  const figs = figures.data ?? new Map<string, Figure>();

  if (!b)
    return (
      <View style={{ padding: 16 }}>
        {board.error ? <ErrorNote message={board.error} onRetry={board.reload} /> : board.loading ? <Loading /> : <Txt>The Crown isn&apos;t running here.</Txt>}
      </View>
    );

  const rest = b.rows.filter((r) => r.rank > 3);
  const near = b.near.filter((n) => !b.rows.some((r) => r.handle === n.handle));
  return (
    <View style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + 120 }}>
        {/* Stage */}
        <View style={{ paddingTop: 10, paddingBottom: 0 }}>
          <LinearGradient colors={["#3A2A06", "#140F03", colors.black]} locations={[0, 0.55, 1]} style={StyleSheet.absoluteFill} />
          <View style={{ alignItems: "center", gap: 4, paddingHorizontal: 20 }}>
            <Kicker style={{ color: GOLD }}>{`${monthName(b.month)} race`}</Kicker>
            <Txt accessibilityRole="header" style={s.title}>Club Crown</Txt>
            <Clock ends={b.ends_at} />
          </View>
          <View style={{ marginTop: 52 }}>
            {b.rows.length ? (
              <Podium rows={b.rows} figures={figs} min={b.min_visits} />
            ) : (
              <View style={{ alignItems: "center", gap: 10, paddingVertical: 30, paddingHorizontal: 30 }}>
                <Crown size={64} />
                <Txt style={{ textAlign: "center" }}>Nobody has scanned here yet this month. Your first scan puts you on top.</Txt>
              </View>
            )}
          </View>
        </View>

        <View style={{ paddingHorizontal: 20, gap: 14, marginTop: 18 }}>
          <Animated.View entering={rise(40)} style={s.prize}>
            <Kicker style={{ color: GOLD }}>The prize</Kicker>
            <Txt style={{ fontFamily: fonts.bodyBold, fontSize: 18 }}>
              {b.prize ? `${b.prize.title} + the ${monthName(b.month)} Crown coin` : `The ${monthName(b.month)} Crown coin`}
            </Txt>
            {b.prize?.details ? <Txt v="small">{b.prize.details}</Txt> : null}
            <Txt v="small">Top of the board at midnight on the last day wins. You need {b.min_visits} scans here to take it.</Txt>
          </Animated.View>

          {b.me ? <Chase me={b.me} min={b.min_visits} /> : (
            <View style={s.card}>
              <Txt>Sign in and scan here to join the race.</Txt>
              <Button style={{ marginTop: 12 }} label="Sign in" onPress={() => router.push("/sign-in")} />
            </View>
          )}

          {rest.length ? (
            <View style={{ gap: 8 }}>
              <Section>Top 10</Section>
              {rest.map((r, i) => (
                <Rank key={r.handle} r={r} head={figs.get(r.handle)?.head} i={i} />
              ))}
            </View>
          ) : null}
          {near.length ? (
            <View style={{ gap: 8 }}>
              <Txt v="mono" style={{ textAlign: "center" }} accessibilityElementsHidden>· · ·</Txt>
              {near.map((r, i) => (
                <Rank key={r.handle} r={r} head={figs.get(r.handle)?.head} i={i} />
              ))}
            </View>
          ) : null}
          <Txt v="small">{b.total} {b.total === 1 ? "hunter has" : "hunters have"} scanned here this month.</Txt>

          {b.history.length ? (
            <View style={{ gap: 8 }}>
              <Section>Past Crown holders</Section>
              {b.history.map((h) => (
                <View key={h.month} style={s.row}>
                  <Crown size={22} />
                  <Txt style={{ fontFamily: fonts.bodyBold, flex: 1 }} onPress={() => openHunter(h.handle)} accessibilityRole="link">{h.handle}</Txt>
                  <Txt v="mono">{monthName(h.month, "short")} · {h.visits} scans</Txt>
                </View>
              ))}
            </View>
          ) : null}

          <View style={[s.card, { gap: 8 }]}>
            <Txt v="h2">How the Crown works</Txt>
            <Txt v="small">Each day you scan here counts once. The board resets at midnight UK time at the end of every month.</Txt>
            <Txt v="small">On a tie, whoever got there first keeps the lead. Private profiles aren&apos;t shown.</Txt>
            <Txt v="small">The winner gets this club&apos;s Crown coin for the month, plus the club&apos;s prize when it offers one. Free and Pro players can both win.</Txt>
          </View>
        </View>
      </ScrollView>
      <PinnedBar>
        <Button style={{ flex: 1 }} label="Scan here to climb" onPress={() => router.push("/scan")} />
      </PinnedBar>
    </View>
  );
}

/** Live "12d 04h 31m" to the end of the month. */
function Clock({ ends }: { ends: string }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(t);
  }, []);
  const { d, h, m } = countdown(ends, now);
  const cell = (n: number, u: string) => (
    <View style={s.clockCell}>
      <Txt style={{ fontFamily: fonts.display, fontSize: 22, color: colors.white }}>{String(n).padStart(2, "0")}</Txt>
      <Txt v="mono" style={{ fontSize: 11 }}>{u}</Txt>
    </View>
  );
  return (
    <View style={{ flexDirection: "row", gap: 8, marginTop: 8 }} accessible accessibilityLabel={`${d} days, ${h} hours and ${m} minutes left`}>
      {cell(d, "days")}
      {cell(h, "hrs")}
      {cell(m, "mins")}
    </View>
  );
}

function Chase({ me, min }: { me: NonNullable<CrownBoard["me"]>; min: number }) {
  const left = Math.max(min - me.visits, 0);
  return (
    <View style={[s.card, { borderColor: me.holds ? GOLD : colors.orange, gap: 6 }]}>
      <Kicker style={{ color: me.holds ? GOLD : colors.orange }}>Your chase</Kicker>
      <Txt style={{ fontFamily: fonts.display, fontSize: 26, lineHeight: 30 }}>
        {me.rank ? `${ordinal(me.rank)} place` : "Not on the board yet"}
      </Txt>
      <Txt>
        {me.visits} {me.visits === 1 ? "scan" : "scans"} this month. {crownNudge(me)}.
      </Txt>
      {left > 0 && me.visits > 0 ? <Txt v="small">{left} more to reach the {min}-scan minimum for the Crown.</Txt> : null}
    </View>
  );
}

function Rank({ r, head, i }: { r: CrownRow; head?: string | null; i: number }) {
  return (
    <Animated.View entering={rise(cascade(i, 60))} style={s.rankRow} accessible accessibilityLabel={`${ordinal(r.rank)}: ${r.me ? "you" : r.handle}, ${r.visits} scans`}>
      <Txt style={{ fontFamily: fonts.display, fontSize: 18, width: 34, color: r.me ? colors.orange : colors.grey }}>{r.rank}</Txt>
      <Pressable style={{ flex: 1, alignItems: "flex-start" }} onPress={() => openHunter(r.handle, r.me)} accessibilityRole="button" accessibilityLabel={r.me ? "You" : `@${r.handle}'s profile`}>
        <HunterPill handle={r.handle} head={head} me={r.me} />
      </Pressable>
      <Txt v="mono" style={{ color: colors.white }}>{r.visits}</Txt>
    </Animated.View>
  );
}

const s = StyleSheet.create({
  title: {
    fontFamily: fonts.display,
    fontSize: 40,
    lineHeight: 46,
    color: GOLD,
    textShadowColor: "rgba(242,193,78,0.45)",
    textShadowOffset: { width: 0, height: 0 },
    textShadowRadius: 18,
  },
  clockCell: { alignItems: "center", minWidth: 58, paddingVertical: 6, borderRadius: 12, backgroundColor: "rgba(0,0,0,0.55)", borderWidth: 1, borderColor: "rgba(242,193,78,0.3)" },
  prize: { padding: 16, gap: 6, borderRadius: 20, borderWidth: 1.5, borderColor: GOLD, backgroundColor: "rgba(242,193,78,0.08)" },
  card: { padding: 16, borderRadius: 20, backgroundColor: "#111", borderWidth: 1, borderColor: "#262626" },
  row: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: colors.line },
  rankRow: { flexDirection: "row", alignItems: "center", gap: 6, paddingVertical: 4, paddingHorizontal: 4, borderRadius: radius.md },
});
