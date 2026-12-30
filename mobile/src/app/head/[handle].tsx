import { LinearGradient } from "expo-linear-gradient";
import { router, useLocalSearchParams, type Href } from "expo-router";
import { useState } from "react";
import { Pressable, View } from "react-native";
import { useUserId } from "@/lib/auth";
import { getHeadToHead, type HeadToHead } from "@/lib/compete";
import { recordLine, resultLine, restLine, runLine } from "@/lib/compete-words";
import { useLoad } from "@/lib/data";
import { openHunter } from "@/lib/hunter";
import { clubPins, photoOf, useNear } from "@/lib/near";
import { callOf, cap, longDay } from "@/lib/plan-words";
import { inWords } from "@/lib/visit";
import { awayLine } from "@/lib/when-words";
import { colors, fonts } from "@/theme";
import { ChevronRight, Face } from "@/ui/club";
import { FormRow, HeatPage, PairFaces, Result, ShareGlass, Split, Switch, Versus } from "@/ui/compete";
import { Button, ErrorNote, Loading, Txt, tap } from "@/ui/kit";
import { Card, Row } from "@/ui/Page";
import { SAND, SOFT } from "@/ui/plan";
import { Hunter } from "@/ui/podium";
import { noWidow } from "@/ui/quest";
import { SharePreview, type Moment } from "@/ui/SharePicture";
import { Thumb } from "@/ui/when";

const TABS = [["matches", "Matches"], ["hunt", "The Hunt"]] as const;
type Tab = "matches" | "hunt";

/** You against one other player: on court, and on The Hunt. */
export default function HeadScreen() {
  const { handle } = useLocalSearchParams<{ handle: string }>();
  const uid = useUserId();
  const near = useNear();
  const [tab, setTab] = useState<Tab>("matches");
  const [share, setShare] = useState<Moment | null>(null);
  const load = useLoad(() => (uid && near.ready ? getHeadToHead(handle, near.at) : Promise.resolve(undefined)), [uid, handle, near.ready]);
  const h = load.data;
  if (!h)
    return (
      <HeatPage title="Head-to-head" home="/compete">
        {load.error ? <ErrorNote message={load.error} onRetry={load.reload} /> : load.loading || h === undefined ? <Loading /> : <Txt v="title" style={{ textAlign: "center", marginTop: 60 }}>{noWidow("This Hunter keeps their profile private")}</Txt>}
      </HeatPage>
    );
  const them = callOf(h.them);
  const played = h.against.w + h.against.d + h.against.l;
  const start = (): Href => (h.crew_mate ? { pathname: "/start-match", params: { against: h.them.handle } } : { pathname: "/start-match", params: { rival: String(h.their_crew!.id), name: h.their_crew!.name, against: h.them.handle } });
  const clubs = h.hunt?.clubs ?? [];
  const bar =
    tab === "hunt" && clubs.length ? (
      <Button label="See them on the map" onPress={() => router.navigate("/map")} style={{ borderRadius: 28 }} />
    ) : h.crew_mate || (h.can_challenge && h.their_crew) ? (
      <Button label={h.crew_mate ? `Play ${them}${played ? " again" : ""}` : `Challenge ${them}`} onPress={() => router.push(start())} style={{ borderRadius: 28 }} />
    ) : (
      <Button label="Plan a game" onPress={() => router.push({ pathname: "/plan", params: h.them.friend ? { who: h.them.handle } : {} })} style={{ borderRadius: 28 }} />
    );
  return (
    <>
      <HeatPage title="Head-to-head" home="/compete" lit={660} right={played ? <ShareGlass label="Share your record" onPress={() => setShare({ kind: "fixture", us: "Me", them, score: [h.against.w, h.against.l], people: [h.me, h.them] })} /> : undefined} bar={bar}>
        <View style={{ alignItems: "center", marginBottom: 14 }}>
          <Switch options={TABS} value={tab} onPick={setTab} />
        </View>
        {tab === "matches" ? <Matches h={h} them={them} played={played} /> : <Hunt h={h} them={them} />}
      </HeatPage>
      {share ? <SharePreview moment={share} onClose={() => setShare(null)} /> : null}
    </>
  );
}

