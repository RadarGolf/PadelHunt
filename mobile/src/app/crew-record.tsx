import { router } from "expo-router";
import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { useUserId } from "@/lib/auth";
import { getCrewRecord, type CrewRecord } from "@/lib/compete";
import { plural, restLine } from "@/lib/compete-words";
import { useLoad } from "@/lib/data";
import { callOf } from "@/lib/plan-words";
import { inWords } from "@/lib/visit";
import { fonts } from "@/theme";
import { Face } from "@/ui/club";
import { FormRow, HeatPage, ShareGlass } from "@/ui/compete";
import { Button, ErrorNote, Loading, Txt, tap } from "@/ui/kit";
import { Card, Rule } from "@/ui/Page";
import { SAND } from "@/ui/plan";
import { noWidow } from "@/ui/quest";
import { SharePreview, type Moment } from "@/ui/SharePicture";

/** You against, and beside, everyone in your Crew. */
export default function CrewRecordScreen() {
  const uid = useUserId();
  const [share, setShare] = useState<Moment | null>(null);
  const load = useLoad(() => (uid ? getCrewRecord() : Promise.resolve(null)), [uid]);
  const r = load.data;
  const played = r ? r.w + r.d + r.l : 0;
  return (
    <>
      <HeatPage
        title="Your record"
        home="/crew-table"
        right={r && played ? <ShareGlass label="Share your record" onPress={() => setShare({ kind: "place", place: String(r.w), of: r.w === 1 ? "win" : "wins", line: "In my Crew", sub: restLine(r) })} /> : undefined}
        bar={<Button label="Start a Crew Match" onPress={() => router.push("/start-match")} style={{ borderRadius: 28 }} />}
      >
        {r ? <Record r={r} /> : load.error ? <ErrorNote message={load.error} onRetry={load.reload} /> : load.loading ? <Loading /> : <Txt v="title" style={{ textAlign: "center", marginTop: 60 }}>{noWidow("You need a Crew first")}</Txt>}
      </HeatPage>
      {share ? <SharePreview moment={share} onClose={() => setShare(null)} /> : null}
    </>
  );
}

function Record({ r }: { r: CrewRecord }) {
  const best = (label: string, p: { handle: string; head: string | null; name: string | null; me: boolean } | null, line: string) =>
    p ? (
      <View style={s.best} accessible accessibilityLabel={`${label}: ${callOf(p)}. ${line}`}>
        <Txt style={{ fontFamily: fonts.bodySemi, fontSize: 14.5, color: SAND }}>{label}</Txt>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 10, marginTop: 8 }}>
          <Face handle={p.handle} head={p.head} size={40} ground="#7A3216" />
          <View style={{ flex: 1 }}>
            <Txt style={{ fontFamily: fonts.bodySemi, fontSize: 16.5 }} numberOfLines={1}>
              {callOf(p)}
            </Txt>
            <Txt style={{ fontSize: 14.5, color: SAND }} numberOfLines={1}>
              {line}
            </Txt>
          </View>
        </View>
      </View>
    ) : null;
  const rest = restLine(r);
  const t = r.toughest;
  return (
    <>
      <View style={{ alignItems: "center", marginBottom: 20 }}>
        <Txt style={{ fontFamily: fonts.display, fontSize: 58, lineHeight: 66, letterSpacing: -3 }}>{plural(r.w, "win")}</Txt>
        <Txt style={{ fontFamily: fonts.bodySemi }}>{rest ?? (r.w ? "No losses yet" : "Nothing played yet")}</Txt>
      </View>
      {r.partner || t ? (
        <View style={{ flexDirection: "row", gap: 8, marginBottom: 14 }}>
          {best("Best partner", r.partner, r.partner ? (r.partner.won === r.partner.played ? (r.partner.won === 2 ? "Won both" : r.partner.won === 1 ? "Won your only one" : `Won all ${inWords(r.partner.won)}`) : `Won ${inWords(r.partner.won)} of ${inWords(r.partner.played)}`) : "")}
          {best("Toughest to beat", t, t ? `Beat you ${t.beat_me === 1 ? "once" : t.beat_me === 2 ? "twice" : `${inWords(t.beat_me)} times`}` : "")}
        </View>
      ) : null}
      <Card style={{ backgroundColor: "#160C09" }}>
        <View style={s.row}>
          <Txt style={[s.head, { flex: 1 }]}>Crew mate</Txt>
          <Txt style={[s.head, { width: 70, textAlign: "center" }]}>Against</Txt>
          <Txt style={[s.head, { width: 92, textAlign: "center" }]}>Together</Txt>
        </View>
        {r.mates.map((m) => (
          <View key={m.handle}>
            <Rule />
            <Pressable
              onPress={() => {
                tap();
                router.push({ pathname: "/head/[handle]", params: { handle: m.handle } });
              }}
              accessibilityRole="button"
              accessibilityLabel={`${callOf(m)}. ${m.against.w} to ${m.against.l} against`}
              accessibilityHint="Opens your head-to-head"
              style={({ pressed }) => [s.row, { minHeight: 68, opacity: pressed ? 0.75 : 1 }]}
            >
              <Face handle={m.handle} head={m.head} size={42} ground="#7A3216" />
              <Txt style={{ flex: 1, fontFamily: fonts.bodySemi, fontSize: 16.5 }} numberOfLines={1}>
                {callOf(m)}
              </Txt>
              <Txt style={{ width: 70, textAlign: "center", fontFamily: fonts.bodySemi, fontSize: 17 }}>{m.against.w + m.against.d + m.against.l ? `${m.against.w} to ${m.against.l}` : "–"}</Txt>
              <View style={{ width: 92, alignItems: "center" }}>{m.together.length ? <FormRow form={m.together.slice(-4)} size={20} /> : <Txt style={{ color: SAND }}>–</Txt>}</View>
            </Pressable>
          </View>
        ))}
      </Card>
    </>
  );
}

const s = StyleSheet.create({
  best: { flex: 1, borderRadius: 24, padding: 14, backgroundColor: "#160C09" },
  row: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 46 },
  head: { fontSize: 14.5, color: SAND },
});
