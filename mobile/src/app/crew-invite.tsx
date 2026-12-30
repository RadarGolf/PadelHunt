import { LinearGradient } from "expo-linear-gradient";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useUserId } from "@/lib/auth";
import { useLoad } from "@/lib/data";
import { openTab } from "@/lib/nav";
import { answerCrewInvite, getCrews, reportCrewName } from "@/lib/plan";
import { callOf, cap, crewJoinProblem } from "@/lib/plan-words";
import { inWords } from "@/lib/visit";
import { colors, fonts } from "@/theme";
import { BackButton } from "@/ui/club";
import { Button, ErrorNote, Loading, Txt, tap } from "@/ui/kit";
import { Halo } from "@/ui/light";
import { LineUp, SAND, SOFT } from "@/ui/plan";
import { noWidow } from "@/ui/quest";

/** A crew wants you. If you're in one already, it says what swapping means first. */
export default function CrewInviteScreen() {
  const { crew: asked } = useLocalSearchParams<{ crew?: string }>();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const stage = Math.min(250, height * 0.29);
  const uid = useUserId();
  const data = useLoad(() => (uid ? getCrews() : Promise.resolve(null)), [uid]);
  const invites = data.data?.invites ?? [];
  const i = invites.find((x) => String(x.crewId) === asked) ?? invites[0];
  const mine = data.data?.crew ?? null;
  const [busy, setBusy] = useState<"yes" | "no" | null>(null);
  const [said, setSaid] = useState<string | null>(null);
  const [told, setTold] = useState(false);

  const answer = async (yes: boolean) => {
    if (!i) return;
    setBusy(yes ? "yes" : "no");
    const r = await answerCrewInvite(i.crewId, yes, yes && !!mine).catch(() => "failed");
    setBusy(null);
    if (r === "pro") return router.push("/crew-pro");
    const problem = crewJoinProblem(r);
    if (problem) {
      setSaid(problem);
      return data.reload();
    }
    if (r === "joined") {
      tap("success");
      return openTab("/crew");
    }
    if (router.canGoBack()) router.back();
    else openTab("/home");
  };
  const report = async () => {
    if (!i) return;
    const r = await reportCrewName(i.crewId).catch(() => null);
    if (r) setTold(true);
    else setSaid("Couldn’t send that. Try again.");
  };
  const n = i?.people.length ?? 0;
  const room = i ? i.max - n : 0;

  return (
    <View style={{ flex: 1, backgroundColor: colors.black }}>
      <ScrollView contentContainerStyle={{ flexGrow: 1, paddingBottom: insets.bottom + 14 }}>
        <View style={{ height: insets.top + 60 + stage, justifyContent: "flex-end", overflow: "hidden" }}>
          <Halo width={560} height={stage * 1.75} style={{ alignSelf: "center", top: insets.top - 30 }} />
          <LineUp people={i?.people ?? []} height={stage} />
          <LinearGradient pointerEvents="none" colors={["rgba(5,4,4,0)", colors.black]} style={s.ground} />
        </View>
        <View style={{ flex: 1, paddingHorizontal: 16 }}>
          {i ? (
            <>
              <Txt style={{ textAlign: "center", color: SOFT }}>{`${callOf({ handle: i.by, name: i.byName })} wants you in`}</Txt>
              <Txt v="display" style={{ textAlign: "center", fontSize: 36, lineHeight: 42, marginVertical: 3 }} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6} accessibilityRole="header">
                {i.name}
              </Txt>
              <Txt style={{ textAlign: "center", color: SOFT }}>{`${cap(inWords(n))} ${n === 1 ? "hunter" : "hunters"}, ${room > 0 ? `room for ${inWords(room)} more` : "and it’s full now"}`}</Txt>
              {mine ? (
                <View style={s.card}>
                  <Txt style={{ fontFamily: fonts.bodySemi, fontSize: 16.5 }}>{`You’ll leave ${mine.name}`}</Txt>
                  <Txt style={{ fontSize: 15, lineHeight: 21, color: SOFT, marginTop: 4 }}>{noWidow("You can’t go back to it for 7 days. Coins you’ve won stay yours.")}</Txt>
                </View>
              ) : null}
              <View style={{ flex: 1, minHeight: 24 }} />
              {said ? (
                <Txt accessibilityRole="alert" style={{ textAlign: "center", marginBottom: 12 }}>
                  {noWidow(said)}
                </Txt>
              ) : null}
              <Button label={mine ? "Swap Crews" : "Join the Crew"} busy={busy === "yes"} disabled={room <= 0 || !!busy} onPress={() => answer(true)} style={{ borderRadius: 28 }} />
              <Button kind="secondary" label={mine ? "Stay where I am" : "No thanks"} busy={busy === "no"} disabled={!!busy} onPress={() => answer(false)} style={{ borderRadius: 26, height: 52, marginTop: 10 }} />
              <Pressable disabled={told} onPress={report} accessibilityRole="button" style={({ pressed }) => ({ height: 48, marginTop: 4, alignItems: "center", justifyContent: "center", opacity: pressed ? 0.7 : 1 })}>
                <Txt style={{ fontFamily: fonts.bodyMedium, fontSize: 15, color: SAND }}>{told ? "Thanks, we’ll check it" : "Report this name"}</Txt>
              </Pressable>
            </>
          ) : data.error ? (
            <ErrorNote message={data.error} onRetry={data.reload} />
          ) : data.loading ? (
            <Loading />
          ) : (
            <View style={{ gap: 14 }}>
              <Txt v="title" style={{ textAlign: "center" }}>
                {said ?? "That invite’s gone"}
              </Txt>
              <Button label="Go to your Crew" onPress={() => openTab("/crew")} style={{ borderRadius: 28 }} />
            </View>
          )}
        </View>
      </ScrollView>
      <BackButton onPress={() => (router.canGoBack() ? router.back() : openTab("/home"))} />
    </View>
  );
}

const s = StyleSheet.create({
  ground: { position: "absolute", left: 0, right: 0, bottom: 0, height: 80 },
  card: { borderRadius: 26, backgroundColor: colors.card, paddingHorizontal: 18, paddingVertical: 16, marginTop: 22 },
});
