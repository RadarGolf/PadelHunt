import { LinearGradient } from "expo-linear-gradient";
import { router } from "expo-router";
import { useState } from "react";
import { KeyboardAvoidingView, ScrollView, StyleSheet, TextInput, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useUserId } from "@/lib/auth";
import { getFigures, getProfile, useLoad } from "@/lib/data";
import { openTab } from "@/lib/nav";
import { getCrew, saveCrewName } from "@/lib/plan";
import { crewNameProblem } from "@/lib/plan-words";
import { colors, fonts } from "@/theme";
import { BackButton } from "@/ui/club";
import { Button, Loading, Txt, tap } from "@/ui/kit";
import { Halo } from "@/ui/light";
import { LineUp, SAND, SOFT } from "@/ui/plan";

const LONGEST = 20;

/** Names a new crew, or renames the one you captain. */
export default function CrewName() {
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const uid = useUserId();
  const stage = Math.min(210, height * 0.24);
  const data = useLoad(async () => {
    if (!uid) return null;
    const crew = await getCrew();
    if (crew) return { crew, people: crew.members };
    const handle = (await getProfile(uid))?.handle ?? "";
    return { crew: null, people: [{ handle, me: true, full: (await getFigures([handle])).get(handle)?.full ?? null }] };
  }, [uid]);
  const crew = data.data?.crew ?? null;
  const [typed, setTyped] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [wrong, setWrong] = useState<string | null>(null);
  const name = typed ?? crew?.name ?? "";
  const clean = name.trim().replace(/\s+/g, " ");

  const save = async () => {
    if (busy || clean.length < 2) return;
    if (crew && clean === crew.name) return router.back();
    setBusy(true);
    const said = await saveCrewName(clean, !crew).catch(() => "failed");
    setBusy(false);
    if (said === "pro") return router.replace("/crew-pro");
    const problem = crewNameProblem(said);
    if (problem) return setWrong(problem);
    tap("success");
    openTab("/crew");
  };

  return (
    <KeyboardAvoidingView behavior="padding" style={{ flex: 1, backgroundColor: colors.black }}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingBottom: insets.bottom + 24 }}>
        <View style={{ height: insets.top + 50 + stage, justifyContent: "flex-end", overflow: "hidden" }}>
          <Halo width={560} height={stage * 1.9} style={{ alignSelf: "center", top: insets.top - 50 }} />
          <LineUp people={data.data?.people ?? []} height={stage} tappable={false} />
          <LinearGradient pointerEvents="none" colors={["rgba(5,4,4,0)", colors.black]} style={s.ground} />
        </View>
        <View style={{ paddingHorizontal: 16 }}>
          <Txt v="display" style={{ textAlign: "center" }} accessibilityRole="header">
            Name your Crew
          </Txt>
          <Txt style={{ textAlign: "center", color: SOFT, marginTop: 8 }}>Everyone in the Crew will see it.</Txt>
          {data.data ? (
            <>
              <View style={s.field}>
                <TextInput
                  value={name}
                  onChangeText={(t) => {
                    setTyped(t);
                    setWrong(null);
                  }}
                  onSubmitEditing={save}
                  maxLength={LONGEST}
                  placeholder="Your Crew Name"
                  placeholderTextColor="#8C827C"
                  selectionColor={colors.orangeHot}
                  autoCapitalize="words"
                  autoCorrect={false}
                  returnKeyType="done"
                  accessibilityLabel="Crew name"
                  style={s.input}
                />
                <Txt style={{ fontSize: 14.5, color: SAND, flexShrink: 0 }} numberOfLines={1}>
                  {name.length} of {LONGEST}
                </Txt>
              </View>
              <Txt style={{ fontSize: 14.5, textAlign: "center", color: wrong ? "#FFB08A" : SAND, marginTop: 12 }} accessibilityLiveRegion="polite">
                {wrong ?? "Keep it clean. Rude names are blocked."}
              </Txt>
              <Button label={crew ? "Save name" : "Start the Crew"} busy={busy} disabled={clean.length < 2} onPress={save} style={{ marginTop: 24, borderRadius: 28 }} />
            </>
          ) : (
            <Loading />
          )}
        </View>
      </ScrollView>
      <BackButton onPress={() => (router.canGoBack() ? router.back() : openTab("/crew"))} />
    </KeyboardAvoidingView>
  );
}

const s = StyleSheet.create({
  ground: { position: "absolute", left: 0, right: 0, bottom: 0, height: 70 },
  field: { flexDirection: "row", alignItems: "center", gap: 10, height: 64, marginTop: 26, paddingHorizontal: 20, borderRadius: 26, backgroundColor: "#1C1817", borderWidth: 2, borderColor: colors.white },
  input: { flex: 1, minWidth: 0, height: 60, color: colors.white, fontFamily: fonts.bodySemi, fontSize: 19, outlineWidth: 0 },
});
