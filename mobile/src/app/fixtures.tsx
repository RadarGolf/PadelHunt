import { router } from "expo-router";
import type { ReactNode } from "react";
import { View } from "react-native";
import { useUserId } from "@/lib/auth";
import { useLoad } from "@/lib/data";
import { getFixtures, type Fixture } from "@/lib/league";
import { useNow } from "@/lib/now";
import { londonClock } from "@/lib/plan-words";
import { agoLine, shortDate } from "@/lib/when-words";
import { colors, fonts } from "@/theme";
import { ChevronRight, Face } from "@/ui/club";
import { FriendsIcon } from "@/ui/icons";
import { Button, ErrorNote, Loading, Txt } from "@/ui/kit";
import { Card, Label, Page, RoundIcon, Row, Small } from "@/ui/Page";
import { RowButton, SAND, SOFT } from "@/ui/plan";
import { noWidow } from "@/ui/quest";

const open = (id: string) => router.push({ pathname: "/fixture/[id]", params: { id } });
/** Has a captain got something to answer? A challenge, or a score. */
const answerable = (f: Fixture) => (f.status === "asked" ? f.ourTurn : f.dates.some((d) => d.weAnswer));

/** Every match against another crew: to answer, coming up and played. */
export default function FixturesScreen() {
  const uid = useUserId();
  const now = useNow();
  const load = useLoad(() => (uid ? getFixtures() : Promise.resolve(null)), [uid]);
  const all = load.data?.fixtures ?? [];
  const answer = all.filter(answerable);
  const rest = all.filter((f) => !answerable(f));
  const played = rest.filter((f) => f.status === "on" && f.dates.every((d) => d.points));
  const coming = rest.filter((f) => !played.includes(f)).sort((a, b) => Number(a.status === "asked") - Number(b.status === "asked"));
  const captain = !!load.data?.captain;
  const next = (f: Fixture) => f.dates.find((d) => !d.points && d.startsAt) ?? f.dates[0]!;
  const when = (iso: string | null) => (iso ? shortDate(londonClock(iso).day) : "Date to pick");
  const face = (f: Fixture) => <Face handle={f.them.name} head={f.them.people[0]?.head} size={46} ground="#7A3216" />;
  const group = (label: string, list: Fixture[], row: (f: Fixture) => ReactNode, first = false) =>
    list.length ? (
      <>
        <Label style={first ? { marginTop: 4 } : undefined}>{label}</Label>
        <View style={{ gap: 10 }}>
          {list.map((f) => (
            <Card key={f.id}>{row(f)}</Card>
          ))}
        </View>
      </>
    ) : null;

  return (
    <Page title="Fixtures" home="/crew-table" bar={captain ? <Button label="Challenge a crew" onPress={() => router.push("/challenge")} style={{ borderRadius: 28 }} /> : undefined}>
      {load.error ? <ErrorNote message={load.error} onRetry={load.reload} /> : !load.data && load.loading ? <Loading /> : null}
      {group(
        "Answer these",
        answer,
        (f) => (
          <Row
            front={face(f)}
            title={f.them.name}
            line={f.status === "on" ? "They’ve sent a score" : f.datesChanged ? "They want other dates" : f.twoDates ? "They want two dates" : `${when(f.dates[0]!.startsAt)}, ${f.dates[0]!.home ? "at home" : "away"}`}
            right={<RowButton label="Look" says={`Look at ${f.them.name}`} lit onPress={() => open(f.id)} />}
            onPress={() => open(f.id)}
          />
        ),
        true,
      )}
      {group(
        "Coming up",
        coming,
        (f) =>
          f.status === "asked" ? (
            <Row
              front={
                <RoundIcon>
                  <FriendsIcon color={colors.white} size={22} />
                </RoundIcon>
              }
              title={f.them.name}
              line={agoLine(f.weAsked ? "You asked them" : "You sent new dates", f.askedAt, now)}
              right={<Txt style={{ fontSize: 15, color: SAND }}>Waiting</Txt>}
              onPress={() => open(f.id)}
            />
          ) : (
            <Row
              front={face(f)}
              title={f.them.name}
              line={f.dates.some((d) => d.points && !d.counts) ? "Waiting for them to agree the score" : Date.parse(next(f).startsAt ?? "") < Number(now) ? "Ready for the score" : `${when(next(f).startsAt)}, ${next(f).home ? "at home" : "away"}`}
              right={<ChevronRight color={SAND} />}
              onPress={() => open(f.id)}
            />
          ),
        !answer.length,
      )}
      {group(
        "Played",
        played,
        (f) => {
          const [us, them] = f.dates.reduce(([a, b], d) => [a + d.points![0], b + d.points![1]], [0, 0]);
          return (
            <Row
              front={face(f)}
              title={f.them.name}
              line={`${when(f.dates.at(-1)!.startsAt)}, ${f.twoDates ? "two dates" : "one date"}`}
              right={
                <Txt style={{ fontFamily: fonts.bodySemi, fontSize: 20 }} accessibilityLabel={`${us} to ${them}`}>
                  {us}
                  <Txt style={{ fontSize: 14, color: SAND }}>{"  to  "}</Txt>
                  {them}
                </Txt>
              }
              onPress={() => open(f.id)}
            />
          );
        },
        !answer.length && !coming.length,
      )}
      {load.data && !all.length ? <Txt style={{ color: SOFT, marginTop: 6 }}>{noWidow(captain ? "No fixtures yet. Pick a crew one of your friends is in, and send them a date." : "No fixtures yet. Your captain can challenge another crew.")}</Txt> : null}
      {load.data ? <Small>Only captains can send or accept a challenge.</Small> : null}
    </Page>
  );
}
