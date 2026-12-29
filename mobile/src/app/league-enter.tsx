import { router } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import { useUserId } from "@/lib/auth";
import { enterLeague, getLeague, getPairsToEnter, getPlayers, type CrewPlayer, type Figure } from "@/lib/compete";
import { leagueProblem, pairName } from "@/lib/compete-words";
import { useLoad } from "@/lib/data";
import { shortDay } from "@/lib/when-words";
import { colors } from "@/theme";
import { ScanFrameIcon } from "@/ui/club-icons";
import { PairFaces } from "@/ui/compete";
import { CalendarIcon, FriendsIcon } from "@/ui/icons";
import { Button, ErrorNote, Loading, Txt, tap } from "@/ui/kit";
import { Card, Label, Page, Row, Rule } from "@/ui/Page";
import { PlayersLift } from "@/ui/pick-players";
import { RowButton, SOFT } from "@/ui/plan";

/** The captain enters the Crew: every pair in it plays. */
export default function LeagueEnter() {
  const uid = useUserId();
  const load = useLoad(async () => {
    if (!uid) return null;
    const league = await getLeague();
    if (!league?.us) return null;
    const [pairs, players] = await Promise.all([getPairsToEnter(), getPlayers(league.us)]);
    return { league, pairs, players };
  }, [uid]);
  const [mine, setMine] = useState<Figure[][] | null>(null);
  const [at, setAt] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [wrong, setWrong] = useState<string | null>(null);
  const d = load.data;
  const l = d?.league;
  const pairs = mine ?? d?.pairs ?? [];
  const change = (two: Figure[]) => {
    if (at === null) return;
    const before = pairs[at]!;
    // Whoever comes in swaps with whoever goes out, so nobody is in two pairs.
    const gone = before.filter((p) => !two.some((x) => x.handle === p.handle));
    const next = pairs.map((p, i) => (i === at ? two : p.map((x) => (two.some((y) => y.handle === x.handle) ? (gone.shift() ?? x) : x))));
    setMine(next);
    setAt(null);
  };
  const enter = async () => {
    setBusy(true);
    setWrong(null);
    const problem = leagueProblem(await enterLeague(l!.id, pairs.flat().map((p) => p.handle)).catch(() => "failed"));
    setBusy(false);
    if (problem) return setWrong(problem);
    tap("success");
    router.dismissTo("/league");
  };
  return (
    <>
      <Page title="Enter the League" sub={l?.city} home="/league" said={wrong} bar={l && !l.in && l.captain ? <Button label={`Enter ${l.city}`} busy={busy} disabled={!pairs.length} onPress={enter} style={{ borderRadius: 28 }} /> : undefined}>
        {load.error ? <ErrorNote message={load.error} onRetry={load.reload} /> : load.loading && !d ? <Loading /> : null}
        {l ? (
          <>
            <Label style={{ marginTop: 4 }}>Your pairs</Label>
            <Card>
              {pairs.map((p, i) => (
                <View key={i}>
                  {i ? <Rule /> : null}
                  <Row front={<PairFaces people={p} size={38} />} title={pairName(p)} right={<RowButton label="Change" says={`Change ${pairName(p)}`} onPress={() => setAt(i)} />} />
                </View>
              ))}
              {!pairs.length ? <Txt style={{ color: SOFT, paddingVertical: 18 }}>You need eight players to enter.</Txt> : null}
            </Card>
            <Card style={{ marginTop: 16 }}>
              <Row front={<CalendarIcon color={colors.white} size={21} />} title={`Every Crew plays ${l.matches_each} matches`} line={l.ends_on ? `Any day you like, before ${shortDay(l.ends_on)}` : `Any day you like, over ${l.weeks} weeks`} />
              <Rule />
              <Row front={<FriendsIcon color={colors.white} size={21} />} title="Swap a pair at any time" line="With anyone in your Crew" />
              <Rule />
              <Row front={<ScanFrameIcon color={colors.white} size={21} />} title="Scan in at every match" line="And no guests in a League" />
            </Card>
          </>
        ) : null}
      </Page>
      <PlayersLift open={at !== null} title="Who’s in this pair?" people={(d?.players ?? []) as CrewPlayer[]} picked={at === null ? [] : (pairs[at] ?? [])} need={2} onClose={() => setAt(null)} onDone={change} />
    </>
  );
}
