import { LinearGradient } from "expo-linear-gradient";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import { BackHandler, Keyboard, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, TextInput, View } from "react-native";
import Animated, { useAnimatedStyle } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useUserId } from "@/lib/auth";
import { saveGender } from "@/lib/character";
import { getPins, getProfile, searchAreas, useLoad, type Pin } from "@/lib/data";
import { searchPlaces, type PlaceRow } from "@/lib/places";
import { supabase } from "@/lib/supabase";
import UK_PLACES from "@/lib/uk-places.json";
import { count } from "@/lib/usage";
import { cleanName, validName } from "@/lib/username";
import { UK_MAP, inUkBox, ukPoint } from "@/lib/ukmap";
import { BackButton, PinnedBar } from "@/ui/club";
import { MetalCoin } from "@/ui/coin";
import { Field } from "@/ui/Field";
import { Search } from "@/ui/icons";
import { Button, Txt, tap } from "@/ui/kit";
import { Segments } from "@/ui/Lift";
import { Ember, Glass, Halo } from "@/ui/light";
import { NameMark } from "@/ui/NameMark";
import { cascade, fade, rise } from "@/ui/motion";
import { noWidow } from "@/ui/quest";
import { MAP_AT, useGlide, useStage } from "@/ui/stage";
import { Steps } from "@/ui/Steps";
import { UkLights } from "@/ui/UkLights";
import { colors, fonts } from "@/theme";

type Area = { id: number; name: string; parent: string; kind: string };

/** In the welcome (first=1) this is one question over the map of lights. From Settings it's the full form. */
export default function HomeTown() {
  return useLocalSearchParams<{ first?: string }>().first === "1" ? <PickTown /> : <AboutYou />;
}

/** Towns matching what's typed, a moment after typing stops. */
function useTowns(q: string) {
  const [towns, setTowns] = useState<Area[]>([]);
  useEffect(() => {
    let live = true;
    const t = setTimeout(() => {
      searchAreas(q)
        .then((r) => live && setTowns(r as Area[]))
        .catch(() => live && setTowns([]));
    }, 220);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [q]);
  return towns;
}

const ZOOM = 3.4;

/** Where do you play? The map flies in to the town you pick. It sets local quests and leaderboards. */
function PickTown() {
  const st = useStage();
  const uid = useUserId();
  const [pins, setPins] = useState<Pin[] | null>(null);
  const [typing, setTyping] = useState(false);
  const [q, setQ] = useState("");
  const towns = useTowns(q);
  const [area, setArea] = useState<Area | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    count("join_town");
    getPins()
      .then(setPins)
      .catch(() => {});
  }, []);
  useEffect(() => {
    if (!uid) return;
    getProfile(uid)
      .then((p) => p?.homeArea && setArea({ id: p.homeArea.id, name: p.homeArea.name, parent: "", kind: "" }))
      .catch(() => {});
  }, [uid]);
  useEffect(() => {
    if (!typing) return;
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      setTyping(false);
      return true;
    });
    return () => sub.remove();
  }, [typing]);

  const spot = useMemo(() => {
    const p = area ? searchPlaces(area.name, UK_PLACES as PlaceRow[], 1)[0] : null;
    return p && inUkBox(p.lat, p.lng) ? ukPoint(p.lat, p.lng) : null;
  }, [area]);

  const pick = (a: Area) => {
    tap("medium");
    Keyboard.dismiss();
    setArea(a);
    setError(null);
    setQ("");
    setTyping(false);
  };

  const on = () => router.push("/make-hunter");
  const save = async () => {
    if (!area) return setTyping(true);
    if (!uid) return router.replace("/sign-in");
    setBusy(true);
    setError(null);
    const { error: e } = await supabase.from("profiles").update({ home_area_id: area.id }).eq("id", uid);
    setBusy(false);
    if (e) return setError("Couldn't save. Check your signal and try again.");
    on();
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.black, overflow: "hidden" }}>
      <FlyMap pins={pins} spot={spot} />
      <Steps at={6} />
      <Animated.View entering={rise(200)} style={{ position: "absolute", left: 24, right: 24, top: st.y(412) }}>
        <Pressable onPress={() => setTyping(true)} accessibilityRole="button" accessibilityLabel={area ? `${area.name}. Change town` : "Find your town"}>
          <Glass radius={20} style={s.search}>
            <Search color={colors.white} size={20} />
            <Txt style={{ fontFamily: fonts.bodySemi, fontSize: 18, flex: 1, color: area ? colors.white : "#CFC5BF" }} numberOfLines={1}>
              {area?.name ?? "Your town or city"}
            </Txt>
            {area?.parent ? (
              <Txt numberOfLines={1} style={{ color: "#D8CCC5", maxWidth: "48%" }}>
                {area.parent}
              </Txt>
            ) : null}
          </Glass>
        </Pressable>
      </Animated.View>
      <View style={{ position: "absolute", left: 18, right: 18, bottom: st.base }}>
        <Animated.View entering={rise(120)} style={{ alignItems: "center", marginBottom: 32 }}>
          <Txt v="display" accessibilityRole="header" style={{ textAlign: "center" }}>
            Where do you play?
          </Txt>
          <Txt style={s.body} accessibilityLiveRegion="polite">
            {error ?? noWidow("It sets your local quests and leaderboards.")}
          </Txt>
        </Animated.View>
        <Button label={area ? "This is home" : "Find my town"} busy={busy} onPress={save} />
        {area ? null : (
          <Pressable onPress={on} accessibilityRole="button" style={s.alt}>
            <Txt style={{ fontFamily: fonts.bodySemi }}>I&apos;ll do this later</Txt>
          </Pressable>
        )}
      </View>
      {/* Over the map, not instead of it, so the map is there to fly in once a town is picked. */}
      {typing ? (
        <View style={[StyleSheet.absoluteFill, { zIndex: 5, backgroundColor: colors.black, paddingTop: st.top + 66, paddingHorizontal: 18 }]}>
          <Steps at={6} />
          <Txt v="display" accessibilityRole="header" style={{ marginBottom: 20, marginLeft: 6 }}>
            Where do you play?
          </Txt>
          <Glass radius={20} style={s.search}>
            <Search color={colors.white} size={20} />
            <TextInput
              autoFocus
              value={q}
              onChangeText={setQ}
              placeholder="Your town or city"
              placeholderTextColor="#B3ABA6"
              autoCorrect={false}
              returnKeyType="done"
              onSubmitEditing={() => towns[0] && pick(towns[0])}
              accessibilityLabel="Your town or city"
              style={s.input}
            />
          </Glass>
          <ScrollView keyboardShouldPersistTaps="handled" style={{ marginTop: 10 }} contentContainerStyle={{ paddingBottom: st.base + 300 }}>
            {towns.slice(0, 6).map((t, i) => (
              <Animated.View key={t.id} entering={rise(cascade(i))}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={[t.name, t.parent].filter(Boolean).join(", ")}
                  onPress={() => pick(t)}
                  style={({ pressed }) => [s.town, pressed && { backgroundColor: colors.panel2 }]}
                >
                  <Txt style={{ fontFamily: fonts.bodySemi, fontSize: 18 }}>{t.name}</Txt>
                  <Txt style={{ fontSize: 15, color: "#CFC5BF" }}>{t.parent}</Txt>
                </Pressable>
              </Animated.View>
            ))}
            {q.trim().length > 1 && !towns.length ? <Txt style={{ padding: 14, color: "#CFC5BF" }}>Try the nearest bigger town.</Txt> : null}
          </ScrollView>
        </View>
      ) : null}
    </View>
  );
}

