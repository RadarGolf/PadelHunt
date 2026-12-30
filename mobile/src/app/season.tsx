import { LinearGradient } from "expo-linear-gradient";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Pressable, StyleSheet, useWindowDimensions, View } from "react-native";
import Animated from "react-native-reanimated";
import { useUserId } from "@/lib/auth";
import { getSeasonBoard, type SeasonBoard, type SeasonRow } from "@/lib/compete";
import { place, plural, prizeRows } from "@/lib/compete-words";
import { useLoad } from "@/lib/data";
import { openHunter } from "@/lib/hunter";
import { callOf } from "@/lib/plan-words";
import { inWords } from "@/lib/visit";
import { fonts } from "@/theme";
import { HeatPage, RankRow, ShareGlass, Sheet, Switch } from "@/ui/compete";
import { Button, ErrorNote, Loading, Txt } from "@/ui/kit";
import { rise } from "@/ui/motion";
import { Card, Rule } from "@/ui/Page";
import { SAND, SOFT } from "@/ui/plan";
import { Hunter } from "@/ui/podium";
import { noWidow } from "@/ui/quest";
import { SharePreview, type Moment } from "@/ui/SharePicture";

const VIEWS = [["county", "County"], ["app", "App-wide"]] as const;
type Scope = "county" | "app";

/** The Season's table: your county, or everyone. */
export default function SeasonTable() {
  const params = useLocalSearchParams<{ show?: Scope }>();
  const uid = useUserId();
  const [scope, setScope] = useState<Scope>(params.show === "app" ? "app" : "county");
  const county = useLoad(() => (uid ? getSeasonBoard("county") : Promise.resolve(null)), [uid]);
  const app = useLoad(() => (uid ? getSeasonBoard("app") : Promise.resolve(null)), [uid]);
  const [share, setShare] = useState<Moment | null>(null);
  const load = scope === "county" ? county : app;
  const b = load.data;
  const moment: Moment | null = b?.me?.rank ? { kind: "place", place: place(b.me.rank), of: "This Season", line: b.area ?? "Everyone on PadelHunt", sub: `${plural(b.me.points, "point")}, ${plural(b.me.clubs, "new club")}` } : null;
  return (
    <>
      <HeatPage
        home="/compete"
        mid={<Switch options={VIEWS} value={scope} onPick={setScope} />}
        right={moment ? <ShareGlass label="Share your place" onPress={() => setShare(moment)} /> : undefined}
        lit={680}
        at={0.22}
        bar={!b ? undefined : b.needs_home ? <Button label="Pick your home town" onPress={() => router.push("/home-town")} style={{ borderRadius: 28 }} /> : <Button label="See your Season" onPress={() => router.push("/my-season")} style={{ borderRadius: 28 }} />}
      >
        {load.error ? <ErrorNote message={load.error} onRetry={load.reload} /> : null}
        {!b && load.loading ? <Loading /> : null}
        {load.data === null && !load.loading && !load.error ? (
          <Txt v="title" style={{ textAlign: "center", marginTop: 80 }}>
            Seasons haven’t started yet
          </Txt>
        ) : b?.needs_home ? (
          <Txt v="title" style={{ textAlign: "center", marginTop: 80 }}>
            {noWidow("Pick your home town to join your county’s table")}
          </Txt>
        ) : b ? (
          scope === "county" ? <County b={b} /> : <Everyone b={b} />
        ) : null}
      </HeatPage>
      {share ? <SharePreview moment={share} onClose={() => setShare(null)} /> : null}
    </>
  );
}

const Top = ({ title, b }: { title: string; b: SeasonBoard }) => (
  <View style={{ alignItems: "center" }}>
    <Txt v="display" style={{ fontSize: 28, lineHeight: 33, textAlign: "center" }} numberOfLines={1} adjustsFontSizeToFit accessibilityRole="header">
      {title}
    </Txt>
    <Txt style={{ fontSize: 15, color: SOFT }}>{b.season.last_day ? "Last day of the Season" : b.weeks_left <= 1 ? "The last week of the Season" : `${b.weeks_left} weeks left this Season`}</Txt>
    {b.with.length ? <Txt style={{ fontSize: 14.5, color: SOFT, textAlign: "center" }} numberOfLines={2}>{`With ${b.with.join(" and ")}`}</Txt> : null}
  </View>
);

const Row = ({ r, line, rounded }: { r: SeasonRow; line?: string; rounded?: boolean }) => (
  <RankRow rank={r.rank} face={r} name={callOf(r)} under={line ?? plural(r.clubs, "new club")} end={r.points} hot={r.me || rounded} height={62} label={`${r.rank ?? "Not placed"}. ${callOf(r)}. ${plural(r.points, "point")}`} onPress={r.me || !r.handle ? undefined : () => openHunter(r.handle)} />
);

