import { router } from "expo-router";
import { useState } from "react";
import { ScrollView, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useUserId } from "@/lib/auth";
import { getLeague, getPlayers } from "@/lib/compete";
import { finishedIn, place } from "@/lib/compete-words";
import { useLoad } from "@/lib/data";
import { colors } from "@/theme";
import { PinnedBar } from "@/ui/club";
import { WinTitle } from "@/ui/compete";
import { ShareIcon } from "@/ui/icons";
import { Button, ErrorNote, Loading, Txt } from "@/ui/kit";
import { Heat } from "@/ui/light";
import { goBack } from "@/ui/Page";
import { LineUp, SOFT } from "@/ui/plan";
import { SharePreview } from "@/ui/SharePicture";
import { LeagueRows } from "./league";

const MEDAL = ["gold", "silver", "bronze"];

/** The League's over: where your Crew came. */
export default function LeagueWon() {
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const uid = useUserId();
  const [sharing, setSharing] = useState(false);
  const load = useLoad(async () => {
    const l = uid ? await getLeague() : null;
    return l && l.us && l.rows ? { l, people: await getPlayers(l.us) } : null;
  }, [uid]);
  const d = load.data;
  const us = d?.l.rows?.find((r) => r.ours);
  if (!d || !us)
    return (
      <View style={{ flex: 1, backgroundColor: colors.black, justifyContent: "center", padding: 20, gap: 16 }}>
        {load.error ? <ErrorNote message={load.error} onRetry={load.reload} /> : load.loading ? <Loading /> : <Button label="Back to Compete" onPress={() => goBack("/compete")} />}
      </View>
    );
  const lines = us.rank === 1 ? ["Your Crew", `wins ${d.l.city}`] : [finishedIn(us.rank), d.l.city];
  const medal = MEDAL[us.rank - 1];
  return (
    <View style={{ flex: 1, backgroundColor: colors.black }}>
      <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + 120 }}>
        <Heat height={insets.top + 620} at={0.42} />
        <View style={{ paddingTop: insets.top + 30, alignItems: "center" }}>
          <WinTitle lines={lines} />
          <View>
            <LineUp people={d.people.slice(0, 4)} height={Math.min(330, height * 0.38)} tappable={false} />
          </View>
        </View>
        <View style={{ paddingHorizontal: 16, marginTop: 10 }}>
          <LeagueRows l={d.l} most={3} />
          <Txt style={{ textAlign: "center", color: SOFT, marginTop: 18 }}>{medal ? `Your Crew wins a ${medal} Trophy\nCoin and PadelHunt prizes.` : `You came ${place(us.rank)}.`}</Txt>
        </View>
      </ScrollView>
      <PinnedBar>
        <Button kind="secondary" label="Share" icon={<ShareIcon color={colors.white} />} onPress={() => setSharing(true)} style={{ flex: 2, borderRadius: 28 }} />
        <Button label="See the table" onPress={() => router.dismissTo("/league")} style={{ flex: 3, borderRadius: 28 }} />
      </PinnedBar>
      {sharing ? <SharePreview moment={{ kind: "season", title: us.rank === 1 ? `We win ${d.l.city}` : `${place(us.rank)} in ${d.l.city}`, season: `${d.l.city} City League`, crew: us.name, people: d.people.slice(0, 4).map((p) => ({ handle: p.handle, me: p.me, full: p.full })) }} onClose={() => setSharing(false)} /> : null}
    </View>
  );
}