/** The map of lights. It flies in to a spot, then draws that part again at full sharpness. */
function FlyMap({ pins, spot }: { pins: Pin[] | null; spot: [number, number] | null }) {
  const { W, H, u, x, y } = useStage();
  const w = MAP_AT.w * u;
  const k = w / UK_MAP.width;
  const h = UK_MAP.height * k;
  // Home lands here on the screen, clear of the search bar.
  const cx = W / 2;
  const cy = y(300);
  const zoom = spot ? ZOOM : 1;
  const left = spot ? cx - spot[0] * k * ZOOM : x(MAP_AT.x);
  const top = spot ? cy - spot[1] * k * ZOOM : y(MAP_AT.y);
  const tx = useGlide(left, 1000);
  const ty = useGlide(top, 1000);
  const z = useGlide(zoom, 1000);
  const fly = useAnimatedStyle(() => ({ transform: [{ translateX: tx.value }, { translateY: ty.value }, { scale: z.value }] }));
  const key = spot?.join() ?? null;
  const [landed, setLanded] = useState<string | null>(null);
  useEffect(() => {
    if (!key) return;
    const t = setTimeout(() => setLanded(key), 1050);
    return () => clearTimeout(t);
  }, [key]);
  const sharp = key && landed === key;
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Halo width={W * 1.7} height={H * 0.95} style={{ left: -W * 0.25, top: -H * 0.03, opacity: 0.32 }} />
      <Animated.View style={[{ position: "absolute", left: 0, top: 0, width: w, height: h, transformOrigin: "0 0", opacity: sharp ? 0 : 0.8 }, fly]}>
        <UkLights pins={pins} width={w} height={h} />
      </Animated.View>
      {sharp ? (
        <View style={[StyleSheet.absoluteFill, { opacity: 0.8 }]}>
          <UkLights pins={pins} width={W} height={H} view={{ x: -left / (k * ZOOM), y: -top / (k * ZOOM), w: W / (k * ZOOM), h: H / (k * ZOOM) }} />
        </View>
      ) : null}
      {spot ? (
        <Animated.View key={key} entering={fade(500, 400)} style={{ position: "absolute", left: cx - 34, top: cy - 34 }}>
          <MetalCoin size={68} tier="bronze" initials="" />
        </Animated.View>
      ) : null}
      <LinearGradient colors={["rgba(5,4,4,0)", colors.black]} locations={[0, 0.62]} style={{ position: "absolute", left: 0, right: 0, bottom: 0, top: "56%" }} />
    </View>
  );
}

