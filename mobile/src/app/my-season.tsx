import { router } from "expo-router";
import { StyleSheet, View } from "react-native";
import { useUserId } from "@/lib/auth";
import { getMySeason, type MySeason } from "@/lib/compete";
import { Count, place, plural } from "@/lib/compete-words";
import { useLoad } from "@/lib/data";
import { shortDay } from "@/lib/when-words";
import { colors, fonts } from "@/theme";
import { GlassButton } from "@/ui/club";
import { ClockIcon } from "@/ui/club-icons";
import { InfoIcon } from "@/ui/icons";
import { Button, ErrorNote, Loading, Txt } from "@/ui/kit";
import { Card, Hot, Label, Page, Row, Rule } from "@/ui/Page";
import { SAND } from "@/ui/plan";

/** Where your points came from, and which Season Coins they've won. */
export default function MySeasonScreen() {
  const uid = useUserId();
  const load = useLoad(() => (uid ? getMySeason() : Promise.resolve(null)), [uid]);
  const m = load.data;
  return (
    <Page
      title="Your Season"
      home="/compete"
      right={
        <GlassButton label="How Seasons work" onPress={() => router.push("/season-intro")}>
          <InfoIcon color={colors.white} />
        </GlassButton>
      }
      bar={<Button label="Find a new club" onPress={() => router.navigate("/map")} style={{ borderRadius: 28 }} />}
    >
      {m ? <Mine m={m} /> : load.error ? <ErrorNote message={load.error} onRetry={load.reload} /> : load.loading ? <Loading /> : <Txt v="title" style={{ textAlign: "center", marginTop: 80 }}>Seasons haven’t started yet</Txt>}
    </Page>
  );
}

function Mine({ m }: { m: MySeason }) {
  const rows: [string, string, number][] = [
    ...m.abroad.map((a): [string, string, number] => [`${Count(a.clubs, "new club")} in ${a.country}`, "10 points in another country", a.points]),
    [m.new.clubs ? `${Count(m.new.clubs, "new club")}${m.abroad.length ? " at home" : ""}` : "New clubs", "5 points each", m.new.points],
    [m.again.scans ? Count(m.again.scans, "repeat scan") : "Repeat scans", "1 point each, up to 5 a club a week", m.again.points],
  ];
  return (
    <>
      <View style={{ flexDirection: "row", alignItems: "flex-end", marginBottom: 24 }}>
        <View style={{ flex: 1 }}>
          <Txt style={{ fontFamily: fonts.display, fontSize: 74, lineHeight: 80, letterSpacing: -4 }}>{m.points}</Txt>
          <Txt>{`${m.points === 1 ? "point" : "points"} since ${shortDay(m.season.starts)}`}</Txt>
        </View>
        <View style={{ alignItems: "flex-end", flexShrink: 1 }}>
          {m.private ? (
            <Txt style={{ fontSize: 15, color: SAND, textAlign: "right" }}>{"Private, so you’re\nnot in the tables"}</Txt>
          ) : (
            <>
              {m.county?.rank ? <Txt style={{ fontFamily: fonts.bodySemi, textAlign: "right" }}>{`${place(m.county.rank)} in ${m.county.name}`}</Txt> : null}
              {m.app_rank ? <Txt style={{ fontSize: 15, color: SAND, textAlign: "right" }}>{`${place(m.app_rank)} in the whole app`}</Txt> : null}
            </>
          )}
        </View>
      </View>
      <Card>
        {rows.map(([t, l, n], i) => (
          <View key={t}>
            {i ? <Rule /> : null}
            <Row title={t} line={l} right={<Txt style={{ fontFamily: fonts.bodySemi, fontSize: 21 }}>{n}</Txt>} />
          </View>
        ))}
      </Card>
      <Label>Season Coins</Label>
      <View style={{ flexDirection: "row", gap: 8 }}>
        {m.coins.map((n) => {
          const got = m.points >= n;
          const inside = (
            <>
              <Txt style={{ fontFamily: fonts.display, fontSize: 27, lineHeight: 33 }}>{n}</Txt>
              <Txt style={{ fontSize: 14.5, fontFamily: got ? fonts.bodySemi : fonts.body, color: got ? colors.white : SAND }}>{got ? "Yours" : `${n - m.points} to go`}</Txt>
            </>
          );
          return (
            <View key={n} style={{ flex: 1 }} accessible accessibilityLabel={`${plural(n, "point")}. ${got ? "Yours" : `${n - m.points} to go`}`}>
              {got ? <Hot style={s.coin}>{inside}</Hot> : <View style={[s.coin, { backgroundColor: colors.card }]}>{inside}</View>}
            </View>
          );
        })}
      </View>
      <Card style={{ marginTop: 26 }}>
        <Row front={<ClockIcon color={colors.white} size={21} />} title={`Everything resets on ${shortDay(m.resets)}`} line="You keep every club you’ve collected" />
      </Card>
    </>
  );
}

const s = StyleSheet.create({ coin: { height: 88, borderRadius: 24, alignItems: "center", justifyContent: "center" } });
