import { router } from "expo-router";
import { useEffect, useRef, useState } from "react";
import type { HostInstance } from "react-native";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import Animated from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAuth } from "@/lib/auth";
import { defaultLook, fits, getWardrobe, saveLook, startersFor, wearing, type Look, type Wardrobe } from "@/lib/character";
import { useLoad } from "@/lib/data";
import { saveLookWithPictures } from "@/lib/save-look";
import { Character } from "@/ui/Character";
import { Glow } from "@/ui/fx";
import { Button, ErrorNote, Kicker, Loading, Txt, tap } from "@/ui/kit";
import { cascade, rise } from "@/ui/motion";
import { Steps } from "@/ui/Steps";
import { colors, fonts, radius } from "@/theme";

/**
 * Walkthrough step 7: a quick hunter. Pick a starter look, a hairstyle, hair colour and skin; "This is me"
 * saves and carries on to the Free vs Hunter Pro page. "More options" opens the full studio, whose
 * "Done, carry on" comes back into the walkthrough (Sam, 21 Dec).
 */
export default function MakeHunter() {
  const insets = useSafeAreaInsets();
  const { session } = useAuth();
  const uid = session?.user.id ?? null;
  const data = useLoad(() => getWardrobe(uid), [uid]);
  useEffect(() => {
    if (!uid) router.replace("/welcome");
  }, [uid]);
  return (
    <View style={{ flex: 1, backgroundColor: colors.black }}>
      <Steps at={7} />
      <View style={{ flex: 1, paddingTop: insets.top + 50 }}>
        {data.error ? <ErrorNote message={data.error} onRetry={data.reload} /> : null}
        {data.data && uid ? <Maker w={data.data} uid={uid} bottom={insets.bottom} /> : !data.error ? <Loading /> : null}
      </View>
    </View>
  );
}

function Maker({ w, uid, bottom }: { w: Wardrobe; uid: string; bottom: number }) {
  const [look, setLook] = useState<Look | null>(() => defaultLook(w));
  const [busy, setBusy] = useState<"save" | "more" | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const fullRef = useRef<HostInstance>(null);
  const headRef = useRef<HostInstance>(null);
  if (!look) return <ErrorNote message="The wardrobe is empty. Try again soon." />;

  const starters = startersFor(w).slice(0, 4);
  const hairs = w.items.filter((i) => i.slot === "hair" && w.owned.has(i.id) && fits(w, i, look.body));
  const colours = (kind: "hair" | "skin") => w.colours.filter((c) => c.kind === kind);

  const done = async () => {
    setBusy("save");
    setNote(null);
    try {
      const n = await saveLookWithPictures(uid, look, fullRef, headRef);
      if (n) setNote(n);
      tap("success");
      router.replace("/pro-intro");
    } catch (e) {
      setNote(e instanceof Error ? e.message : "Couldn't save your hunter.");
    } finally {
      setBusy(null);
    }
  };

  // The studio starts from the saved look, so save what's picked so far first.
  const more = async () => {
    setBusy("more");
    setNote(null);
    try {
      await saveLook(look);
      router.push({ pathname: "/character", params: { walk: "1" } });
    } catch (e) {
      setNote(e instanceof Error ? e.message : "Couldn't save your hunter.");
    } finally {
      setBusy(null);
    }
  };

  return (
    <>
      <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 150 + bottom, gap: 18 }}>
        <Txt v="display">Make your hunter</Txt>
        <View style={{ alignItems: "center", height: 220 }}>
          <Glow size={300} opacity={0.4} style={{ top: -30 }} />
          <View ref={fullRef} collapsable={false}>
            <Character wardrobe={w} look={look} width={120} />
          </View>
          <View style={s.icon}>
            <View ref={headRef} collapsable={false} style={s.iconRing}>
              <Character wardrobe={w} look={look} width={48} crop="head" />
            </View>
            <Txt v="small" style={{ fontSize: 11 }}>Your icon</Txt>
          </View>
        </View>

        {starters.length ? (
          <Animated.View entering={rise(60)} style={{ gap: 8 }}>
            <Kicker>Start from a look</Kicker>
            <View style={{ flexDirection: "row", gap: 8 }}>
              {starters.map((st) => {
                const on = JSON.stringify(st.look.worn) === JSON.stringify(look.worn) && st.look.body === look.body;
                return (
                  <Pressable
                    key={st.name}
                    accessibilityRole="button"
                    accessibilityLabel={`Start from ${st.name}`}
                    accessibilityState={{ selected: on }}
                    onPress={() => {
                      tap();
                      // Keep the colours already picked; take the outfit, body and hair.
                      setLook({ ...st.look, skin: look.skin, hair_colour: look.hair_colour, eye_colour: look.eye_colour });
                    }}
                    style={[s.look, on && s.on]}
                  >
                    <View style={s.lookHead}>
                      <Character wardrobe={w} look={{ ...st.look, skin: look.skin, hair_colour: look.hair_colour }} width={48} crop="head" />
                    </View>
                    <Txt numberOfLines={1} style={{ fontFamily: fonts.bodySemi, fontSize: 12, color: on ? colors.white : colors.grey }}>
                      {st.name}
                    </Txt>
                  </Pressable>
                );
              })}
            </View>
          </Animated.View>
        ) : null}

        {hairs.length ? (
          <Animated.View entering={rise(cascade(1, 60))} style={{ gap: 10 }}>
            <Kicker>Hair</Kicker>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 12 }} style={{ marginHorizontal: -20 }}>
              <View style={{ width: 8 }} />
              {hairs.map((h) => {
                const on = look.worn.hair === h.id;
                return (
                  <Pressable
                    key={h.id}
                    accessibilityRole="button"
                    accessibilityLabel={`${h.name} hair`}
                    accessibilityState={{ selected: on }}
                    onPress={() => {
                      tap();
                      setLook(wearing(look, h, w));
                    }}
                    style={{ alignItems: "center", gap: 4, width: 60 }}
                  >
                    <View style={[s.hair, on && s.hairOn]}>
                      <Character wardrobe={w} look={wearing(look, h, w)} width={52} crop="head" />
                    </View>
                    <Txt numberOfLines={1} style={{ fontFamily: fonts.bodySemi, fontSize: 11, color: on ? colors.white : colors.grey }}>
                      {h.name}
                    </Txt>
                  </Pressable>
                );
              })}
              <View style={{ width: 8 }} />
            </ScrollView>
            <Swatches list={colours("hair")} value={look.hair_colour} onPick={(c) => setLook({ ...look, hair_colour: c })} label="Hair colour" />
          </Animated.View>
        ) : null}

        <Animated.View entering={rise(cascade(2, 60))} style={{ gap: 10 }}>
          <Kicker>Skin</Kicker>
          <Swatches list={colours("skin")} value={look.skin} onPick={(c) => setLook({ ...look, skin: c })} label="Skin" />
        </Animated.View>
      </ScrollView>

      <View style={[s.bar, { paddingBottom: bottom + 12 }]}>
        {note ? <Txt v="small" style={{ marginBottom: 6 }}>{note}</Txt> : null}
        <Button label="This is me" busy={busy === "save"} disabled={!!busy} onPress={done} />
        <Button kind="ghost" label="More options: face, kit and more" busy={busy === "more"} disabled={!!busy} onPress={more} />
      </View>
    </>
  );
}

