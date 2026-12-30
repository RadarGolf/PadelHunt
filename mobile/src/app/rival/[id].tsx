import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Pressable, View } from "react-native";
import { useUserId } from "@/lib/auth";
import { getRivalBoard } from "@/lib/compete";
import { useLoad } from "@/lib/data";
import { londonToday } from "@/lib/streak";
import { fonts } from "@/theme";
import { Board, FormRow, HeatPage, MatchRow, PairFaces, ShareGlass, Versus } from "@/ui/compete";
import { Button, ErrorNote, Loading, Txt, tap } from "@/ui/kit";
import { Label } from "@/ui/Page";
import { SOFT } from "@/ui/plan";
import { noWidow } from "@/ui/quest";
import { SharePreview, type Moment } from "@/ui/SharePicture";

/** You against one Rival: the points, and who's won them. */
export default function RivalScreen() {
  const id = Number(useLocalSearchParams<{ id: string }>().id);
  const uid = useUserId();
  const load = useLoad(() => (uid ? getRivalBoard(id) : Promise.resolve(null)), [uid, id]);
  const [share, setShare] = useState<Moment | null>(null);
  const b = load.data;
  const today = londonToday();
  if (!b)
    return (
      <HeatPage title="Rivals" home="/crew-table?show=rivals">
        {load.error ? <ErrorNote message={load.error} onRetry={load.reload} /> : load.loading ? <Loading /> : <Txt v="title" style={{ textAlign: "center", marginTop: 60 }}>{noWidow("This Crew isn’t one of your Rivals")}</Txt>}
      </HeatPage>
    );
  const name = (t: string, right?: boolean) => (
    <Txt style={{ flex: 1, fontFamily: fonts.bodySemi, textAlign: right ? "right" : "left" }} numberOfLines={1}>
      {t}
    </Txt>
  );
  return (
    <>
      <HeatPage
        title={b.them.name}
        home="/crew-table?show=rivals"
        right={b.played ? <ShareGlass label="Share the score" onPress={() => setShare({ kind: "fixture", us: b.us.name, them: b.them.name, score: [b.ours, b.theirs], people: b.us.people.slice(0, 3) })} /> : undefined}
        bar={<Button label={b.played ? "Play them again" : "Play them"} onPress={() => router.push({ pathname: "/start-match", params: { rival: String(b.them.id), name: b.them.name } })} style={{ borderRadius: 28 }} />}
      >
        <Pressable
          onPress={() => {
            tap();
            router.push({ pathname: "/head-crew/[id]", params: { id: String(id) } });
          }}
          accessibilityRole="button"
          accessibilityLabel={`${b.us.name} ${b.ours}, ${b.them.name} ${b.theirs}`}
          accessibilityHint="Opens your head-to-head"
          style={({ pressed }) => ({ opacity: pressed ? 0.85 : 1, paddingHorizontal: 14 })}
        >
          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingTop: 10 }}>
            <PairFaces people={b.us.people.slice(0, 2)} size={42} ring="#B52202" />
            <Versus us={b.ours} them={b.theirs} size={48} style={{ flex: 1 }} />
            <PairFaces people={b.them.people.slice(0, 2)} size={42} ring="#B52202" />
          </View>
          <View style={{ flexDirection: "row", gap: 16, marginTop: 14 }}>
            {name(b.us.name)}
            {name(b.them.name, true)}
          </View>
          {b.form.length ? (
            <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 11, marginTop: 14 }}>
              <Txt style={{ fontFamily: fonts.bodySemi, fontSize: 14.5 }}>{b.form.length === 10 ? "Last 10" : "So far"}</Txt>
              <FormRow form={b.form} size={20} gap={6} />
            </View>
          ) : null}
        </Pressable>
        {b.rows.length ? (
          <Board style={{ marginTop: 22 }} rows={b.rows} after={(r) => (r.ours ? "Your Crew" : "Their Crew")} onPick={(r) => (r.me ? router.push({ pathname: "/head-crew/[id]", params: { id: String(id) } }) : router.push({ pathname: "/head/[handle]", params: { handle: r.handle } }))} />
        ) : (
          <Txt style={{ color: SOFT, textAlign: "center", marginVertical: 40 }}>{b.season ? "No scores yet this Season." : "No scores yet."}</Txt>
        )}
        {b.next ? <MatchRow m={b.next} today={today} style={{ marginTop: 12 }} /> : null}
        {b.recent.length ? (
          <>
            <Label>Latest matches</Label>
            <View style={{ gap: 8 }}>
              {b.recent.slice(0, 5).map((m) => (
                <MatchRow key={m.id} m={m} today={today} />
              ))}
            </View>
          </>
        ) : null}
      </HeatPage>
      {share ? <SharePreview moment={share} onClose={() => setShare(null)} /> : null}
    </>
  );
}
