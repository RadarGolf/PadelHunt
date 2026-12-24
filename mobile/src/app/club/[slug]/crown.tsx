import { LinearGradient } from "expo-linear-gradient";
import { router } from "expo-router";
import { useId, type ReactNode } from "react";
import { Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from "react-native";
import Animated from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Defs, RadialGradient, Rect, Stop } from "react-native-svg";
import { useAuth } from "@/lib/auth";
import { getCrownBoard, getFigures, monthName, useLoad, type CrownBoard, type Figure } from "@/lib/data";
import { openHunter } from "@/lib/hunter";
import { inWords } from "@/lib/visit";
import { Face, Head, PinnedBar, Steps, crownChase, daysLeftWords } from "@/ui/club";
import { ClubPage, useTopRoom } from "@/ui/club-page";
import { MetalCoin } from "@/ui/coin";
import { Button, ErrorNote, Loading, Txt, tap } from "@/ui/kit";
import { Grain } from "@/ui/light";
import { cascade, rise } from "@/ui/motion";
import { Crown, Podium } from "@/ui/podium";
import { noWidow } from "@/ui/quest";
import { Ticket } from "@/ui/Ticket";
import { colors, fonts } from "@/theme";

const GROUND = "#070503";

/** The Club Crown: who has scanned here most this month. Gold clubs only. Open to every player. */
export default function CrownScreen() {
  return (
    <ClubPage gold ground={GROUND}>
      {(c) => <Board slug={c.slug} club={c.name} />}
    </ClubPage>
  );
}

function Board({ slug, club }: { slug: string; club: string }) {
  const insets = useSafeAreaInsets();
  const top = useTopRoom();
  const { width } = useWindowDimensions();
  const { session } = useAuth();
  const board = useLoad(() => getCrownBoard(slug, 10), [slug, session?.user.id]);
  const b = board.data;
  const handles = b ? [...b.rows, ...b.near, ...b.history].map((r) => r.handle).join(",") : "";
  const figures = useLoad(async () => (handles ? getFigures(handles.split(",")) : new Map<string, Figure>()), [handles]);
  const figs = figures.data ?? new Map<string, Figure>();

  if (!b)
    return (
      <View style={{ padding: 16, paddingTop: top }}>
        {board.error ? <ErrorNote message={board.error} onRetry={board.reload} /> : board.loading ? <Loading /> : <Txt>The Crown isn&apos;t running here.</Txt>}
      </View>
    );

  const month = monthName(b.month);
  const rest = b.rows.filter((r) => r.rank > 3);
  const near = b.near.filter((n) => !b.rows.some((r) => r.handle === n.handle));
  return (
    <View style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={{ paddingTop: top, paddingBottom: insets.bottom + 130, paddingHorizontal: 18 }}>
        <GoldLight />
        <View style={{ alignItems: "center", marginBottom: 18 }}>
          <Txt v="display" accessibilityRole="header" style={{ fontSize: 38, lineHeight: 42 }}>{`${month} Crown`}</Txt>
          <Txt style={{ fontSize: 17, lineHeight: 23, color: "#F3E3BF", marginTop: 4, textAlign: "center" }}>{`${club}, ${daysLeftWords(b.ends_at)}`}</Txt>
        </View>
        {b.rows.length ? (
          <Podium rows={b.rows} figures={figs} min={b.min_visits} size={Math.min(1.02, (width - 46) / 354)} />
        ) : (
          <View style={{ alignItems: "center", gap: 20, paddingTop: 60, paddingBottom: 90 }}>
            <Crown size={110} />
            <Txt style={{ fontSize: 18, lineHeight: 25, textAlign: "center" }}>{"Nobody has scanned here this month.\nYour first scan puts you on top."}</Txt>
          </View>
        )}

        {b.me ? (
          <Chase empty={!b.rows.length} me={b.me} min={b.min_visits} />
        ) : (
          <View style={s.chase}>
            <Txt v="title">Join the race</Txt>
            <Txt style={s.chaseLine}>Sign in, then scan here to get on the board.</Txt>
            <Button style={{ marginTop: 14 }} label="Sign in" onPress={() => router.push("/sign-in")} />
          </View>
        )}

        <Head>If you win</Head>
        <Ticket
          title={b.prize?.title ?? `The ${month} Crown coin`}
          from={b.prize ? b.prize.details || `From ${club}, with the ${month} Crown coin` : `Only one is made, for the winner at ${club}`}
          right={<MetalCoin size={58} tier="gold" initials={monthName(b.month, "short").toUpperCase()} />}
        />

        {rest.length || near.length ? <Head>Everyone else</Head> : null}
        {rest.map((r, i) => (
          <Row key={r.handle} i={i} rank={r.rank} handle={r.handle} me={r.me} head={figs.get(r.handle)?.head} value={r.visits} />
        ))}
        {near.length && rest.length ? <View style={s.gap} /> : null}
        {near.map((r, i) => (
          <Row key={r.handle} i={i} rank={r.rank} handle={r.handle} me={r.me} head={figs.get(r.handle)?.head} value={r.visits} />
        ))}

        {b.history.length ? <Head>Past winners</Head> : null}
        {b.history.map((h, i) => (
          <Row key={h.month} i={i} handle={h.handle} head={figs.get(h.handle)?.head} value={h.visits}>
            <Txt style={{ fontSize: 15, lineHeight: 19, color: "#D8CCC5" }}>{monthName(h.month)}</Txt>
          </Row>
        ))}

        <Txt style={{ fontSize: 15, lineHeight: 22, color: "#D8CCC5", marginTop: 28 }}>
          {noWidow(
            `Most visits by midnight on the last day wins, and you need at least ${inWords(b.min_visits)}. One a day counts. On a tie, whoever got there first keeps the lead. Private players aren't shown, and Free players can win too.`,
          )}
        </Txt>
      </ScrollView>
      <PinnedBar ground={GROUND}>
        <Button style={{ flex: 1, borderRadius: 28 }} label="Scan here to climb" onPress={() => router.push("/scan")} />
      </PinnedBar>
    </View>
  );
}

