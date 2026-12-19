import { router, useLocalSearchParams } from "expo-router";
import { useRef, useState } from "react";
import type { HostInstance } from "react-native";
import { Platform, Pressable, ScrollView, StyleSheet, View } from "react-native";
import Animated from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { captureRef } from "react-native-view-shot";
import { useAuth } from "@/lib/auth";
import {
  EXPRESSIONS,
  OPTIONAL,
  SLOT_LABEL,
  TABS,
  defaultLook,
  fits,
  startersFor,
  switchBody,
  getWardrobe,
  saveLook,
  saveLookPictures,
  wearing,
  type Item,
  type Look,
  type Slot,
  type Wardrobe,
} from "@/lib/character";
import { useLoad } from "@/lib/data";
import { Character } from "@/ui/Character";
import { BackHeader } from "@/ui/Header";
import { LockIcon } from "@/ui/icons";
import { Glow } from "@/ui/fx";
import { Button, Chip, ErrorNote, Kicker, Loading, Panel, Txt, tap } from "@/ui/kit";
import { rise } from "@/ui/motion";
import { colors, fonts } from "@/theme";

/** Face and hair tiles show the head close up; everything else shows the whole hunter. */
const HEAD_SLOTS: Slot[] = ["eyes", "brows", "nose", "mouth", "mark", "beard", "hair", "headwear", "glasses"];

function toBytes(b64: string): ArrayBuffer {
  const bin = globalThis.atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out.buffer;
}

export default function CharacterStudio() {
  const insets = useSafeAreaInsets();
  const { first } = useLocalSearchParams<{ first?: string }>();
  const { session } = useAuth();
  const uid = session?.user.id ?? null;
  const data = useLoad(() => getWardrobe(uid), [uid]);
  const w = data.data;

  if (!session) {
    return (
      <View style={s.fill}>
        <BackHeader title="Your hunter" />
        <Panel style={{ margin: 16, gap: 12 }}>
          <Txt v="h2">Sign in to make your hunter</Txt>
          <Button label="Sign in or join" onPress={() => router.push("/sign-in")} />
        </Panel>
      </View>
    );
  }

  return (
    <View style={s.fill}>
      <BackHeader title={first ? "Make your hunter" : "Your hunter"} />
      {data.error ? <ErrorNote message={data.error} onRetry={data.reload} /> : null}
      {!w ? <Loading /> : <Studio w={w} uid={uid!} first={Boolean(first)} bottom={insets.bottom} />}
    </View>
  );
}

