import { router } from "expo-router";
import { useState } from "react";
import { StyleSheet, TextInput, View } from "react-native";
import { useUserId } from "@/lib/auth";
import { getCrewLevel, setInitials } from "@/lib/compete";
import { cleanInitials } from "@/lib/crew-badge";
import { useLoad } from "@/lib/data";
import { openTab } from "@/lib/nav";
import { colors, fonts } from "@/theme";
import { HeatPage } from "@/ui/compete";
import { CrewBadge } from "@/ui/CrewBadge";
import { Button, ErrorNote, Loading, Txt, tap } from "@/ui/kit";
import { SAND } from "@/ui/plan";

const PROBLEMS: Record<string, string> = {
  characters: "Use one to three letters or numbers.",
  blocked: "Those initials are blocked. Try some others.",
  not_captain: "Only your captain can change these.",
  held: "Your account is on hold, so you can’t change these.",
};

/** The captain picks what the Crew badge says. */
export default function CrewBadgeScreen() {
  const uid = useUserId();
  const load = useLoad(() => (uid ? getCrewLevel() : Promise.resolve(null)), [uid]);
  const c = load.data;
  const [typed, setTyped] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [wrong, setWrong] = useState<string | null>(null);
  const letters = typed ?? c?.initials ?? "";
  const back = () => (router.canGoBack() ? router.back() : openTab("/crew"));

  const save = async () => {
    if (busy || !letters) return;
    if (letters === c?.initials) return back();
    setBusy(true);
    const said = await setInitials(letters).catch(() => "failed");
    setBusy(false);
    if (said !== "saved") return setWrong(PROBLEMS[said] ?? "That didn’t save. Try again.");
    tap("success");
    back();
  };

  return (
    <HeatPage title="Your Crew Badge" home="/crew-level" lit={560} bar={c?.captain ? <Button label="Use these initials" busy={busy} disabled={!letters} onPress={save} style={{ borderRadius: 28 }} /> : undefined}>
      {c ? (
        <>
          <View style={{ alignItems: "center", marginBottom: 18 }}>
            <CrewBadge level={c.level} initials={letters} banner={c.banner} size={236} />
          </View>
          {c.captain ? (
            <>
              <Txt style={{ fontFamily: fonts.bodySemi, marginBottom: 10 }}>Your initials</Txt>
              <TextInput
                value={letters}
                onChangeText={(t) => {
                  setTyped(cleanInitials(t));
                  setWrong(null);
                }}
                onSubmitEditing={save}
                selectTextOnFocus
                autoCapitalize="characters"
                autoCorrect={false}
                returnKeyType="done"
                selectionColor={colors.orangeHot}
                accessibilityLabel="Badge initials"
                style={s.input}
              />
              <Txt accessibilityLiveRegion="polite" style={{ fontSize: 15, color: wrong ? "#FFB08A" : SAND, marginTop: 10 }}>
                {wrong ?? "One to three letters or numbers"}
              </Txt>
              <Txt style={{ marginTop: 20 }}>Your Crew sees the change straight away. The badge itself changes every 3 Levels.</Txt>
            </>
          ) : (
            <Txt style={{ textAlign: "center" }}>Your captain picks the initials.</Txt>
          )}
        </>
      ) : load.error ? (
        <ErrorNote message={load.error} onRetry={load.reload} />
      ) : load.loading ? (
        <Loading />
      ) : (
        <Txt v="title" style={{ textAlign: "center", marginTop: 60 }}>You need a Crew first</Txt>
      )}
    </HeatPage>
  );
}

const s = StyleSheet.create({
  input: { height: 72, borderRadius: 26, backgroundColor: "#160C09", color: colors.white, fontFamily: fonts.bodyBold, fontSize: 32, letterSpacing: 2, textAlign: "center", outlineWidth: 0 },
});