/** Gold light behind the podium. It scrolls away with it. */
function GoldLight() {
  const id = `gl${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  return (
    <View
      pointerEvents="none"
      style={{ position: "absolute", left: 0, right: 0, top: 0, height: 700, overflow: "hidden" }}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Svg width="100%" height="100%" viewBox="0 0 100 100" preserveAspectRatio="none">
        <Defs>
          <RadialGradient id={id} gradientUnits="userSpaceOnUse" cx={50} cy={52} fx={50} fy={52} r={56}>
            <Stop offset="0" stopColor="#D9A53A" />
            <Stop offset="0.34" stopColor="#96631A" />
            <Stop offset="0.66" stopColor="#3D2406" />
            <Stop offset="0.86" stopColor={GROUND} />
          </RadialGradient>
        </Defs>
        <Rect width={100} height={100} fill={`url(#${id})`} />
      </Svg>
      <Grain opacity={0.08} />
      <LinearGradient colors={[`${GROUND}00`, GROUND]} style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: 220 }} />
    </View>
  );
}

function Chase({ me, min, empty }: { me: NonNullable<CrownBoard["me"]>; min: number; empty: boolean }) {
  const goal = me.visits + (me.rank && me.rank <= 10 ? me.to_crown : me.to_top);
  const short = Math.max(min - me.visits, 0);
  const line = me.holds ? "Keep scanning to stay ahead." : short > me.to_crown ? `The Crown needs at least ${inWords(min)} visits.` : "One a day counts, so every visit helps.";
  return (
    <Animated.View entering={rise(300)} style={s.chase}>
      <Txt v="title">{crownChase(me, empty)}</Txt>
      <Txt style={s.chaseLine}>{line}</Txt>
      {!me.holds && goal > 1 && goal <= 31 ? (
        <View style={{ marginTop: 14 }}>
          <Steps of={goal} on={me.visits} tall={12} />
        </View>
      ) : null}
    </Animated.View>
  );
}

function Row({
  i,
  rank,
  handle,
  me,
  head,
  value,
  children,
}: {
  i: number;
  rank?: number;
  handle: string;
  me?: boolean;
  head?: string | null;
  value: number;
  children?: ReactNode;
}) {
  return (
    <Animated.View entering={rise(cascade(i, 60))}>
      <Pressable
        onPress={() => {
          tap();
          openHunter(handle, me);
        }}
        accessibilityRole="button"
        accessibilityLabel={`${rank ? `${rank}. ` : ""}${me ? "You" : handle}, ${value} visits`}
        style={[s.row, me && s.mine]}
      >
        {rank ? <Txt style={{ fontFamily: fonts.bodySemi, fontSize: 17, minWidth: 22, color: me ? colors.white : "#D8CCC5" }}>{rank}</Txt> : null}
        <Face handle={handle} head={head} ground="#33200A" />
        <View style={{ flex: 1 }}>
          <Txt style={{ fontSize: 17, fontFamily: me ? fonts.bodySemi : fonts.body }} numberOfLines={1}>
            {me ? "You" : handle}
          </Txt>
          {children}
        </View>
        <Txt style={{ fontFamily: fonts.bodySemi, fontSize: 18 }}>{value}</Txt>
      </Pressable>
    </Animated.View>
  );
}

const s = StyleSheet.create({
  chase: { borderRadius: 30, padding: 20, marginTop: 20, backgroundColor: "#17110A" },
  chaseLine: { fontSize: 17, lineHeight: 23, color: "#E3D8D1", marginTop: 4 },
  row: { flexDirection: "row", alignItems: "center", gap: 14, minHeight: 62, paddingHorizontal: 4 },
  mine: { backgroundColor: "rgba(255,255,255,0.1)", borderRadius: 24, marginHorizontal: -8, paddingHorizontal: 12 },
  gap: { alignSelf: "center", width: 4, height: 18, borderRadius: 2, marginVertical: 6, backgroundColor: "rgba(255,255,255,0.25)" },
});
