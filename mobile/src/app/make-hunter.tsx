import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useRef, useState } from "react";
import type { HostInstance } from "react-native";
import { BackHandler, KeyboardAvoidingView, Pressable, StyleSheet, TextInput, View } from "react-native";
import Animated from "react-native-reanimated";
import { useAuth } from "@/lib/auth";
import { defaultLook, getWardrobe, saveLook, startersFor, type Look, type Wardrobe } from "@/lib/character";
import { getProfile, useLoad } from "@/lib/data";
import { setPrefs } from "@/lib/prefs";
import { saveLookWithPictures } from "@/lib/save-look";
import { clearPendingScan, collect, pendingScan } from "@/lib/scanflow";
import { supabase } from "@/lib/supabase";
import { CHAR_RATIO, Character } from "@/ui/Character";
import { Button, ErrorNote, Loading, Txt, tap } from "@/ui/kit";
import { Blaze, Glass } from "@/ui/light";
import { fade, rise } from "@/ui/motion";
import { noWidow } from "@/ui/quest";
import { useStage } from "@/ui/stage";
import { Steps } from "@/ui/Steps";
import { colors, fonts } from "@/theme";

/**
 * Welcome: your hunter. Pick one of four to start from, then a username. Everything else about them lives in
 * the studio, whose "Done, carry on" comes back here to the username (name=1).
 */
export default function MakeHunter() {
  const { session } = useAuth();
  const uid = session?.user.id ?? null;
  const named = useLocalSearchParams<{ name?: string }>().name === "1";
  const data = useLoad(() => getWardrobe(uid), [uid, named]);
  const st = useStage();
  useEffect(() => {
    if (!uid) router.replace("/welcome");
  }, [uid]);
  return (
    <View style={{ flex: 1, backgroundColor: colors.black }}>
      {data.data && uid ? (
        // The studio saves its own look, so start again from that when it comes back.
        <Maker key={`${named}-${JSON.stringify(data.data.look)}`} w={data.data} uid={uid} named={named} />
      ) : (
        <View style={{ flex: 1, justifyContent: "center", padding: 20 }}>{data.error ? <ErrorNote message={data.error} onRetry={data.reload} /> : <Loading />}</View>
      )}
      <View style={{ position: "absolute", left: 0, right: 0, top: 0, height: st.top + 60 }} pointerEvents="box-none">
        <Steps at={7} />
      </View>
    </View>
  );
}

function Maker({ w, uid, named }: { w: Wardrobe; uid: string; named: boolean }) {
  const st = useStage();
  const [look, setLook] = useState<Look | null>(() => defaultLook(w));
  const [naming, setNaming] = useState(named);
  const [busy, setBusy] = useState<"save" | "more" | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const fullRef = useRef<HostInstance>(null);
  const headRef = useRef<HostInstance>(null);
  useEffect(() => {
    if (!naming) return;
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      setNaming(false);
      return true;
    });
    return () => sub.remove();
  }, [naming]);
  if (!look) return <ErrorNote message="The wardrobe is empty. Try again soon." />;
  if (naming) return <PickName w={w} look={look} uid={uid} />;

  const starters = startersFor(w).slice(0, 4);
  const width = (440 * st.u) / CHAR_RATIO;

  // Either way on, what's picked so far is saved first.
  const save = async (then: "save" | "more") => {
    setBusy(then);
    setNote(null);
    try {
      if (then === "more") {
        await saveLook(look);
        router.push({ pathname: "/character", params: { walk: "1" } });
      } else {
        await saveLookWithPictures(uid, look, fullRef, headRef);
        tap("success");
        setNaming(true);
      }
    } catch (e) {
      setNote(e instanceof Error ? e.message : "Couldn't save your hunter.");
    } finally {
      setBusy(null);
    }
  };

  return (
    <View style={{ flex: 1 }}>
      {/* Drawn behind the light, only so the head picture friends see can be taken from it. */}
      <View ref={headRef} collapsable={false} style={s.icon}>
        <Character wardrobe={w} look={look} width={64} crop="head" />
      </View>
      <Blaze />
      <Animated.View entering={fade(0, 600)} style={{ position: "absolute", top: st.y(100), left: st.W / 2 - width / 2 }}>
        <View ref={fullRef} collapsable={false}>
          <Character wardrobe={w} look={look} width={width} />
        </View>
      </Animated.View>
      <View style={[s.foot, { bottom: st.base }]}>
        <Animated.View entering={rise(120)} style={{ alignItems: "center", marginBottom: 22 }}>
          <Txt v="display" accessibilityRole="header">Make your hunter</Txt>
          {note ? (
            <Txt style={{ marginTop: 6, textAlign: "center" }} accessibilityLiveRegion="polite">
              {note}
            </Txt>
          ) : null}
        </Animated.View>
        <Animated.View entering={rise(180)} style={s.looks} accessibilityRole="radiogroup" accessibilityLabel="Start from">
          {starters.map((x) => {
            const on = x.look.body === look.body && JSON.stringify(x.look.worn) === JSON.stringify(look.worn);
            return (
              <Pressable
                key={x.name}
                accessibilityRole="radio"
                accessibilityLabel={x.name}
                accessibilityState={{ checked: on }}
                onPress={() => {
                  tap();
                  setLook(x.look);
                }}
                style={[s.ring, on && { borderColor: colors.white }]}
              >
                <View style={[s.head, !on && { opacity: 0.7 }]}>
                  <Character wardrobe={w} look={x.look} width={54} crop="head" />
                </View>
              </Pressable>
            );
          })}
        </Animated.View>
        <Button label="This is me" busy={busy === "save"} disabled={!!busy} onPress={() => save("save")} />
        <Pressable onPress={() => save("more")} disabled={!!busy} accessibilityRole="button" style={[s.alt, !!busy && { opacity: 0.5 }]}>
          <Txt style={{ fontFamily: fonts.bodySemi }}>Fine-tune hair, face and kit</Txt>
        </Pressable>
      </View>
    </View>
  );
}

