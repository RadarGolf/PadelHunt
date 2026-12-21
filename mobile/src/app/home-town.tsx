import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, View } from "react-native";
import Animated from "react-native-reanimated";
import { cascade, rise } from "@/ui/motion";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useUserId } from "@/lib/auth";
import { saveGender } from "@/lib/character";
import { getProfile, searchAreas } from "@/lib/data";
import { clearPendingScan, collect, pendingScan } from "@/lib/scanflow";
import { supabase } from "@/lib/supabase";
import { Field } from "@/ui/Field";
import { Button, Chip, Kicker, Panel, Txt, tap } from "@/ui/kit";
import { Steps } from "@/ui/Steps";
import { colors } from "@/theme";

type Area = { id: number; name: string; parent: string; kind: string };

/**
 * About you: username, home town and body. In the walkthrough (first=1) it's step 6 and leads on to
 * Make your hunter; from Settings it just saves. Home town drives local quests and leaderboards.
 */
export default function HomeTown() {
  const insets = useSafeAreaInsets();
  const first = useLocalSearchParams<{ first?: string }>().first === "1";
  const uid = useUserId();
  const [handle, setHandle] = useState("");
  const [orig, setOrig] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [results, setResults] = useState<Area[]>([]);
  const [area, setArea] = useState<Area | null>(null);
  const [gender, setGender] = useState<"female" | "male" | "unsaid" | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!uid) return;
    supabase
      .from("player_details")
      .select("gender")
      .eq("user_id", uid)
      .maybeSingle()
      .then(({ data }) => data?.gender && setGender(data.gender as "female" | "male" | "unsaid"));
    getProfile(uid).then((p) => {
      if (p?.handle) {
        setHandle(p.handle);
        setOrig(p.handle);
      }
      if (p?.homeArea) setArea({ id: p.homeArea.id, name: p.homeArea.name, parent: "", kind: "" });
    });
  }, [uid]);

  useEffect(() => {
    const t = setTimeout(() => {
      searchAreas(q).then((r) => setResults(r as Area[])).catch(() => setResults([]));
    }, 220);
    return () => clearTimeout(t);
  }, [q]);

  const save = async () => {
    if (!uid) return router.replace("/sign-in");
    setError(null);
    const h = handle.trim().replace(/^@/, "");
    if (!/^[A-Za-z0-9_]{3,24}$/.test(h)) return setError("Usernames are 3 to 24 letters, numbers or underscores.");
    if (!gender) return setError("Pick one for your hunter, or Prefer not to say.");
    setBusy(true);
    try {
      await saveGender(uid, gender);
    } catch {
      setBusy(false);
      return setError("Couldn't save. Try again.");
    }
    const update: { handle?: string; home_area_id?: number } = {};
    if (h !== orig) update.handle = h;
    if (area) update.home_area_id = area.id;
    const { error: e } = await supabase.from("profiles").update(update).eq("id", uid);
    setBusy(false);
    if (e) return setError(e.code === "23505" ? "That username is taken. Try another." : "Couldn't save. Try again.");
    tap("success");
    const scan = pendingScan();
    if (scan) {
      clearPendingScan();
      await collect(scan.slug, scan.code);
      return;
    }
    router.replace(first ? "/make-hunter" : "/map");
  };

  return (
    <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1, backgroundColor: colors.black }}>
      {first ? <Steps at={6} /> : null}
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingTop: insets.top + (first ? 56 : 24), paddingBottom: insets.bottom + 24, paddingHorizontal: 20, gap: 18 }}>
        <Kicker>About you</Kicker>
        <Txt v="display">Pick a name and home town</Txt>

        <Field label="Username" value={handle} onChangeText={setHandle} autoCapitalize="none" autoCorrect={false} placeholder="e.g. samhunts" />
        <Field label="Home town" value={q} onChangeText={setQ} placeholder="Start typing a town or city" autoCorrect={false} />

        {area ? (
          <Panel glow style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
            <View>
              <Kicker>Home town</Kicker>
              <Txt v="h2">{area.name}</Txt>
            </View>
            <Txt v="small">✓</Txt>
          </Panel>
        ) : null}

        <View style={{ gap: 8 }}>
          {results.slice(0, 6).map((r, i) => (
            <Animated.View key={r.id} entering={rise(cascade(i))}>
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  tap();
                  setArea(r);
                  setQ("");
                  setResults([]);
                }}
              >
                <Panel style={{ paddingVertical: 12 }}>
                  <Txt v="h2" style={{ fontSize: 16 }}>{r.name}</Txt>
                  <Txt v="small">{[r.parent, r.kind].filter(Boolean).join(" · ")}</Txt>
                </Panel>
              </Pressable>
            </Animated.View>
          ))}
        </View>

        <View style={{ gap: 8 }}>
          <Txt v="small" style={{ color: colors.white }}>
            Your hunter&apos;s body
          </Txt>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            <Chip label="Female" active={gender === "female"} onPress={() => setGender("female")} />
            <Chip label="Male" active={gender === "male"} onPress={() => setGender("male")} />
            <Chip label="Prefer not to say" active={gender === "unsaid"} onPress={() => setGender("unsaid")} />
          </View>
          <Txt v="small">Kept private. It picks your starting body, which you can change.</Txt>
        </View>
        {error ? <Txt style={{ color: "#FF8A65" }}>{error}</Txt> : null}
        <Txt v="small" style={{ textAlign: "center" }}>Your home town sets your local quests and leaderboards.</Txt>
        <Button label={first ? "Next" : "Save"} busy={busy} onPress={save} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