const HEIGHT = [88, 116, 74];
function County({ b }: { b: SeasonBoard }) {
  const { width } = useWindowDimensions();
  const tall = Math.min(204, width * 0.5);
  const order = [b.rows[1], b.rows[0], b.rows[2]];
  const rest = b.rows.slice(3);
  const mine = b.me && !b.rows.some((r) => r.me) ? b.me : null;
  return (
    <>
      <Top title={b.area ?? "Your county"} b={b} />
      {b.rows.length ? (
        <View style={{ flexDirection: "row", alignItems: "flex-end", gap: 2, marginTop: 12 }}>
          {order.map((r, i) => (
            <Animated.View key={i} entering={rise(i === 1 ? 0 : 160)} style={{ flex: 1, alignItems: "center" }}>
              {r ? (
                <Pressable disabled={r.me || !r.handle} onPress={() => openHunter(r.handle)} accessibilityRole="button" accessibilityLabel={`${place(r.rank ?? i + 1)}. ${callOf(r)}. ${plural(r.points, "point")}`} style={{ marginBottom: -8, zIndex: 2 }}>
                  <Hunter handle={r.handle || r.name || "?"} full={r.full} height={tall} />
                </Pressable>
              ) : null}
              <LinearGradient colors={i === 1 ? ["#F16001", "#A93101"] : ["#8E1402", "#5A0E02"]} style={{ width: "100%", height: HEIGHT[i], borderTopLeftRadius: 22, borderTopRightRadius: 22, alignItems: "center", justifyContent: "center" }}>
                <Txt style={{ fontFamily: fonts.display, fontSize: 26, lineHeight: 31 }}>{r ? r.points : "–"}</Txt>
                <Txt style={{ fontFamily: fonts.bodySemi, fontSize: 14.5 }} numberOfLines={1}>
                  {r ? callOf(r) : "Free"}
                </Txt>
              </LinearGradient>
            </Animated.View>
          ))}
        </View>
      ) : (
        <Txt v="title" style={{ textAlign: "center", marginVertical: 80 }}>
          {noWidow("Nobody’s scored yet. Bag a club to go first.")}
        </Txt>
      )}
      {rest.length || mine ? (
        <Sheet style={{ borderTopLeftRadius: 0, borderTopRightRadius: 0, backgroundColor: "#160C09" }}>
          {rest.map((r, i) => (
            <Row key={r.handle || i} r={r} />
          ))}
          {mine ? <Row r={mine} line={b.private ? "Only you see this" : undefined} /> : null}
        </Sheet>
      ) : null}
      {b.prizes && b.area ? <Txt style={{ fontFamily: fonts.bodySemi, fontSize: 15, textAlign: "center", marginTop: 16 }}>{`The top 10 win a ${b.area} Trophy Coin.`}</Txt> : null}
    </>
  );
}

function Everyone({ b }: { b: SeasonBoard }) {
  const first = b.rows[0];
  const next = b.rows.slice(1, 10);
  const off = first && b.me ? first.points - b.me.points : 0;
  return (
    <>
      <Top title="Everyone on PadelHunt" b={b} />
      {first ? (
        <View style={{ flexDirection: "row", alignItems: "center", marginTop: 6 }}>
          <View style={{ width: "42%", alignItems: "center", marginBottom: -4 }}>
            <Hunter handle={first.handle || first.name || "?"} full={first.full} height={240} />
          </View>
          <View style={{ flex: 1, paddingLeft: 8 }}>
            <Txt style={{ fontFamily: fonts.display, fontSize: 66, lineHeight: 74, letterSpacing: -3 }}>{first.points}</Txt>
            <Txt style={{ fontFamily: fonts.bodySemi, fontSize: 18 }}>{first.me ? "You lead" : `${callOf(first)} leads`}</Txt>
            <Txt style={{ fontSize: 15, color: SOFT }}>{`${plural(first.clubs, "new club")}${b.countries > 1 ? ` in ${inWords(b.countries)} countries` : ""}`}</Txt>
          </View>
        </View>
      ) : (
        <Txt v="title" style={{ textAlign: "center", marginVertical: 80 }}>
          {noWidow("Nobody’s scored yet. Bag a club to go first.")}
        </Txt>
      )}
      {b.prizes ? (
        <Card style={{ backgroundColor: "#160C09" }}>
          <Txt style={{ fontFamily: fonts.bodySemi, fontSize: 15, color: SAND, paddingTop: 14, paddingBottom: 4 }}>What the top 10 win in Shop Coins</Txt>
          {prizeRows(b.shop_coins).map(([who, n], i) => (
            <View key={who} accessible accessibilityLabel={`${who}: ${n} Shop Coins`}>
              {i ? <Rule /> : null}
              <View style={s.prize}>
                <Txt style={{ flex: 1, fontFamily: fonts.bodySemi }}>{who}</Txt>
                <Txt style={{ fontFamily: fonts.bodySemi, fontVariant: ["tabular-nums"] }}>{n.toLocaleString("en-GB")}</Txt>
              </View>
            </View>
          ))}
        </Card>
      ) : null}
      {b.me && !b.rows.some((r) => r.me) ? (
        <View style={{ marginTop: 12 }}>
          <Row r={b.me} rounded line={b.private ? "Only you see this" : `${plural(b.me.clubs, "new club")}${off > 0 ? `, ${plural(off, "point")} off the top` : ""}`} />
        </View>
      ) : null}
      {next.length ? (
        <Sheet style={{ marginTop: 12, backgroundColor: "#160C09" }}>
          {next.map((r, i) => (
            <Row key={r.handle || i} r={r} />
          ))}
        </Sheet>
      ) : null}
    </>
  );
}

const s = StyleSheet.create({ prize: { flexDirection: "row", alignItems: "center", minHeight: 47 } });
