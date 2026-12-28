import { router } from "expo-router";
import { useState } from "react";
import { ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useUserId } from "@/lib/auth";
import { useLoad } from "@/lib/data";
import { getCrewTable, seasonSeen } from "@/lib/league";
import { callOf } from "@/lib/plan-words";
import { colors, fonts } from "@/theme";
import { Face, PinnedBar } from "@/ui/club";
import { ShareIcon } from "@/ui/icons";
import { Button, ErrorNote, Loading, Txt } from "@/ui/kit";
import { Heat } from "@/ui/light";
import { Card, goBack, Rule, Small } from "@/ui/Page";
import { LineUp } from "@/ui/plan";
import { SharePreview } from "@/ui/SharePicture";

/** Three months of crew games, and who came out on top. Shown once. */
export default function SeasonEnd() {
  const insets = useSafeAreaInsets();
  const uid = useUserId();
  const load = useLoad(() => (uid ? getCrewTable() : Promise.resolve(null)), [uid]);
  const [sharing, setSharing] = useState(false);
  const [busy, setBusy] = useState(false);
  const e = load.data?.ended;
  const start = async () => {
    setBusy(true);
    await seasonSeen().catch(() => {});
    if (router.canGoBack()) router.back();
    else router.replace("/crew-table");
  };
  if (!e)
    return (
      <View style={{ flex: 1, backgroundColor: colors.black, justifyContent: "center", padding: 20, gap: 16 }}>
        {load.error ? <ErrorNote message={load.error} onRetry={load.reload} /> : load.loading ? <Loading /> : <Button label="See the crew table" onPress={() => goBack("/crew-table")} />}
      </View>
    );
  const top = e.rows.filter((r) => r.pts > 0).slice(0, 3);
  const winners = e.rows.filter((r) => r.rank === 1);
  const title = winners.length > 1 ? "A tie at the top" : winners[0]!.me ? "You win it" : `${callOf(winners[0]!)} wins it`;
  return (
    <View style={{ flex: 1, backgroundColor: colors.black }}>
      <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + 120 }}>
        <Heat height={insets.top + 640} at={0.4} />
        <View style={{ paddingTop: insets.top + 24, alignItems: "center" }}>
          <Txt style={{ fontFamily: fonts.bodySemi }}>{e.name}</Txt>
          <Txt v="win" style={{ fontSize: Math.min(31, 360 / (title.length * 0.98)), textAlign: "center", marginTop: 8 }} accessibilityRole="header">
            {title}
          </Txt>
          {/* The winner stands in the middle, so nobody counts as "you" here. */}
          <LineUp people={top.map((r) => ({ handle: r.handle, me: false, full: r.full }))} height={330} tappable={false} />
        </View>
        <View style={{ paddingHorizontal: 16, marginTop: 10 }}>
          <Card style={{ backgroundColor: "rgba(12,5,3,0.86)" }}>
            {top.map((r, i) => (
              <View key={r.handle}>
                {i ? <Rule /> : null}
                <View style={{ flexDirection: "row", alignItems: "center", gap: 14, minHeight: 62 }} accessible accessibilityLabel={`${r.rank}. ${callOf(r)}. ${r.pts} points`}>
                  <Txt style={{ width: 16, fontFamily: fonts.bodySemi, fontSize: 18 }}>{r.rank}</Txt>
                  <Face handle={r.handle} head={r.head} size={40} ground="#7A3216" />
                  <Txt style={{ flex: 1, fontFamily: fonts.bodySemi, fontSize: 17 }}>{callOf(r)}</Txt>
                  <Txt style={{ fontFamily: fonts.bodyBold, fontSize: 21 }}>{r.pts}</Txt>
                </View>
              </View>
            ))}
          </Card>
          <Small>The new season has started, and everyone begins again from zero.</Small>
        </View>
      </ScrollView>
      <PinnedBar>
        <Button kind="secondary" label="Share" icon={<ShareIcon color={colors.white} />} onPress={() => setSharing(true)} style={{ flex: 2, borderRadius: 28 }} />
        <Button label="Start the new one" busy={busy} onPress={start} style={{ flex: 3, borderRadius: 28 }} />
      </PinnedBar>
      {sharing ? <SharePreview moment={{ kind: "season", title, season: e.name, crew: load.data!.crew, people: top.map((r) => ({ handle: r.handle, me: r.me, full: r.full })) }} onClose={() => setSharing(false)} /> : null}
    </View>
  );
}