function Studio({ w, uid, first, bottom }: { w: Wardrobe; uid: string; first: boolean; bottom: number }) {
  const [look, setLook] = useState<Look | null>(() => defaultLook(w));
  const [tab, setTab] = useState(TABS[0].key);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const fullRef = useRef<HostInstance>(null);
  const headRef = useRef<HostInstance>(null);

  if (!look) return <ErrorNote message="The wardrobe is empty. Try again soon." />;
  const dirty = !w.look || JSON.stringify(look) !== JSON.stringify(w.look) || !w.headPath;
  const current = TABS.find((t) => t.key === tab)!;
  const colours = (kind: "skin" | "hair" | "eye") => w.colours.filter((c) => c.kind === kind);

  async function save() {
    if (!look) return;
    setBusy(true);
    setNote(null);
    try {
      await saveLook(look);
      // The saved picture is what friends see in lists. On the web preview the snapshot isn't available.
      if (Platform.OS !== "web") {
        try {
          const full = await captureRef(fullRef, { format: "png", result: "base64" });
          const head = await captureRef(headRef, { format: "png", result: "base64", width: 256, height: 256 });
          await saveLookPictures(uid, toBytes(full), toBytes(head));
        } catch {
          setNote("Look saved. Your picture will update next time you save.");
        }
      }
      tap("success");
      if (first) router.replace("/me");
      else router.back();
    } catch (e) {
      setNote(e instanceof Error ? e.message : "Couldn't save your look.");
    } finally {
      setBusy(false);
    }
  }

  function pick(item: Item) {
    if (!look) return;
    if (!w.owned.has(item.id)) {
      router.push({ pathname: "/item/[id]", params: { id: String(item.id) } });
      return;
    }
    tap();
    setLook(wearing(look, item, w));
  }

  return (
    <>
      <ScrollView contentContainerStyle={{ paddingBottom: 110 + bottom, gap: 14 }}>
        <View style={s.stage}>
          <Glow size={340} opacity={0.32} style={{ top: -10 }} />
          <View ref={fullRef} collapsable={false} style={{ backgroundColor: "transparent" }}>
            <Character wardrobe={w} look={look} width={170} />
          </View>
          <View style={s.headChip}>
            <View ref={headRef} collapsable={false} style={s.headRing}>
              <Character wardrobe={w} look={look} width={56} crop="head" />
            </View>
            <Txt v="small" style={{ fontSize: 11 }}>
              Your icon
            </Txt>
          </View>
          <Pressable accessibilityRole="button" onPress={() => router.push("/shop")} style={s.shopLink} hitSlop={8}>
            <Txt style={{ fontFamily: fonts.monoMedium, fontSize: 11, color: colors.orange }}>SHOP ›</Txt>
          </Pressable>
        </View>
        <Txt v="small" style={{ textAlign: "center", paddingHorizontal: 32 }}>
          Draft drawings for now. The finished artwork will replace them.
        </Txt>

        {first && w.starters.length ? (
          <Animated.View entering={Platform.OS === "web" ? undefined : rise(40)} style={{ gap: 8 }}>
            <Kicker style={{ paddingHorizontal: 16 }}>Start from a look</Kicker>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 16, gap: 10 }}>
              {startersFor(w).map((st) => (
                <Pressable
                  key={st.name}
                  accessibilityRole="button"
                  accessibilityLabel={`Start from ${st.name}`}
                  onPress={() => {
                    tap();
                    setLook(st.look);
                  }}
                  style={[s.tile, { width: 96, height: 150 }]}
                >
                  <Character wardrobe={w} look={st.look} width={64} />
                  <Txt v="small" numberOfLines={1} style={{ color: colors.white }}>
                    {st.name}
                  </Txt>
                </Pressable>
              ))}
            </ScrollView>
          </Animated.View>
        ) : null}

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 16, gap: 8 }}>
          {TABS.map((t) => (
            <Chip key={t.key} label={t.label} active={t.key === tab} onPress={() => setTab(t.key)} />
          ))}
        </ScrollView>

        {tab === "body" ? <Swatches label="Skin" list={colours("skin")} value={look.skin} onPick={(c) => setLook({ ...look, skin: c })} /> : null}
        {tab === "face" ? (
          <View style={{ gap: 8 }}>
            <Kicker style={{ paddingHorizontal: 16 }}>Expression</Kicker>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 16, gap: 8 }}>
              {EXPRESSIONS.map((e) => (
                <Chip key={e.key} label={e.label} active={look.expression === e.key} onPress={() => { tap(); setLook({ ...look, expression: e.key }); }} />
              ))}
            </ScrollView>
          </View>
        ) : null}
        {tab === "face" ? <Swatches label="Eye colour" list={colours("eye")} value={look.eye_colour} onPick={(c) => setLook({ ...look, eye_colour: c })} /> : null}
        {tab === "hair" ? <Swatches label="Hair colour" list={colours("hair")} value={look.hair_colour} onPick={(c) => setLook({ ...look, hair_colour: c })} /> : null}

        {tab === "body" ? <BodyPicker w={w} look={look} onPick={(b) => setLook(switchBody(w, look, b))} /> : null}

        {current.slots.map((slot) => {
          if (slot === "body") return null;
          // Only items that fit this body's gender are offered; the rest come back on a switch.
          const items = w.items.filter((i) => i.slot === slot && fits(w, i, look.body));
          // A slot with one fixed choice (the mouth follows the expression) needs no row.
          if (!items.length || (items.length === 1 && !OPTIONAL.includes(slot) && look.worn[slot] === items[0].id)) return null;
          const worn = look.worn[slot];
          return (
            <View key={slot} style={{ gap: 8 }}>
              <Kicker style={{ paddingHorizontal: 16 }}>{SLOT_LABEL[slot]}</Kicker>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 16, gap: 10 }}>
                {OPTIONAL.includes(slot) ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityState={{ selected: worn == null }}
                    onPress={() => {
                      tap();
                      const next = { ...look.worn };
                      delete next[slot];
                      setLook({ ...look, worn: next });
                    }}
                    style={[s.tile, worn == null && s.tileOn, { justifyContent: "center" }]}
                  >
                    <Txt v="small">None</Txt>
                  </Pressable>
                ) : null}
                {items.map((item) => (
                  <ItemTile key={item.id} w={w} look={look} item={item} on={worn === item.id} owned={w.owned.has(item.id)} head={HEAD_SLOTS.includes(slot)} onPress={() => pick(item)} />
                ))}
              </ScrollView>
            </View>
          );
        })}
      </ScrollView>

      <View style={[s.bar, { paddingBottom: bottom + 12 }]}>
        {note ? (
          <Txt v="small" style={{ marginBottom: 6 }}>
            {note}
          </Txt>
        ) : null}
        <Button label={first ? "This is me" : "Save look"} busy={busy} disabled={!dirty} onPress={save} />
      </View>
    </>
  );
}

const BUILDS = [
  { key: "athletic", label: "Athletic" },
  { key: "broad", label: "Broad" },
];