function Swatches({ list, value, onPick, label }: { list: { code: string; name: string; hex: string }[]; value: string; onPick: (code: string) => void; label: string }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 12, paddingVertical: 4, paddingHorizontal: 4 }}>
      {list.map((c) => (
        <Pressable
          key={c.code}
          accessibilityRole="button"
          accessibilityLabel={`${label}: ${c.name}`}
          accessibilityState={{ selected: c.code === value }}
          hitSlop={4}
          onPress={() => {
            tap();
            onPick(c.code);
          }}
          style={[s.swatch, { backgroundColor: c.hex }, c.code === value && s.swatchOn]}
        />
      ))}
    </ScrollView>
  );
}

const s = StyleSheet.create({
  icon: { position: "absolute", left: 0, bottom: 4, alignItems: "center", gap: 4 },
  iconRing: { width: 48, height: 48, borderRadius: 24, overflow: "hidden", backgroundColor: colors.panel2, borderWidth: 1, borderColor: colors.line },
  look: { flex: 1, alignItems: "center", gap: 4, paddingTop: 8, paddingBottom: 6, borderRadius: radius.md, backgroundColor: colors.panel, borderWidth: 1, borderColor: colors.greyDark },
  lookHead: { width: 48, height: 48, borderRadius: 24, overflow: "hidden", backgroundColor: colors.panel2 },
  on: { borderColor: colors.orange, borderWidth: 2 },
  hair: { width: 52, height: 52, borderRadius: 26, overflow: "hidden", backgroundColor: colors.panel2, borderWidth: 1, borderColor: colors.greyDark },
  hairOn: { borderColor: colors.orange, borderWidth: 2 },
  swatch: { width: 30, height: 30, borderRadius: 15, borderWidth: 1, borderColor: colors.greyDark },
  swatchOn: { borderColor: colors.orange, borderWidth: 3 },
  bar: { position: "absolute", left: 0, right: 0, bottom: 0, paddingHorizontal: 20, paddingTop: 12, gap: 4, backgroundColor: "rgba(0,0,0,0.92)", borderTopWidth: 1, borderTopColor: colors.line },
});