/** From Settings: username, home town and body. Home town drives local quests and leaderboards. */
function AboutYou() {
  const insets = useSafeAreaInsets();
  const uid = useUserId();
  const [handle, setHandle] = useState("");
  const [orig, setOrig] = useState<string | null>(null);
  /** What's being typed; null when the town already picked is showing. */
  const [q, setQ] = useState<string | null>(null);
  const results = useTowns(q ?? "");
  const [area, setArea] = useState<Area | null>(null);
  const [gender, setGender] = useState<"female" | "male" | "unsaid" | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const club = useLoad(() => (uid ? getProfile(uid) : Promise.resolve(null)), [uid]).data?.homeClub?.name;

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

  const save = async () => {
    if (!uid) return router.replace("/sign-in");
    setError(null);
    const h = cleanName(handle);
    if (!validName(h)) return setError("Usernames are 3 to 24 letters, numbers or underscores.");
    setBusy(true);
    try {
      if (gender) await saveGender(uid, gender);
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
    if (router.canGoBack()) router.back();
    else router.replace("/home");
  };

  return (
    <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1, backgroundColor: colors.black }}>
      <Ember />
      <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingTop: insets.top + 76, paddingBottom: insets.bottom + 130, paddingHorizontal: 16 }}>
        <Txt v="display" accessibilityRole="header" style={{ marginBottom: 24 }}>
          About you
        </Txt>
        <View style={{ gap: 20 }}>
          <Field label="Username" value={handle} onChangeText={setHandle} autoCapitalize="none" autoCorrect={false} placeholder="Pick a username" maxLength={24} beside={<NameMark typed={handle} />} />
          <View style={{ gap: 10 }}>
            <Field label="Home town" value={q ?? area?.name ?? ""} onFocus={() => setQ("")} onBlur={() => !q?.trim() && setQ(null)} onChangeText={setQ} placeholder={area?.name ?? "Your town or city"} autoCorrect={false} />
            {q?.trim()
              ? results.slice(0, 6).map((r, i) => (
                  <Animated.View key={r.id} entering={rise(cascade(i))}>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={[r.name, r.parent].filter(Boolean).join(", ")}
                      onPress={() => {
                        tap();
                        Keyboard.dismiss();
                        setArea(r);
                        setQ(null);
                      }}
                      style={({ pressed }) => [s.town, { backgroundColor: pressed ? colors.panel2 : colors.panel }]}
                    >
                      <Txt style={{ fontFamily: fonts.bodySemi, fontSize: 18 }}>{r.name}</Txt>
                      <Txt style={{ fontSize: 15, color: "#CFC5BF" }}>{r.parent}</Txt>
                    </Pressable>
                  </Animated.View>
                ))
              : null}
            {q && q.trim().length > 1 && !results.length ? <Txt style={{ color: "#CFC5BF" }}>Try the nearest bigger town.</Txt> : <Txt style={{ color: "#CFC5BF" }}>It sets your local quests and leaderboards.</Txt>}
          </View>
          <Pressable
            onPress={() => {
              tap();
              router.push("/home-club");
            }}
            accessibilityRole="button"
            style={({ pressed }) => [s.town, { backgroundColor: pressed ? colors.panel2 : colors.panel }]}
          >
            <Txt style={{ fontFamily: fonts.bodySemi, fontSize: 18 }}>{club ?? "Pick your home club"}</Txt>
            <Txt style={{ fontSize: 15, color: "#CFC5BF" }}>{club ? "Your home club" : "It opens five extra quests"}</Txt>
          </Pressable>
          <View>
            <Segments label="Your hunter's body" options={[["female", "Female"], ["male", "Male"], ["unsaid", "Not saying"]] as const} value={gender ?? "unsaid"} onChange={setGender} />
            <Txt style={{ color: "#CFC5BF", marginTop: -8 }}>Only you can see this.</Txt>
          </View>
        </View>
      </ScrollView>
      <PinnedBar>
        <View style={{ flex: 1, gap: 10 }}>
          {error ? (
            <Txt accessibilityRole="alert" style={{ textAlign: "center" }}>
              {noWidow(error)}
            </Txt>
          ) : null}
          <Button label="Save" busy={busy} onPress={save} style={{ borderRadius: 28 }} />
        </View>
      </PinnedBar>
      <BackButton onPress={() => (router.canGoBack() ? router.back() : router.replace("/settings"))} />
    </KeyboardAvoidingView>
  );
}

const s = StyleSheet.create({
  search: { height: 58, flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 18 },
  input: { flex: 1, height: 58, color: colors.white, fontFamily: fonts.bodySemi, fontSize: 18 },
  town: { minHeight: 64, paddingHorizontal: 16, borderRadius: 18, justifyContent: "center", gap: 2 },
  body: { fontSize: 17, lineHeight: 24, color: "#DDD2CB", textAlign: "center", marginTop: 12 },
  alt: { height: 48, marginTop: 4, alignItems: "center", justifyContent: "center" },
});
