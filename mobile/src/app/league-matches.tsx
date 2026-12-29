import { router } from "expo-router";
import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { useUserId } from "@/lib/auth";
import { changePair, getLeague, getLeagueMatches, getPlayers, type Match } from "@/lib/compete";
import { leagueProblem, matchRow, pairName } from "@/lib/compete-words";
import { useLoad } from "@/lib/data";
import { londonToday } from "@/lib/streak";
import { shortDay } from "@/lib/when-words";
import { colors, fonts } from "@/theme";
import { Face } from "@/ui/club";
import { ClockIcon } from "@/ui/club-icons";
import { PairFaces, Result, Switch } from "@/ui/compete";
import { Button, ErrorNote, Loading, Txt, tap } from "@/ui/kit";
import { Lift } from "@/ui/Lift";
import { Card, Page, Row, Rule } from "@/ui/Page";
import { PlayersLift } from "@/ui/pick-players";
import { RowButton, SAND, SOFT } from "@/ui/plan";
import { LitCard } from "@/ui/quest";

const TABS = [["pair", "Your pair"], ["crew", "Your Crew"]] as const;

/** Every League match your pair, and your Crew, has to play. */
export default function LeagueMatchesScreen() {
  const uid = useUserId();
  const today = londonToday();
  const [tab, setTab] = useState<"pair" | "crew">("pair");
  const load = useLoad(() => (uid ? getLeagueMatches() : Promise.resolve(null)), [uid]);
  const [swap, setSwap] = useState(false);
  const [pair, setPair] = useState<number | null>(null);
  const [said, setSaid] = useState<string | null>(null);
  const players = useLoad(async () => {
    if (!swap) return [];
    const l = await getLeague();
    return l?.us ? getPlayers(l.us) : [];
  }, [swap]);
  const d = load.data;
  const list = d ? (tab === "pair" ? d.mine : d.crew) : [];
  const change = async (two: string[]) => {
    const id = pair;
    setPair(null);
    if (id === null) return;
    const problem = leagueProblem(await changePair(id, two).catch(() => "failed"));
    setSaid(problem);
    if (!problem) tap("success");
    load.reload();
  };
  return (
    <>
      <Page title="Your matches" home="/league" said={said} bar={d?.captain && d.pairs?.length ? <Button label="Swap a pair" onPress={() => setSwap(true)} style={{ borderRadius: 28 }} /> : undefined}>
        <Switch wide options={TABS} value={tab} onPick={setTab} />
        {load.error ? <ErrorNote message={load.error} onRetry={load.reload} /> : !d && load.loading ? <Loading /> : null}
        <View style={{ gap: 10, marginTop: 16 }}>
          {list.map((m) => (
            <LeagueMatch key={m.id} m={m} today={today} mine={tab === "pair"} />
          ))}
          {d && !list.length ? <Txt style={{ color: SOFT, textAlign: "center", marginTop: 20 }}>{tab === "pair" ? "You’re not in a pair this time." : "No matches yet."}</Txt> : null}
        </View>
        {d ? (
          <LitCard share={0.45} style={{ borderRadius: 26, marginTop: 20 }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 14, minHeight: 76, paddingHorizontal: 18, paddingVertical: 12 }}>
              <ClockIcon color={colors.white} size={22} />
              <Txt style={{ flex: 1, fontFamily: fonts.bodySemi, fontSize: 16.5 }}>{`Play them all by ${shortDay(d.ends_on)}`}</Txt>
            </View>
          </LitCard>
        ) : null}
      </Page>
      <Lift open={swap && pair === null} onClose={() => setSwap(false)} title="Which pair?" done="Close" quiet>
        <Card style={{ marginBottom: 6 }}>
          {(d?.pairs ?? []).map((p, i) => (
            <View key={p.id}>
              {i ? <Rule /> : null}
              <Row front={<PairFaces people={p.players} size={38} />} title={pairName(p.players)} right={<RowButton label="Change" says={`Change ${pairName(p.players)}`} onPress={() => setPair(p.id)} />} />
            </View>
          ))}
        </Card>
      </Lift>
      <PlayersLift
        open={pair !== null && !!players.data?.length}
        title="Who’s in this pair?"
        people={players.data ?? []}
        picked={d?.pairs?.find((p) => p.id === pair)?.players ?? []}
        need={2}
        onClose={() => setPair(null)}
        onDone={(two) => {
          setSwap(false);
          change(two.map((p) => p.handle));
        }}
      />
    </>
  );
}

function LeagueMatch({ m, today, mine }: { m: Match; today: string; mine: boolean }) {
  const r = matchRow(m, today);
  const line = !mine ? `${pairName(m.us.players)}. ${r.title}` : m.stage === "no_time" ? "Not arranged yet" : r.title;
  const open = () => {
    tap();
    router.push({ pathname: "/match/[id]", params: { id: m.id } });
  };
  return (
    <Pressable onPress={open} accessibilityRole="button" accessibilityLabel={`${m.them.crew.name}. ${line}`} style={({ pressed }) => [s.row, { opacity: pressed ? 0.8 : 1 }]}>
      <Face handle={m.them.crew.name} head={m.them.players[0]?.head} size={44} ground="#7A3216" />
      <View style={{ flex: 1 }}>
        <Txt style={{ fontFamily: fonts.bodySemi, fontSize: 16.5 }} numberOfLines={1}>
          {m.them.crew.name}
        </Txt>
        <Txt style={{ fontSize: 14.5, color: SAND }} numberOfLines={1}>
          {line}
        </Txt>
      </View>
      {m.result ? (
        <Result r={m.result === "won" ? "w" : m.result === "lost" ? "l" : "d"} size={30} />
      ) : m.stage === "no_time" && m.i_play ? (
        <RowButton label="Pick a time" lit onPress={() => router.push({ pathname: "/match-time", params: { id: m.id } })} />
      ) : m.stage === "ready" ? (
        <View style={s.tag}>
          <Txt style={{ fontFamily: fonts.bodySemi, fontSize: 14 }}>Booked</Txt>
        </View>
      ) : null}
    </Pressable>
  );
}

const s = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 13, minHeight: 72, borderRadius: 26, paddingHorizontal: 14, backgroundColor: colors.card },
  tag: { height: 34, borderRadius: 17, paddingHorizontal: 13, justifyContent: "center", backgroundColor: "#2A211E" },
});