function Matches({ h, them, played }: { h: HeadToHead; them: string; played: number }) {
  const a = h.against;
  const latest = h.latest[0];
  const fig = (p: HeadToHead["me"]) => (
    <View style={{ height: 190, overflow: "hidden", alignItems: "center" }}>
      <Hunter handle={p.handle} full={p.full} height={264} />
    </View>
  );
  const name = (t: string) => (
    <Txt style={{ width: 84, textAlign: "center", fontFamily: fonts.bodySemi }} numberOfLines={2}>
      {t}
    </Txt>
  );
  const together = h.together.w + h.together.d + h.together.l;
  return (
    <>
      <View>
        <View style={{ flexDirection: "row", justifyContent: "space-around" }}>
          {fig(h.me)}
          <Pressable onPress={() => openHunter(h.them.handle)} accessibilityRole="button" accessibilityLabel={`${them}’s profile`}>
            {fig(h.them)}
          </Pressable>
        </View>
        <LinearGradient pointerEvents="none" colors={["rgba(24,5,2,0)", "#180502"]} style={{ position: "absolute", left: -16, right: -16, bottom: 0, height: 90 }} />
      </View>
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 6, backgroundColor: "#180502", marginHorizontal: -16 }}>
        <View style={{ width: 16 }} />
        {name("You")}
        <Versus us={a.w} them={a.l} style={{ flex: 1 }} />
        {name(them)}
        <View style={{ width: 16 }} />
      </View>
      <View style={{ alignItems: "center", backgroundColor: "#180502", marginHorizontal: -16, paddingBottom: 18 }}>
        <LinearGradient pointerEvents="none" colors={["#180502", "rgba(24,5,2,0)"]} style={{ position: "absolute", left: 0, right: 0, top: "100%", height: 220 }} />
        <Txt style={{ fontFamily: fonts.bodySemi, marginTop: 2 }}>{!played ? "You haven’t played each other yet" : (runLine(h.run, them) ?? restLine({ d: a.d, l: 0 }))}</Txt>
        {a.last.length ? (
          <View style={{ flexDirection: "row", alignItems: "center", gap: 10, marginTop: 12 }}>
            <Txt style={{ fontSize: 14.5, color: SAND }}>{played <= a.last.length ? (played === 1 ? "Just the one" : `All ${inWords(played)}`) : "Last five"}</Txt>
            <FormRow form={a.last} size={24} gap={5} />
          </View>
        ) : null}
      </View>
      {played ? (
        <Card style={{ paddingBottom: 18 }}>
          <Split us={a.sets[0]} them={a.sets[1]} label="Sets" />
          <Split us={a.games[0]} them={a.games[1]} label="Games" />
          {a.deciders[0] + a.deciders[1] ? <Split us={a.deciders[0]} them={a.deciders[1]} label="Deciders" /> : null}
        </Card>
      ) : null}
      {latest ? (
        <Card style={{ marginTop: 10 }}>
          <Row front={<Result r={latest.r} size={34} />} title={resultLine({ result: latest.r === "w" ? "won" : latest.r === "l" ? "lost" : "draw", sets: latest.sets, finished: latest.finished })} line={longDay(latest.day)} right={<ChevronRight color={SAND} />} onPress={() => router.push(latest.src !== "game" ? { pathname: "/match/[id]", params: { id: latest.ref } } : { pathname: "/game/[id]", params: { id: latest.ref } })} />
        </Card>
      ) : null}
      {together ? (
        <Card style={{ marginTop: 10 }}>
          <Row front={<PairFaces people={[h.me, h.them]} size={36} />} title="On the same side" line={recordLine(h.together)} right={<FormRow form={h.together.last.slice(-4)} size={22} gap={4} />} />
        </Card>
      ) : null}
    </>
  );
}

function Hunt({ h, them }: { h: HeadToHead; them: string }) {
  const pins = useLoad(clubPins);
  const x = h.hunt;
  if (!x) return <Txt v="title" style={{ textAlign: "center", marginTop: 60 }}>{noWidow(`${them} keeps their Hunt private`)}</Txt>;
  const rows: [string, number, number][] = [
    ["Level", x.me.level, x.them.level],
    // Nobody has any until Seasons start.
    ...(x.me.season || x.them.season ? [["Season points", x.me.season, x.them.season] as [string, number, number]] : []),
    ["Clubs", x.me.clubs, x.them.clubs],
    ["Quests", x.me.quests, x.them.quests],
    ["Crowns", x.me.crowns, x.them.crowns],
  ];
  return (
    <>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 14, marginBottom: 14 }}>
        <Face handle={h.me.handle} head={h.me.head} size={52} ground="#7A3216" />
        <Txt style={{ flex: 1, fontFamily: fonts.bodySemi, fontSize: 18 }}>You</Txt>
        <Txt style={{ fontFamily: fonts.bodySemi, fontSize: 18 }}>{them}</Txt>
        <Face handle={h.them.handle} head={h.them.head} size={52} ground="#7A3216" />
      </View>
      <Card style={{ paddingBottom: 18 }}>
        {rows.map(([l, a, b]) => (
          <Split key={l} us={a} them={b} label={l} />
        ))}
      </Card>
      {x.missing ? (
        <>
          <Txt style={{ fontFamily: fonts.display, fontSize: 19, lineHeight: 24, marginTop: 26, marginBottom: 12 }} accessibilityRole="header">
            {`${cap(inWords(x.missing))} ${x.missing === 1 ? "club" : "clubs"} ${them} has and you don’t`}
          </Txt>
          <View style={{ gap: 10 }}>
            {x.clubs.map((c) => (
              <Pressable
                key={c.slug}
                onPress={() => {
                  tap();
                  router.push({ pathname: "/plan", params: { club: c.slug } });
                }}
                accessibilityRole="button"
                accessibilityLabel={`${c.name}. Plan a game here`}
                style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 14, borderRadius: 26, padding: 8, paddingRight: 16, backgroundColor: colors.card, opacity: pressed ? 0.8 : 1 })}
              >
                <Thumb photo={photoOf(pins.data, c.slug)} name={c.name} size={62} />
                <View style={{ flex: 1 }}>
                  <Txt style={{ fontFamily: fonts.bodySemi, fontSize: 16.5 }} numberOfLines={1}>
                    {c.name}
                  </Txt>
                  <Txt style={{ fontSize: 14.5, color: SAND }}>{awayLine(c.town, c.metres)}</Txt>
                </View>
                <Txt style={{ fontFamily: fonts.bodySemi, fontSize: 15 }}>Plan</Txt>
                <ChevronRight color={SAND} />
              </Pressable>
            ))}
          </View>
        </>
      ) : (
        <Txt style={{ textAlign: "center", color: SOFT, marginTop: 22 }}>{`You’ve been to every club ${them} has.`}</Txt>
      )}
    </>
  );
}
