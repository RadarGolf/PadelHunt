import { router } from "expo-router";
import { useState } from "react";
import { ScrollView, useWindowDimensions, View } from "react-native";
import Animated from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useUserId } from "@/lib/auth";
import { getSeasonEnding, seasonEndingSeen } from "@/lib/compete";
import { finishedIn, place, plural } from "@/lib/compete-words";
import { useLoad } from "@/lib/data";
import { countyCoin } from "@/lib/season-coin";
import { colors } from "@/theme";
import { PinnedBar } from "@/ui/club";
import { QuestCoin } from "@/ui/coin";
import { GROUND, WinTitle } from "@/ui/compete";
import { ShareIcon } from "@/ui/icons";
import { Button, ErrorNote, Loading, Txt } from "@/ui/kit";
import { Heat } from "@/ui/light";
import { rise } from "@/ui/motion";
import { goBack } from "@/ui/Page";
import { Facts, SOFT } from "@/ui/plan";
import { SampleHunter } from "@/ui/samples";
import { SharePreview } from "@/ui/SharePicture";

/** A Season's over: where you finished and what it won you. */
export default function SeasonWon() {
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const uid = useUserId();
  const [sharing, setSharing] = useState(false);
  const load = useLoad(() => (uid ? getSeasonEnding(false) : Promise.resolve(null)), [uid]);
  const e = load.data;
  const keep = () => {
    seasonEndingSeen().catch(() => {});
    if (router.canGoBack()) router.back();
    else router.replace("/compete");
  };
  if (!e)
    return (
      <View style={{ flex: 1, backgroundColor: colors.black, justifyContent: "center", padding: 20, gap: 16 }}>
        {load.error ? <ErrorNote message={load.error} onRetry={load.reload} /> : load.loading ? <Loading /> : <Button label="Back to Compete" onPress={() => goBack("/compete")} />}
      </View>
    );
  const lines = e.county_rank && e.county ? [finishedIn(e.county_rank), e.county] : ["Season", "finished"];
  const facts: [string, string][] = [
    [String(e.clubs), e.clubs === 1 ? "new club" : "new clubs"],
    [String(e.points), e.points === 1 ? "point" : "points"],
    e.shop_coins ? [e.shop_coins.toLocaleString("en-GB"), "Shop Coins"] : [String(e.season_coins), e.season_coins === 1 ? "Season Coin" : "Season Coins"],
  ];
  return (
    <View style={{ flex: 1, backgroundColor: colors.black }}>
      <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + 120 }}>
        <Heat height={insets.top + 660} at={0.42} />
        <View style={{ paddingTop: insets.top + 36, alignItems: "center" }}>
          <WinTitle lines={lines} />
          <Animated.View entering={rise(120)} style={{ marginTop: 28, marginBottom: 24 }}>
            {e.trophy ? <QuestCoin slug={countyCoin(e.county)} size={Math.min(290, width * 0.72)} metal={e.trophy} /> : <SampleHunter who="you" height={Math.min(320, height * 0.38)} />}
          </Animated.View>
          <Txt v="title">{e.trophy ? `Your ${e.trophy} Trophy Coin` : e.app_rank ? `${place(e.app_rank)} in the whole app` : "Well played"}</Txt>
          <Txt style={{ color: SOFT, marginTop: 4 }}>{`${e.name} ${e.year}`}</Txt>
        </View>
        <View style={{ marginHorizontal: 16, marginTop: 30, borderRadius: 26, paddingVertical: 16, backgroundColor: GROUND }}>
          <Facts items={facts} />
        </View>
      </ScrollView>
      <PinnedBar>
        <Button kind="secondary" label="Share" icon={<ShareIcon color={colors.white} />} onPress={() => setSharing(true)} style={{ flex: 2, borderRadius: 28 }} />
        <Button label={e.trophy ? "Keep it" : "Next Season"} onPress={keep} style={{ flex: 3, borderRadius: 28 }} />
      </PinnedBar>
      {sharing ? (
        <SharePreview
          moment={e.trophy && e.county ? { kind: "quest", slug: countyCoin(e.county), title: `${finishedIn(e.county_rank!)} ${e.county}`, metal: e.trophy, tier: `${e.trophy} Trophy` } : { kind: "place", place: e.county_rank ? place(e.county_rank) : String(e.points), of: e.county_rank ? "This Season" : "points", line: e.county ?? "PadelHunt", sub: plural(e.clubs, "new club") }}
          onClose={() => setSharing(false)}
        />
      ) : null}
    </View>
  );
}
