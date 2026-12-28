import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Pressable, ScrollView, StyleSheet, TextInput, useWindowDimensions, View } from "react-native";
import { useUserId } from "@/lib/auth";
import { useLoad } from "@/lib/data";
import { addCrewScore, answerCrewScore, getCrewTable, type CrewMatch, type CrewTable } from "@/lib/league";
import { filled, leagueProblem, pairName, scorePoints, scoreTitle, whoWon } from "@/lib/league-words";
import { clubPins } from "@/lib/near";
import type { Player } from "@/lib/people";
import { addDays, callOf, weekday } from "@/lib/plan-words";
import { londonToday } from "@/lib/streak";
import { shortDate } from "@/lib/when-words";
import { colors, fonts } from "@/theme";
import { Button, ErrorNote, Loading, Txt, tap } from "@/ui/kit";
import { Lift } from "@/ui/Lift";
import { Card, goBack, Hot, Page, Pair, Row, Rule, Small } from "@/ui/Page";
import { Faces, PersonRow, RowButton, SAND, SOFT } from "@/ui/plan";
import { noWidow } from "@/ui/quest";

/** Adds the score of a game inside your crew, or puts one right that a mate got wrong. */
export default function CrewScoreScreen() {
  const { match } = useLocalSearchParams<{ match?: string }>();
  const uid = useUserId();
  const load = useLoad(() => (uid ? getCrewTable() : Promise.resolve(null)), [uid]);
  const t = load.data;
  const fix = match ? t?.toAnswer.find((m) => String(m.id) === match) : undefined;
  if (t && (!match || fix) && (fix || t.rows.length >= 4)) return <Form t={t} fix={fix ?? null} />;
  return (
    <Page title="Add the score" home="/crew-table">
      {load.error ? (
        <ErrorNote message={load.error} onRetry={load.reload} />
      ) : load.loading ? (
        <Loading />
      ) : (
        <Txt style={{ color: SOFT }}>{noWidow(match ? "That score’s already been agreed." : "You need four hunters in your crew to play each other. Add a few more, then come back.")}</Txt>
      )}
    </Page>
  );
}

const EMPTY: [string, string][] = [["", ""], ["", ""], ["", ""]];