/** One field, near the top so the keyboard never covers it. */
function PickName({ w, look, uid }: { w: Wardrobe; look: Look; uid: string }) {
  const st = useStage();
  const [name, setName] = useState("");
  const [had, setHad] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    getProfile(uid)
      .then((p) => {
        if (!p?.handle) return;
        setHad(p.handle);
        setName((n) => n || p.handle!);
      })
      .catch(() => {});
  }, [uid]);

  const save = async () => {
    const h = name.trim().replace(/^@/, "");
    if (!/^[A-Za-z0-9_]{3,24}$/.test(h)) return setError("Use 3 to 24 letters, numbers or underscores.");
    setBusy(true);
    setError(null);
    const { error: e } = h === had ? { error: null } : await supabase.from("profiles").update({ handle: h }).eq("id", uid);
    if (e) {
      setBusy(false);
      return setError(e.code === "23505" ? "Someone has that one. Try another." : "Couldn't save. Check your signal and try again.");
    }
    tap("success");
    // A stand scanned before signing up: bag that club now, while they're still at the desk.
    const scan = pendingScan();
    if (scan) {
      clearPendingScan();
      await setPrefs({ introDone: true });
      try {
        await collect(scan.slug, scan.code);
      } catch {
        router.replace("/map");
      }
      return;
    }
    setBusy(false);
    router.push("/pro-intro");
  };

  const size = 132 * st.u;
  return (
    <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
      <Blaze low />
      <View style={{ flex: 1, paddingTop: st.top + 66, paddingHorizontal: 18, alignItems: "center" }}>
        <Animated.View entering={fade(0, 500)} style={{ width: size, height: size, borderRadius: size / 2, overflow: "hidden", backgroundColor: "#3A190C" }}>
          <Character wardrobe={w} look={look} width={size} crop="head" />
        </Animated.View>
        <Animated.View entering={rise(80)} style={{ alignSelf: "stretch", marginTop: 18 }}>
          <Txt v="display" accessibilityRole="header" style={{ textAlign: "center" }}>
            Pick a username
          </Txt>
          <Glass radius={20} style={s.name}>
            <Txt style={{ fontFamily: fonts.bodySemi, fontSize: 19, color: "#CFC5BF" }}>@</Txt>
            <TextInput
              autoFocus
              value={name}
              onChangeText={(t) => {
                setName(t);
                setError(null);
              }}
              autoCapitalize="none"
              autoCorrect={false}
              maxLength={25}
              returnKeyType="done"
              onSubmitEditing={save}
              accessibilityLabel="Username"
              style={s.input}
            />
          </Glass>
          <Txt style={{ textAlign: "center", color: error ? colors.white : "#DDD2CB", marginTop: 10, marginBottom: 18 }} accessibilityLiveRegion="polite">
            {error ?? noWidow("It's how friends find you, and it goes on the leaderboards.")}
          </Txt>
          <Button label="That's my name" busy={busy} onPress={save} />
        </Animated.View>
      </View>
    </KeyboardAvoidingView>
  );
}

const s = StyleSheet.create({
  icon: { position: "absolute", left: 0, top: 120, width: 64, height: 64, borderRadius: 32, overflow: "hidden", backgroundColor: colors.panel2 },
  foot: { position: "absolute", left: 18, right: 18 },
  looks: { flexDirection: "row", justifyContent: "center", gap: 10, marginBottom: 24 },
  ring: { width: 64, height: 64, borderRadius: 32, borderWidth: 3, borderColor: "transparent", alignItems: "center", justifyContent: "center" },
  head: { width: 54, height: 54, borderRadius: 27, overflow: "hidden", backgroundColor: "#3A190C" },
  alt: { height: 48, marginTop: 4, alignItems: "center", justifyContent: "center" },
  name: { height: 60, marginTop: 18, flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 18 },
  input: { flex: 1, height: 60, color: colors.white, fontFamily: fonts.bodySemi, fontSize: 19 },
});
