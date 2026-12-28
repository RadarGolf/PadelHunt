import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { useUserId } from "@/lib/auth";
import { useLoad } from "@/lib/data";
import { getFixture, scoreFixture, type Fixture, type FixtureDate } from "@/lib/league";
import { courtPoints, leagueProblem, nextPairs, pairName, pairUp } from "@/lib/league-words";
import { londonClock } from "@/lib/plan-words";
import { shortDate } from "@/lib/when-words";
import { colors, fonts } from "@/theme";
import { Button, ErrorNote, Loading, Txt, tap } from "@/ui/kit";
import { Card, Page, Pair, Small } from "@/ui/Page";
import { Faces, RowButton, SAND, SOFT } from "@/ui/plan";
import { LitCard, noWidow } from "@/ui/quest";

const MATCH = ["Match one", "Match two", "Match three", "Match four"];
const ANSWERS = [
  [3, "Won"],
  [1, "Drew"],
  [0, "Lost"],
] as const;

/** A captain says how each match went. The other captain checks it. */
export default function FixtureScoreScreen() {
  const { id, date } = useLocalSearchParams<{ id: string; date: string }>();
  const uid = useUserId();
  const load = useLoad(() => (uid ? getFixture(id) : Promise.resolve(null)), [id, uid]);
  const d = load.data?.dates.find((x) => String(x.id) === date);
  if (load.data && d && load.data.captain && !d.counts) return <Form f={load.data} d={d} />;
  return (
    <Page title="Add the score" home="/fixtures">
      {load.error ? <ErrorNote message={load.error} onRetry={load.reload} /> : load.loading ? <Loading /> : <Txt style={{ color: SOFT }}>{noWidow(d?.counts ? "This score’s already agreed." : "Only your captain can add the score.")}</Txt>}
    </Page>
  );
}

function Form({ f, d }: { f: Fixture; d: FixtureDate }) {
  const [people, setPeople] = useState(() => (d.score?.some((c) => c.pair.length) ? d.score.flatMap((c) => c.pair) : d.players));
  const [won, setWon] = useState<(3 | 1 | 0 | null)[]>(() => Array.from({ length: f.courts }, (_, i) => d.score?.[i]?.us ?? null));
  const [busy, setBusy] = useState(false);
  const [wrong, setWrong] = useState<string | null>(null);
  const pairs = pairUp(people, f.courts);
  const ready = won.every((w) => w != null);
  const [us, them] = courtPoints(won.filter((w): w is 3 | 1 | 0 => w != null));

  const send = async () => {
    setBusy(true);
    setWrong(null);
    const r = await scoreFixture(d.id, won.map((w, i) => ({ us: w!, pair: pairs[i]!.map((p) => p.handle) }))).catch(() => "failed");
    setBusy(false);
    const problem = leagueProblem(r);
    if (problem) return setWrong(problem);
    tap("success");
    if (router.canGoBack()) router.back();
    else router.replace({ pathname: "/fixture/[id]", params: { id: f.id } });
  };

  return (
    <Page
      title="Add the score"
      sub={`${d.home ? "Home" : "Away"}, ${d.startsAt ? shortDate(londonClock(d.startsAt).day) : ""}${d.club ? ` at ${d.club.name}` : ""}`}
      home="/fixtures"
      said={wrong}
      bar={<Button label="Send to their captain" disabled={!ready} busy={busy} onPress={send} style={{ borderRadius: 28 }} />}
    >
      <View style={{ gap: 10 }}>
        {won.map((w, i) => (
          <Card key={i} style={{ padding: 16, paddingVertical: 14 }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 13, minHeight: 46 }}>
              {pairs[i]!.length ? <Faces people={pairs[i]!} size={40} ring={colors.card} /> : null}
              <View style={{ flex: 1 }}>
                <Txt style={{ fontFamily: fonts.bodySemi, fontSize: 17 }}>{MATCH[i]}</Txt>
                {pairs[i]!.length ? <Txt style={{ fontSize: 14.5, color: SAND }}>{pairName(pairs[i]!)}</Txt> : null}
              </View>
              {w == null ? null : <Txt style={{ fontFamily: fonts.display, fontSize: 25, lineHeight: 30 }}>{`+${w}`}</Txt>}
            </View>
            <View style={{ flexDirection: "row", gap: 8, marginTop: 12 }} accessibilityRole="radiogroup" accessibilityLabel={MATCH[i]}>
              {ANSWERS.map(([v, l]) => (
                <Pressable
                  key={v}
                  onPress={() => {
                    tap();
                    setWon((now) => now.map((x, k) => (k === i ? v : x)));
                  }}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: w === v }}
                  accessibilityLabel={`${MATCH[i]}, ${l}`}
                  style={[s.answer, w === v && { backgroundColor: colors.white }]}
                >
                  <Txt style={{ fontFamily: fonts.bodySemi, fontSize: 15.5, color: w === v ? colors.black : colors.white }}>{l}</Txt>
                </Pressable>
              ))}
            </View>
          </Card>
        ))}
      </View>
      {people.length > 2 ? (
        <View style={{ marginTop: 10 }}>
          <Pair>
            <View style={{ flex: 1 }}>
              <RowButton label="Swap partners" onPress={() => setPeople(nextPairs(people))} />
            </View>
            {f.courts > 1 ? (
              <View style={{ flex: 1 }}>
                <RowButton label="Swap matches" onPress={() => setPeople([...people.slice(2), ...people.slice(0, 2)])} />
              </View>
            ) : null}
          </Pair>
        </View>
      ) : null}
      <Small left>It’s a draw if you’re level when time runs out.</Small>
      <LitCard share={0.55} style={{ flexDirection: "row", alignItems: "center", minHeight: 108, marginTop: 20, paddingHorizontal: 14, borderRadius: 26 }}>
        {([[us, f.us.name], null, [them, f.them.name]] as const).map((side, i) =>
          side ? (
            <View key={i} style={{ flex: 1, alignItems: "center" }}>
              <Txt style={{ fontFamily: fonts.display, fontSize: 38, lineHeight: 44, color: side[0] < (i ? us : them) ? "#C9BBB2" : colors.white }}>{side[0]}</Txt>
              <Txt style={{ fontSize: 14.5, lineHeight: 19, textAlign: "center" }} numberOfLines={2}>
                {side[1]}
              </Txt>
            </View>
          ) : (
            <Txt key={i} style={{ width: 58, textAlign: "center", fontSize: 14.5, color: SOFT }}>
              Points
            </Txt>
          ),
        )}
      </LitCard>
      <Small>It counts once their captain agrees.</Small>
    </Page>
  );
}

const s = StyleSheet.create({
  answer: { flex: 1, height: 46, borderRadius: 23, alignItems: "center", justifyContent: "center", backgroundColor: "#2A211E" },
});