function Form({ t, fix }: { t: CrewTable; fix: CrewMatch | null }) {
  const params = useLocalSearchParams<{ club?: string }>();
  const { height } = useWindowDimensions();
  const today = londonToday();
  const last = fix ? null : t.lastGame;
  const me = t.rows.find((r) => r.me)!;
  const mates: Player[] = t.rows.filter((r) => !r.me);
  // You, then your partner, then the two of them. With only four in the crew there's nothing to pick.
  const [others, setOthers] = useState<Player[]>(() => {
    if (fix) return [fix.us.find((p) => !p.me)!, ...fix.them];
    const played = (last?.players ?? []).filter((p) => !p.me);
    return played.length === 3 ? played : mates.length === 3 ? mates : [];
  });
  const [day, setDay] = useState(fix?.day ?? last?.day ?? today);
  const [typed, setTyped] = useState<[string, string][]>(() => EMPTY.map((e, i) => (fix?.sets[i] ? [String(fix.sets[i][0]), String(fix.sets[i][1])] : e)));
  const [finished, setFinished] = useState(fix?.finished ?? true);
  const [who, setWho] = useState(false);
  const [when, setWhen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [wrong, setWrong] = useState<string | null>(null);
  const pins = useLoad(clubPins);

  const slug = fix?.club.slug ?? params.club ?? last?.slug ?? null;
  const club = fix?.club.name ?? pins.data?.find((p) => p.slug === slug)?.name ?? (slug === last?.slug ? last?.club : null) ?? null;
  const ready = others.length === 3;
  const us = ready ? [me, others[0]!] : [me];
  const them = ready ? others.slice(1) : [];
  const sets = filled(typed);
  const won = whoWon(sets, finished);

  const type = (i: number, side: 0 | 1, v: string) => {
    const n = v.replace(/\D/g, "").slice(0, 2);
    setTyped((now) => now.map((x, k) => (k === i ? ((side ? [x[0], n] : [n, x[1]]) as [string, string]) : x)));
  };
  const send = async () => {
    if (!slug) return router.push({ pathname: "/pick-club", params: { to: "/crew-score" } });
    if (!ready) return setWho(true);
    setBusy(true);
    setWrong(null);
    const r = await (fix ? answerCrewScore(fix.id, sets, finished) : addCrewScore({ club: slug, day, partner: others[0]!.handle, against: them.map((p) => p.handle), sets, finished })).catch(() => "failed");
    setBusy(false);
    const problem = leagueProblem(r);
    if (problem) return setWrong(problem);
    tap("success");
    goBack("/crew-table");
  };

  return (
    <>
      <Page
        title={fix ? "Fix the score" : "Add the score"}
        home="/crew-table"
        said={wrong}
        bar={<Button label={!slug ? "Pick the club" : !ready ? "Say who played" : `Send to ${pairName(them)}`} disabled={!!slug && ready && !sets.length} busy={busy} onPress={send} style={{ borderRadius: 28 }} />}
      >
        <Pressable disabled={!!fix} onPress={() => setWhen(!when)} accessibilityRole="button" accessibilityHint="Changes the club or the day" style={{ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 36, marginBottom: 14, marginTop: -6 }}>
          <Txt style={{ flex: 1, color: SOFT }} numberOfLines={2}>
            {[club ?? "Pick the club", shortDate(day)].join(", ")}
          </Txt>
          {fix ? null : <Txt style={{ fontFamily: fonts.bodySemi, fontSize: 15 }}>{when ? "Done" : "Change"}</Txt>}
        </Pressable>
        {when ? (
          <Card style={{ marginBottom: 14, paddingBottom: 14 }}>
            <Row title={club ?? "Which club?"} line="Where you played" right={<RowButton label={club ? "Change" : "Pick"} onPress={() => router.push({ pathname: "/pick-club", params: { to: "/crew-score" } })} />} />
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -18 }} contentContainerStyle={{ gap: 7, paddingHorizontal: 18 }}>
              {Array.from({ length: 15 }, (_, i) => addDays(today, -i)).map((d) => (
                <Pressable
                  key={d}
                  onPress={() => {
                    tap();
                    setDay(d);
                  }}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: d === day }}
                  accessibilityLabel={shortDate(d)}
                  style={[s.day, d === day && { backgroundColor: colors.white }]}
                >
                  <Txt style={{ fontFamily: fonts.bodyMedium, fontSize: 12.5, lineHeight: 16, color: d === day ? "#333" : "#CFC5BF" }}>{weekday(d, "short")}</Txt>
                  <Txt style={{ fontFamily: fonts.bodySemi, fontSize: 18, lineHeight: 23, color: d === day ? colors.black : colors.white }}>{Number(d.slice(8))}</Txt>
                </Pressable>
              ))}
            </ScrollView>
          </Card>
        ) : null}

        <Card style={{ paddingVertical: 12 }}>
          <View style={{ flexDirection: "row", alignItems: "center", marginBottom: 6 }}>
            <Txt style={{ flex: 1, fontSize: 14.5, color: SAND }}>Games won</Txt>
            {[1, 2, 3].map((n) => (
              <Txt key={n} style={{ width: 57, textAlign: "center", fontSize: 14, color: SAND }}>{`Set ${n}`}</Txt>
            ))}
          </View>
          {([0, 1] as const).map((side) => {
            const pair = side ? them : us;
            return (
              <View key={side}>
                {side ? <Rule /> : null}
                <View style={{ flexDirection: "row", alignItems: "center", paddingVertical: 12 }}>
                  <Pressable disabled={!!fix} onPress={() => setWho(true)} accessibilityRole="button" accessibilityLabel={pair.length === 2 ? pairName(pair) : "Say who played"} accessibilityHint="Changes who played" style={{ flex: 1, gap: 5 }}>
                    {pair.length ? <Faces people={pair} size={30} ring={colors.card} /> : null}
                    <Txt style={{ fontFamily: fonts.bodySemi, fontSize: 15.5, lineHeight: 20 }} numberOfLines={2}>
                      {pair.length === 2 ? pairName(pair) : side ? "Who against?" : "You and who?"}
                    </Txt>
                  </Pressable>
                  {typed.map((x, i) => {
                    const mine = x[side];
                    const theirs = x[side ? 0 : 1];
                    return (
                      <TextInput
                        key={i}
                        value={mine}
                        onChangeText={(v) => type(i, side, v)}
                        keyboardType="number-pad"
                        maxLength={2}
                        selectTextOnFocus
                        placeholder="–"
                        placeholderTextColor="#6E635D"
                        selectionColor={colors.orangeHot}
                        accessibilityLabel={`Set ${i + 1}, games won by ${pair.length === 2 ? pairName(pair) : side ? "them" : "you"}`}
                        style={[s.games, mine !== "" && theirs !== "" && Number(mine) < Number(theirs) && { color: "#A79C95" }]}
                      />
                    );
                  })}
                </View>
              </View>
            );
          })}
        </Card>
        <View style={{ marginTop: 10 }}>
          <Pair>
            {fix ? null : (
              <View style={{ flex: 1 }}>
                <RowButton label="Swap partners" onPress={() => (ready ? setOthers([others[1]!, others[2]!, others[0]!]) : setWho(true))} />
              </View>
            )}
            <View style={{ flex: 1 }}>
              <RowButton label="Didn’t finish" says={finished ? "We didn’t finish" : "We did finish"} lit={!finished} onPress={() => setFinished(!finished)} />
            </View>
          </Pair>
        </View>

        {sets.length && won ? (
          <Hot style={{ marginTop: 22, paddingVertical: 20, paddingHorizontal: 18, alignItems: "center" }}>
            <Txt v="title" style={{ textAlign: "center" }} accessibilityLiveRegion="polite">
              {scoreTitle(won, us, them)}
            </Txt>
            <Txt style={{ marginTop: 3 }}>{scorePoints(won)}</Txt>
          </Hot>
        ) : null}
        <Small>{finished ? "Ran out of time? If the sets are level, it’s a draw and you all get 1 point." : "We’ll leave out the set you didn’t finish. If the rest are level, it’s a draw."}</Small>
      </Page>
      <Lift open={who} onClose={() => setWho(false)} title="Who played?" done={others.length === 3 ? "Done" : `Pick ${3 - others.length} more`} off={others.length !== 3} tall>
        <Txt style={{ color: SOFT, marginTop: -10, marginBottom: 10 }}>Your partner first, then the two you played.</Txt>
        <ScrollView style={{ maxHeight: height * 0.45, marginBottom: 10 }}>
          {mates.map((p) => {
            const at = others.findIndex((o) => o.handle === p.handle);
            return (
              <PersonRow key={p.handle} handle={p.handle} head={p.head} name={p.name} line={at < 0 ? "In your crew" : at === 0 ? "Your partner" : "Against you"}>
                <RowButton
                  label={at < 0 ? "Add" : "Added"}
                  says={`${at < 0 ? "Add" : "Take off"} ${callOf(p)}`}
                  lit={at < 0 && others.length < 3}
                  onPress={() => setOthers(at < 0 ? (others.length < 3 ? [...others, p] : others) : others.filter((o) => o.handle !== p.handle))}
                />
              </PersonRow>
            );
          })}
        </ScrollView>
      </Lift>
    </>
  );
}

const s = StyleSheet.create({
  games: { width: 50, height: 54, marginLeft: 7, borderRadius: 17, backgroundColor: "#2A211E", color: colors.white, textAlign: "center", fontFamily: fonts.bodySemi, fontSize: 23, outlineWidth: 0, padding: 0 },
  day: { width: 50, height: 58, borderRadius: 18, alignItems: "center", justifyContent: "center", backgroundColor: "#2A211E" },
});
