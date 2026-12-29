import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { ScrollView, useWindowDimensions, View } from "react-native";
import Animated from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useUserId } from "@/lib/auth";
import { getCrewBoard, getMatch, getRivalBoard, type Match } from "@/lib/compete";
import { place, placeLine, plural, setsLine, takeIt, whoWon } from "@/lib/compete-words";
import { useLoad } from "@/lib/data";
import { colors, fonts } from "@/theme";
import { PinnedBar } from "@/ui/club";
import { FormRow, WinTitle } from "@/ui/compete";
import { ShareIcon } from "@/ui/icons";
import { Button, ErrorNote, Loading, Txt } from "@/ui/kit";
import { Heat } from "@/ui/light";
import { rise } from "@/ui/motion";
import { goBack, Hot } from "@/ui/Page";
import { LineUp, SAND, SOFT } from "@/ui/plan";
import { SharePreview, type Moment } from "@/ui/SharePicture";
import { seeTable } from "./match/[id]";

/** A match that counts: who took it, and what it did to the table. */
export default function MatchWon() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const uid = useUserId();
  const [sharing, setSharing] = useState(false);
  const load = useLoad(async () => {
    const m = uid ? await getMatch(id) : null;
    if (!m || !m.sets) return null;
    return { m, rival: m.kind === "rival" ? await getRivalBoard(m.them.crew.id).catch(() => null) : null, board: m.kind === "crew" ? await getCrewBoard().catch(() => null) : null };
  }, [uid, id]);
  const d = load.data;
  if (!d)
    return (
      <View style={{ flex: 1, backgroundColor: colors.black, justifyContent: "center", padding: 20, gap: 16 }}>
        {load.error ? <ErrorNote message={load.error} onRetry={load.reload} /> : load.loading ? <Loading /> : <Button label="Back to Compete" onPress={() => goBack("/compete")} />}
      </View>
    );
  const { m, rival, board } = d;
  const won = whoWon(m.sets!, m.finished) ?? "draw";
  const people = (won === "us" ? m.us.players : won === "them" ? m.them.players : [...m.us.players, ...m.them.players]).filter((p) => !!p);
  const lines = takeIt(won, m.us.players, m.them.players);
  const gained = won === "us" ? 3 : won === "draw" ? 1 : 0;
  const me = board?.rows.find((r) => r.me);
  return (
    <View style={{ flex: 1, backgroundColor: colors.black }}>
      <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + 130 }}>
        <Heat height={insets.top + 620} at={0.42} />
        <View style={{ paddingTop: insets.top + 26, alignItems: "center" }}>
          <WinTitle lines={lines} most={29} />
          <Txt style={{ fontFamily: fonts.bodySemi, marginTop: 8 }}>{setsLine(won === "them" ? m.sets!.map(([a, b]) => [b, a]) : m.sets!)}</Txt>
          <LineUp people={people} height={Math.min(350, height * 0.4)} tappable={false} />
        </View>
        <Animated.View entering={rise(300)} style={{ marginHorizontal: 16, marginTop: 8, borderRadius: 28, padding: 18, backgroundColor: "rgba(14,7,5,0.88)" }}>
          {rival ? (
            <>
              <Txt style={{ fontFamily: fonts.bodySemi, fontSize: 14.5, color: SAND }} numberOfLines={1}>{`Against ${rival.them.name}`}</Txt>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 12 }}>
                <Txt style={{ fontFamily: fonts.display, fontSize: 42, lineHeight: 48, letterSpacing: -2 }}>{rival.ours}</Txt>
                <Txt style={{ flex: 1, fontFamily: fonts.bodySemi, fontSize: 17, marginTop: 12 }}>{`to their ${rival.theirs}`}</Txt>
                {gained ? <Up from={rival.ours - gained} /> : null}
              </View>
              <FormRow form={rival.form} size={26} gap={6} last />
            </>
          ) : me && board ? (
            <>
              <Txt style={{ fontFamily: fonts.bodySemi, fontSize: 14.5, color: SAND }}>Crew table</Txt>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginBottom: me.form.length ? 12 : 0 }}>
                <Txt style={{ fontFamily: fonts.display, fontSize: 42, lineHeight: 48, letterSpacing: -2 }}>{place(me.rank)}</Txt>
                <Txt style={{ flex: 1, fontFamily: fonts.bodySemi, marginTop: 12 }} numberOfLines={1}>
                  {placeLine(board.rows)}
                </Txt>
              </View>
              {me.form.length ? <FormRow form={me.form} size={26} gap={6} last /> : null}
            </>
          ) : (
            <Txt style={{ textAlign: "center", fontFamily: fonts.bodySemi }}>{`${plural(gained, "point")} for ${m.us.crew.name}`}</Txt>
          )}
        </Animated.View>
        {board || rival ? <Txt style={{ textAlign: "center", fontSize: 15, color: SOFT, marginTop: 18 }}>Your best six of the last 10 count.</Txt> : null}
      </ScrollView>
      <PinnedBar>
        <Button kind="secondary" label="Share" icon={<ShareIcon color={colors.white} />} onPress={() => setSharing(true)} style={{ flex: 2, borderRadius: 28 }} />
        <Button
          label="See the table"
          onPress={() => {
            if (router.canGoBack()) router.back();
            seeTable(m);
          }}
          style={{ flex: 3, borderRadius: 28 }}
        />
      </PinnedBar>
      {sharing ? <SharePreview moment={shareOf(m, rival, people)} onClose={() => setSharing(false)} /> : null}
    </View>
  );
}

const Up = ({ from }: { from: number }) => (
  <Hot style={{ height: 38, borderRadius: 19, paddingHorizontal: 14, justifyContent: "center" }}>
    <Txt style={{ fontFamily: fonts.bodySemi, fontSize: 14.5 }}>{`Up from ${from}`}</Txt>
  </Hot>
);

function shareOf(m: Match, rival: { us: { name: string }; them: { name: string }; ours: number; theirs: number } | null, people: { handle: string; me: boolean; full: string | null }[]): Moment {
  if (rival) return { kind: "fixture", us: rival.us.name, them: rival.them.name, score: [rival.ours, rival.theirs], people };
  return { kind: "season", title: takeIt(whoWon(m.sets!, m.finished) ?? "draw", m.us.players, m.them.players).join(" "), season: setsLine(whoWon(m.sets!, m.finished) === "them" ? m.sets!.map(([a, b]) => [b, a]) : m.sets!), crew: m.us.crew.name, people };
}
