import { LinearGradient } from "expo-linear-gradient";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { useWindowDimensions, View } from "react-native";
import { useUserId } from "@/lib/auth";
import { getCrewHead, type CrewHead } from "@/lib/compete";
import { Count, plural } from "@/lib/compete-words";
import { useLoad } from "@/lib/data";
import { callOf, cap } from "@/lib/plan-words";
import { inWords } from "@/lib/visit";
import { fonts } from "@/theme";
import { FormRow, HeatPage, PairFaces, ShareGlass, Split, Versus } from "@/ui/compete";
import { Button, ErrorNote, Loading, Txt } from "@/ui/kit";
import { Card, Rule } from "@/ui/Page";
import { SAND } from "@/ui/plan";
import { ART, Hunter } from "@/ui/podium";
import { noWidow } from "@/ui/quest";
import { SharePreview, type Moment } from "@/ui/SharePicture";

/** Your Crew against one Rival, over every match you've played. */
export default function HeadCrew() {
  const id = Number(useLocalSearchParams<{ id: string }>().id);
  const { width } = useWindowDimensions();
  const uid = useUserId();
  const [share, setShare] = useState<Moment | null>(null);
  const load = useLoad(() => (uid ? getCrewHead(id) : Promise.resolve(null)), [uid, id]);
  const h = load.data;
  if (!h)
    return (
      <HeatPage title="Head-to-head" home="/crew-table?show=rivals">
        {load.error ? <ErrorNote message={load.error} onRetry={load.reload} /> : load.loading ? <Loading /> : <Txt v="title" style={{ textAlign: "center", marginTop: 60 }}>{noWidow("This Crew isn’t one of your Rivals")}</Txt>}
      </HeatPage>
    );
  const played = h.w + h.d + h.l;
  const tall = 236;
  const four = [...h.us.people.slice(0, 2), ...h.them.people.slice(0, 2)];
  const mid = (i: number) => (width - 32) * [0.17, 0.36, 0.64, 0.83][i]!;
  return (
    <>
      <HeatPage
        title="Head-to-head"
        home="/crew-table?show=rivals"
        lit={660}
        right={played ? <ShareGlass label="Share your record" onPress={() => setShare({ kind: "fixture", us: h.us.name, them: h.them.name, score: [h.w, h.l], people: h.us.people.slice(0, 3) })} /> : undefined}
        bar={<Button label={played ? "Play them again" : "Play them"} onPress={() => router.push({ pathname: "/start-match", params: { rival: String(id), name: h.them.name } })} style={{ borderRadius: 28 }} />}
      >
        <View style={{ height: tall }}>
          {four.map((p, i) => {
            const at = i < h.us.people.slice(0, 2).length ? i : i - h.us.people.slice(0, 2).length + 2;
            return (
              <View key={`${p.handle}${i}`} style={{ position: "absolute", left: mid(at) - (tall * ART) / 2 }}>
                <Hunter handle={p.handle || p.name || "?"} full={p.full} height={tall} />
              </View>
            );
          })}
          <LinearGradient pointerEvents="none" colors={["rgba(24,5,2,0)", "#180502"]} style={{ position: "absolute", left: -16, right: -16, bottom: 0, height: 70 }} />
        </View>
        <View style={{ backgroundColor: "#180502", marginHorizontal: -16, paddingHorizontal: 16, paddingBottom: 18, alignItems: "center" }}>
          <LinearGradient pointerEvents="none" colors={["#180502", "rgba(24,5,2,0)"]} style={{ position: "absolute", left: 0, right: 0, top: "100%", height: 220 }} />
          <View style={{ flexDirection: "row", alignItems: "center" }}>
            <Name t={h.us.name} />
            <Versus us={h.w} them={h.l} style={{ flex: 1 }} />
            <Name t={h.them.name} />
          </View>
          <Txt style={{ fontFamily: fonts.bodySemi, marginTop: 2 }}>{!played ? "No matches yet" : h.d ? Count(h.d, "draw") : `${Count(played, "match", "matches")} played`}</Txt>
          {h.last.length ? (
            <View style={{ flexDirection: "row", alignItems: "center", gap: 10, marginTop: 12 }}>
              <Txt style={{ fontSize: 14.5, color: SAND }}>{played <= h.last.length ? "So far" : "Last five"}</Txt>
              <FormRow form={h.last} size={24} gap={5} />
            </View>
          ) : null}
        </View>
        <Card style={{ paddingBottom: 16 }}>
          {played ? <Split us={h.sets[0]} them={h.sets[1]} label="Sets" /> : null}
          <Split us={h.clubs[0]} them={h.clubs[1]} label="Clubs collected" />
          <Txt style={{ fontSize: 14.5, textAlign: "center", marginTop: 12 }}>{`${cap(inWords(h.only_us))} only you have, ${inWords(h.only_them)} only they have`}</Txt>
        </Card>
        <Best h={h} />
      </HeatPage>
      {share ? <SharePreview moment={share} onClose={() => setShare(null)} /> : null}
    </>
  );
}

const Name = ({ t }: { t: string }) => (
  <Txt style={{ width: 96, textAlign: "center", fontFamily: fonts.bodySemi }} numberOfLines={2}>
    {t}
  </Txt>
);

type Cell = { faces: CrewHead["us"]["people"]; top: string; under: string } | null;
function Best({ h }: { h: CrewHead }) {
  const scorer = (p: CrewHead["top"][0]): Cell => p && { faces: [p], top: callOf(p), under: plural(p.pts, "point") };
  const pair = (p: CrewHead["pairs"][0]): Cell => p && { faces: p.players, top: plural(p.wins, "win"), under: p.players.map((x) => callOf(x)).join(", ") };
  const rows: [string, Cell, Cell][] = [
    ["Top scorer", scorer(h.top[0]), scorer(h.top[1])],
    ["Strongest pair", pair(h.pairs[0]), pair(h.pairs[1])],
  ];
  const some = rows.filter(([, a, b]) => a || b);
  if (!some.length) return null;
  const cell = (c: Cell, right?: boolean) => (
    <View style={{ flex: 1, flexDirection: right ? "row-reverse" : "row", alignItems: "center", gap: 6 }}>
      {c ? (
        <>
          <PairFaces people={c.faces} size={34} />
          <View style={{ flexShrink: 1 }}>
            <Txt style={{ fontFamily: fonts.bodySemi, fontSize: 15, textAlign: right ? "right" : "left" }} numberOfLines={1}>
              {c.top}
            </Txt>
            <Txt style={{ fontSize: 14, color: SAND, textAlign: right ? "right" : "left" }} numberOfLines={1}>
              {c.under}
            </Txt>
          </View>
        </>
      ) : (
        <Txt style={{ color: SAND }}>None yet</Txt>
      )}
    </View>
  );
  return (
    <Card style={{ marginTop: 10, paddingHorizontal: 12 }}>
      {some.map(([l, a, b], i) => (
        <View key={l}>
          {i ? <Rule /> : null}
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6, minHeight: 66 }}>
            {cell(a)}
            <Txt style={{ fontSize: 14, color: SAND, textAlign: "center", width: 72 }}>{l}</Txt>
            {cell(b, true)}
          </View>
        </View>
      ))}
    </Card>
  );
}