/** Female / Male switch over one tile per build (Sam, 17 Dec). A build not drawn yet for that gender shows as coming soon. */
function BodyPicker({ w, look, onPick }: { w: Wardrobe; look: Look; onPick: (body: Item) => void }) {
  const current = w.byId.get(look.body);
  const bodies = w.items.filter((i) => i.slot === "body");
  const gender = current?.gender ?? "female";
  const pickGender = (g: "female" | "male") => {
    if (g === gender) return;
    const next = bodies.find((b) => b.gender === g && b.build === current?.build) ?? bodies.find((b) => b.gender === g);
    if (next) {
      tap();
      onPick(next);
    }
  };
  return (
    <View style={{ gap: 8 }}>
      <Kicker style={{ paddingHorizontal: 16 }}>Body</Kicker>
      <View style={{ flexDirection: "row", gap: 8, paddingHorizontal: 16 }}>
        <Chip label="Female" active={gender === "female"} onPress={() => pickGender("female")} />
        <Chip label="Male" active={gender === "male"} onPress={() => pickGender("male")} />
      </View>
      <View style={{ flexDirection: "row", gap: 10, paddingHorizontal: 16 }}>
        {BUILDS.map((b) => {
          const body = bodies.find((i) => i.gender === gender && i.build === b.key);
          const on = body?.id === look.body;
          return (
            <Pressable
              key={b.key}
              accessibilityRole="button"
              accessibilityLabel={body ? `${b.label} build` : `${b.label} build, coming soon`}
              accessibilityState={{ selected: on, disabled: !body }}
              disabled={!body}
              onPress={() => {
                if (!body) return;
                tap();
                onPick(body);
              }}
              style={[s.tile, on && s.tileOn, !body && { opacity: 0.4 }]}
            >
              {body ? <Character wardrobe={w} look={switchBody(w, look, body)} width={40} /> : null}
              <Txt v="small" style={{ color: colors.white, fontSize: 12 }}>
                {b.label}
              </Txt>
              {!body ? <Txt style={{ fontFamily: fonts.monoMedium, fontSize: 9, color: colors.grey }}>COMING SOON</Txt> : null}
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

function ItemTile({ w, look, item, on, owned, head, onPress }: { w: Wardrobe; look: Look; item: Item; on: boolean; owned: boolean; head: boolean; onPress: () => void }) {
  const tried = wearing(look, item, w);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${item.name}${owned ? "" : item.source === "prize" ? ", prize item" : `, ${item.price} coins in the Shop`}`}
      accessibilityState={{ selected: on }}
      onPress={onPress}
      style={[s.tile, on && s.tileOn]}
    >
      <View style={{ opacity: owned ? 1 : 0.45 }}>
        {head ? <Character wardrobe={w} look={tried} width={64} crop="head" /> : <Character wardrobe={w} look={tried} width={40} />}
      </View>
      <Txt v="small" numberOfLines={1} style={{ color: owned ? colors.white : colors.grey, fontSize: 12 }}>
        {item.name}
      </Txt>
      {!owned ? (
        <View style={s.lock}>
          <LockIcon size={12} color={colors.white} />
          <Txt style={{ fontFamily: fonts.monoMedium, fontSize: 10, color: colors.white }}>{item.source === "prize" ? "PRIZE" : item.price}</Txt>
        </View>
      ) : null}
    </Pressable>
  );
}

function Swatches({ label, list, value, onPick }: { label: string; list: { code: string; name: string; hex: string }[]; value: string; onPick: (code: string) => void }) {
  return (
    <View style={{ gap: 8 }}>
      <Kicker style={{ paddingHorizontal: 16 }}>{label}</Kicker>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 16, gap: 10 }}>
        {list.map((c) => (
          <Pressable
            key={c.code}
            accessibilityRole="button"
            accessibilityLabel={c.name}
            accessibilityState={{ selected: c.code === value }}
            onPress={() => {
              tap();
              onPick(c.code);
            }}
            style={[s.swatch, { backgroundColor: c.hex }, c.code === value && s.swatchOn]}
          />
        ))}
      </ScrollView>
    </View>
  );
}

const s = StyleSheet.create({
  fill: { flex: 1, backgroundColor: colors.black },
  stage: { alignItems: "center", paddingTop: 8, overflow: "hidden" },
  headChip: { position: "absolute", left: 16, bottom: 8, alignItems: "center", gap: 4 },
  headRing: { width: 56, height: 56, borderRadius: 28, overflow: "hidden", backgroundColor: colors.panel2, borderWidth: 1, borderColor: colors.line },
  shopLink: { position: "absolute", right: 16, top: 12, paddingVertical: 6, paddingHorizontal: 10, borderRadius: 99, borderWidth: 1, borderColor: colors.orange },
  tile: { width: 84, height: 112, borderRadius: 14, backgroundColor: colors.panel, borderWidth: 1, borderColor: colors.line, alignItems: "center", justifyContent: "flex-end", padding: 6, gap: 4, overflow: "hidden" },
  tileOn: { borderColor: colors.orange, borderWidth: 2 },
  lock: { position: "absolute", top: 6, right: 6, flexDirection: "row", alignItems: "center", gap: 3, backgroundColor: "rgba(0,0,0,0.7)", borderRadius: 8, paddingHorizontal: 5, paddingVertical: 2 },
  swatch: { width: 38, height: 38, borderRadius: 19, borderWidth: 2, borderColor: colors.greyDark },
  swatchOn: { borderColor: colors.orange, borderWidth: 3 },
  bar: { position: "absolute", left: 0, right: 0, bottom: 0, paddingHorizontal: 16, paddingTop: 12, backgroundColor: "rgba(0,0,0,0.92)", borderTopWidth: 1, borderTopColor: colors.line },
});
