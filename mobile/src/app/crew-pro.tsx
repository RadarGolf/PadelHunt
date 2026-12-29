import { router } from "expo-router";
import { ScrollView, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { colors } from "@/theme";
import { PinnedBar } from "@/ui/club";
import { WinTitle } from "@/ui/compete";
import { BoltIcon, CheckIcon, FriendsIcon } from "@/ui/icons";
import { Button } from "@/ui/kit";
import { Heat } from "@/ui/light";
import { BackGlass, Card, goBack, Row, Rule } from "@/ui/Page";
import { SampleRow } from "@/ui/samples";

/** What a Crew gives you, for players on Free. */
export default function CrewPro() {
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const icon = { color: colors.white, size: 22 };
  return (
    <View style={{ flex: 1, backgroundColor: colors.black }}>
      <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + 190 }}>
        <Heat height={insets.top + 600} at={0.4} />
        <View style={{ paddingTop: insets.top + 24, gap: 16 }}>
          <WinTitle lines={["Hunt as", "a Crew"]} />
          <SampleRow who={["amy", "jon", "zoe"]} height={Math.min(300, height * 0.35)} step={96} />
        </View>
        <Card style={{ marginHorizontal: 16, marginTop: 18, backgroundColor: "#160C09" }}>
          <Row front={<FriendsIcon {...icon} />} title="Your own Crew" line="Crew table, Crew Level and Crew Quests" />
          <Rule />
          <Row front={<BoltIcon {...icon} />} title="Take on other Crews" line="And start a Rivals table with each one" />
          <Rule />
          <Row front={<CheckIcon {...icon} />} title="Already asked to play?" line="Guests can play on Free, with no points" />
        </Card>
      </ScrollView>
      <View style={{ position: "absolute", top: insets.top + 10, left: 16 }}>
        <BackGlass to="/compete" />
      </View>
      <PinnedBar>
        <View style={{ flex: 1, gap: 10 }}>
          <Button label="See Hunter Pro" onPress={() => router.replace("/pro")} style={{ borderRadius: 28 }} />
          <Button kind="secondary" label="Not now" onPress={() => goBack("/compete")} style={{ borderRadius: 28 }} />
        </View>
      </PinnedBar>
    </View>
  );
}
