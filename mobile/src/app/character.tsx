import { router, useLocalSearchParams } from "expo-router";
import { Fragment, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { BackHandler, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from "react-native";
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAuth } from "@/lib/auth";
import {
  EXPRESSIONS,
  OPTIONAL,
  TABS,
  buyItem,
  defaultLook,
  fits,
  getCoins,
  getPrizeTags,
  getShop,
  getWardrobe,
  saveLook,
  startersFor,
  switchBody,
  wearing,
  type Box,
  type Item,
  type Look,
  type ShopState,
  type Slot,
  type StudioTab,
  type Wardrobe,
} from "@/lib/character";
import { useLoad } from "@/lib/data";
import { BackButton, GlassButton } from "@/ui/club";
import { CHAR_RATIO, Character } from "@/ui/Character";
import { LockIcon, ShuffleIcon } from "@/ui/icons";
import { Button, ErrorNote, Loading, Txt, tap } from "@/ui/kit";
import { Lift } from "@/ui/Lift";
import { Blaze, Glass } from "@/ui/light";
import { EASE } from "@/ui/motion";
import { Portraits, type PortraitsHandle } from "@/ui/Portraits";
import { Rising } from "@/ui/quest";
import { Price } from "@/ui/shop";
import { colors, fonts } from "@/theme";

type Extras = { shop: ShopState | null; coins: number; prizes: Map<number, { tag: string; how: string }> };

const leave = () => (router.canGoBack() ? router.back() : router.replace("/me"));

/** The studio: your hunter fills the screen, and everything they can wear is on one tray (Sam, 22 Dec). */
export default function CharacterStudio() {
  const { first, walk } = useLocalSearchParams<{ first?: string; walk?: string }>();
  const { session } = useAuth();
  const uid = session?.user.id ?? null;
  const data = useLoad(async () => {
    const [w, shop, coins, prizes] = await Promise.all([
      getWardrobe(uid),
      getShop().catch(() => null),
      uid ? getCoins(uid).catch(() => 0) : Promise.resolve(0),
      getPrizeTags().catch(() => new Map()),
    ]);
    return { w, extras: { shop, coins, prizes } as Extras };
  }, [uid]);
  const d = data.data;

  if (session && d)
    return <Studio key={JSON.stringify(d.w.look)} w={d.w} extras={d.extras} uid={session.user.id} refresh={data.reload} first={Boolean(first)} walk={Boolean(walk)} />;
  return (
    <View style={s.fill}>
      <Blaze low />
      <View style={{ flex: 1, justifyContent: "center", padding: 20, gap: 18 }}>
        {!session ? (
          <>
            <Txt v="display" style={{ textAlign: "center" }} accessibilityRole="header">
              Sign in to make your Hunter
            </Txt>
            <Button label="Sign in or join" onPress={() => router.push("/sign-in")} />
          </>
        ) : data.error ? (
          <ErrorNote message={data.error} onRetry={data.reload} />
        ) : (
          <Loading />
        )}
      </View>
      <BackButton onPress={leave} />
    </View>
  );
}

const LOOKS: StudioTab = { key: "looks", label: "Looks", slots: [] };
const pickOne = <T,>(list: T[]): T | undefined => list[Math.floor(Math.random() * list.length)];

/**
 * walk: opened from the welcome's "Fine-tune". Saving goes back there to pick a username, and only things
 * they already own are on the tray. first: opened from Me by someone with no hunter yet.
 */
function Studio({ w, extras, uid, refresh, first, walk }: { w: Wardrobe; extras: Extras; uid: string; refresh: () => void; first: boolean; walk: boolean }) {
  const insets = useSafeAreaInsets();
  const { width: W } = useWindowDimensions();
  const [start] = useState(() => defaultLook(w));
  const [look, setLook] = useState<Look | null>(start);
  /** An item they don't own yet, on the hunter to see how it looks. It's never saved. */
  const [trying, setTrying] = useState<Item | null>(null);
  /** Bought just now, until the wardrobe has caught up. */
  const [bought, setBought] = useState<{ id: number; price: number }[]>([]);
  const [tabKey, setTab] = useState(first ? LOOKS.key : TABS[0]!.key);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [asking, setAsking] = useState(false);
  const pictures = useRef<PortraitsHandle>(null);

  const changed = JSON.stringify(look) !== JSON.stringify(w.look ?? start);
  const back = useCallback(() => {
    if (changed) setAsking(true);
    else leave();
  }, [changed]);
  useEffect(() => {
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      back();
      return true;
    });
    return () => sub.remove();
  }, [back]);

  const { shop, prizes } = extras;
  const coins = bought.reduce((left, b) => (w.owned.has(b.id) ? left : left - b.price), extras.coins);
  const owns = (i: Item) => w.owned.has(i.id) || bought.some((b) => b.id === i.id);
  /** What's on the shelf for a slot: things that fit, and that they own or could still get. */
  const shelf = (slot: Slot, body: number) =>
    w.items.filter((i) => i.slot === slot && fits(w, i, body) && (owns(i) || (!walk && (i.source === "prize" || !!shop?.items.some((x) => x.id === i.id)))));

  if (!look) return <ErrorNote message="The wardrobe is empty. Try again soon." />;
  const tabs = [...(first ? [LOOKS] : []), ...TABS.filter((t) => !t.slots.length || t.slots.some((sl) => shelf(sl, look.body).length > 1 || (OPTIONAL.includes(sl) && shelf(sl, look.body).length)))];
  const tab = tabs.find((t) => t.key === tabKey) ?? tabs[0]!;
  const shown = trying ? wearing(look, trying, w) : look;
  const gender = w.byId.get(look.body)?.gender;
  const sleeves = look.worn.top != null && Boolean(w.byId.get(look.worn.top)?.longSleeves);
  /** Wrist things are shown on bare arms, whatever top they have on. */
  const bareArms = (l: Look): Look => {
    const tee = w.items.find((i) => i.slot === "top" && i.source === "starter" && !i.longSleeves && fits(w, i, l.body));
    return tee ? { ...l, worn: { ...l.worn, top: tee.id } } : l;
  };
  const setGender = (to: "female" | "male") => {
    const head = w.byId.get(look.body)?.head;
    const next = w.items.find((i) => i.slot === "body" && i.gender === to && i.head === head) ?? w.items.find((i) => i.slot === "body" && i.gender === to);
    if (next) change(switchBody(w, look, next));
  };
  const forSale = trying?.source === "shop" ? shop?.items.find((i) => i.id === trying.id) : undefined;
  const short = forSale ? forSale.price - coins : 0;

  const change = (next: Look) => {
    tap();
    setNote(null);
    setTrying(null);
    setLook(next);
  };
  const pick = (item: Item) => {
    if (owns(item)) {
      change(wearing(look, item, w));
      if (item.slot === "wrist" && sleeves) setNote("It’s under your sleeves. Change your top to see it.");
      return;
    }
    // Only when Admin has made the Shop Pro only: a tap on a locked item goes to Pro (Sam, 22 Dec).
    if (item.source === "shop" && !shop?.can_shop) return router.push("/pro");
    tap();
    setNote(null);
    setTrying(item);
  };
  const surprise = () => {
    // Nobody is given a hijab by chance.
    const mine = (slot: Slot) => pickOne(shelf(slot, look.body).filter((i) => owns(i) && !i.coversHair));
    let next = look;
    for (const slot of ["hair", "top", "bottoms"] as const) {
      const item = mine(slot);
      if (item) next = wearing(next, item, w);
    }
    const hair = pickOne(w.colours.filter((c) => c.kind === "hair"));
    change({ ...next, hair_colour: hair?.code ?? next.hair_colour, expression: pickOne([...EXPRESSIONS])!.key });
  };

  async function save() {
    if (!look) return;
    setAsking(false);
    setBusy(true);
    setNote(null);
    try {
      await saveLook(look);
      await pictures.current?.save(uid);
      tap("success");
      if (walk) router.dismissTo({ pathname: "/make-hunter", params: { name: "1" } });
      else if (first) router.replace("/me");
      else leave();
    } catch (e) {
      setNote(e instanceof Error ? e.message : "Couldn't save your look. Try again.");
    } finally {
      setBusy(false);
    }
  }
  async function buy() {
    if (!look || !trying || !forSale) return;
    setBusy(true);
    setNote(null);
    try {
      const r = await buyItem(trying.id);
      if (r === "bought" || r === "already_owned") {
        tap("success");
        setBought([...bought, { id: trying.id, price: r === "bought" ? forSale.price : 0 }]);
        setLook(wearing(look, trying, w));
        setTrying(null);
        refresh();
      } else if (r === "sold_out") setNote("Someone just got the last one.");
      else setNote("This isn't on sale right now.");
    } catch (e) {
      setNote(e instanceof Error ? e.message : "Couldn't buy it. You haven't been charged.");
    } finally {
      setBusy(false);
    }
  }
  const main = (() => {
    const page = () => trying && router.push({ pathname: "/item/[id]", params: { id: String(trying.id) } });
    if (forSale) return short > 0 ? { label: `You need ${short.toLocaleString("en-GB")} more Coins`, go: page } : { label: `Buy for ${forSale.price.toLocaleString("en-GB")} Coins`, go: buy };
    if (trying) return { label: prizes.get(trying.id)?.how ?? "See how to win it", go: page };
    if (walk) return { label: "Done, carry on", go: save };
    if (first) return { label: "This is me", go: save };
    // Pictures for leaderboards are taken on saving, so a look without one can always be saved.
    return changed || !w.headPath ? { label: "Save look", go: save } : { label: "Done", go: leave };
  })();

  const swatches = tab.colour ? w.colours.filter((c) => c.kind === tab.colour) : [];
  const wide = Math.min(104, (W - 60) / 3.5);
  const tile = { w, width: wide };

  return (
    <View style={s.fill}>
      <Portraits ref={pictures} wardrobe={w} look={look} />
      <Blaze />
      <Stage w={w} look={shown} near={Boolean(tab.near)}>
        <View accessibilityRole="tablist">
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 14, gap: 2 }}>
            {tabs.map((t) => {
              const on = t.key === tab.key;
              return (
                <Pressable
                  key={t.key}
                  accessibilityRole="tab"
                  accessibilityLabel={t.label}
                  accessibilityState={{ selected: on }}
                  onPress={() => {
                    tap();
                    setTrying(null);
                    setNote(null);
                    setTab(t.key);
                  }}
                  style={[s.tab, on && { backgroundColor: "rgba(255,255,255,0.15)" }]}
                >
                  <Txt style={{ fontFamily: fonts.bodySemi, fontSize: 16, color: on ? colors.white : "#D8CCC5" }}>{t.label}</Txt>
                </Pressable>
              );
            })}
          </ScrollView>
        </View>

        {swatches.length ? (
          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingTop: 10, paddingHorizontal: 12 }}>
            <View style={{ flexDirection: "row" }} accessibilityRole="radiogroup">
              {swatches.map((c, n) => {
                const field = c.kind === "hair" ? "hair_colour" : c.kind === "eye" ? "eye_colour" : "skin";
                const on = look[field] === c.code;
                // Skins have no names (Sam, 23 Dec).
                const label = c.kind === "skin" ? `Skin ${n + 1} of ${swatches.length}` : `${c.name} ${c.kind === "hair" ? "hair" : "eyes"}`;
                return (
                  <Pressable key={c.code} accessibilityRole="radio" accessibilityLabel={label} accessibilityState={{ checked: on }} onPress={() => change({ ...look, [field]: c.code })} style={[s.swatch, on && { borderColor: colors.white }]}>
                    <View style={[s.dot, { backgroundColor: c.hex }]} />
                  </Pressable>
                );
              })}
            </View>
            {tab.key === "head" ? (
              <View style={s.genders} accessibilityRole="radiogroup">
                {(["female", "male"] as const).map((g) => (
                  <Pressable key={g} accessibilityRole="radio" accessibilityState={{ checked: gender === g }} onPress={() => gender !== g && setGender(g)} style={[s.gender, gender === g && { backgroundColor: "rgba(255,255,255,0.18)" }]}>
                    <Txt style={{ fontFamily: fonts.bodySemi, fontSize: 15, color: gender === g ? colors.white : "#D8CCC5" }}>{g === "female" ? "Female" : "Male"}</Txt>
                  </Pressable>
                ))}
              </View>
            ) : null}
          </View>
        ) : null}

        <ScrollView key={tab.key} horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 12, gap: 10 }}>
          {tab.key === "looks"
            ? startersFor(w).map((x) => (
                <Tile {...tile} key={x.name} look={x.look} name={x.name} peek={PEEK.whole} on={look.body === x.look.body && JSON.stringify(look.worn) === JSON.stringify(x.look.worn)} onPress={() => change(x.look)} />
              ))
            : null}
          {tab.key === "mood"
            ? EXPRESSIONS.map((e) => <Tile {...tile} key={e.key} look={{ ...look, expression: e.key }} name={e.label} peek={PEEK.face} on={look.expression === e.key} onPress={() => change({ ...look, expression: e.key })} />)
            : null}
          {tab.slots.map((slot, k) => {
            const items = shelf(slot, look.body);
            const maybe = OPTIONAL.includes(slot);
            // One fixed choice needs no place on the shelf.
            if (!items.length || (items.length === 1 && !maybe && look.worn[slot] === items[0]!.id)) return null;
            const worn = slot === "body" ? shown.body : shown.worn[slot];
            const base = slot === "wrist" && sleeves ? bareArms(look) : look;
            const bare = { ...look, worn: { ...look.worn } };
            delete bare.worn[slot];
            const peek = PEEK[slot];
            return (
              <Fragment key={slot}>
                {k > 0 ? <View style={{ width: 8 }} /> : null}
                {maybe ? <Tile {...tile} look={{ ...base, worn: { ...bare.worn, top: base.worn.top } }} name="None" peek={peek} on={worn == null} onPress={() => change(bare)} /> : null}
                {items.map((i, n) => (
                  <Tile
                    {...tile}
                    key={i.id}
                    look={wearing(base, i, w)}
                    // Heads are plain buttons, with no name or description (Sam, 23 Dec).
                    {...(slot === "body" ? { label: `Head ${n + 1} of ${items.length}` } : { name: i.name })}
                    peek={peek}
                    on={worn === i.id}
                    tag={owns(i) ? undefined : i.source === "prize" ? (prizes.get(i.id)?.tag ?? "Prize") : (shop?.items.find((x) => x.id === i.id)?.price ?? i.price ?? 0)}
                    locked={!owns(i) && i.source === "shop" && !shop?.can_shop}
                    onPress={() => pick(i)}
                  />
                ))}
              </Fragment>
            );
          })}
        </ScrollView>

        {note ? (
          <Txt accessibilityRole="alert" style={{ textAlign: "center", paddingHorizontal: 20, paddingTop: 10 }}>
            {note}
          </Txt>
        ) : null}
        <Button label={main.label} busy={busy} onPress={main.go} style={{ marginHorizontal: 14, marginTop: 14, borderRadius: 30 }} />
      </Stage>

      <BackButton onPress={back} />
      <View style={{ position: "absolute", top: insets.top + 8, right: 16 }}>
        <GlassButton label="Surprise me" onPress={surprise}>
          <ShuffleIcon color={colors.white} size={21} />
        </GlassButton>
      </View>

      <Lift open={asking} onClose={() => setAsking(false)} title="Keep this look?" done="Keep it" onDone={save} busy={busy}>
        <Button
          kind="secondary"
          label="Leave without saving"
          onPress={() => {
            setAsking(false);
            leave();
          }}
          style={{ marginBottom: 6 }}
        />
      </Lift>
    </View>
  );
}

/** Where the drawing starts and stops on its canvas, as fractions of its width. */
const HAIR_TOP = 0.1;
const FEET = 1.69;

/** The hunter over the tray. They glide closer for faces and hair, and step back to show an outfit. */
function Stage({ w, look, near, children }: { w: Wardrobe; look: Look; near: boolean; children: ReactNode }) {
  const insets = useSafeAreaInsets();
  const { width: W, height: H } = useWindowDimensions();
  const reduce = useReducedMotion();
  // Drawn at its biggest and shrunk from there, so it's always sharp.
  const big = W * 1.45;
  const top = insets.top + 26;
  const close = useSharedValue(near ? 1 : 0);
  const floor = useSharedValue(H * 0.6);
  const placed = useRef(false);
  useEffect(() => {
    close.set(withTiming(near ? 1 : 0, { duration: reduce ? 0 : 600, easing: EASE }));
  }, [near, reduce, close]);
  const hunter = useAnimatedStyle(() => {
    const room = floor.value - top;
    const face = Math.min(big, room / 0.62);
    const whole = Math.min(W * 0.9, (room - 8) / (FEET - HAIR_TOP));
    const width = whole + (face - whole) * close.value;
    const y = top - HAIR_TOP * width + (width * CHAR_RATIO) / 2;
    return { transform: [{ translateX: W / 2 - big / 2 }, { translateY: y - (big * CHAR_RATIO) / 2 }, { scale: width / big }] };
  });
  const cut = useAnimatedStyle(() => ({ height: floor.value + 44 }));
  return (
    <>
      {/* Cut off just behind the tray's rounded top, so nothing shows beside or under it. */}
      <Animated.View pointerEvents="none" style={[{ position: "absolute", left: 0, right: 0, top: 0, overflow: "hidden" }, cut]}>
        <Animated.View style={[{ position: "absolute", left: 0, top: 0 }, hunter]} accessible accessibilityRole="image" accessibilityLabel="Your Hunter">
          <Character wardrobe={w} look={look} width={big} />
        </Animated.View>
      </Animated.View>
      <View
        style={[s.tray, { bottom: Math.max(10, insets.bottom) }]}
        onLayout={(e) => {
          const y = e.nativeEvent.layout.y;
          floor.set(placed.current && !reduce ? withTiming(y, { duration: 600, easing: EASE }) : y);
          placed.current = true;
        }}
      >
        <Glass radius={44}>
          <View style={{ paddingVertical: 14, borderRadius: 44, overflow: "hidden" }}>{children}</View>
        </Glass>
      </View>
    </>
  );
}

const LIT = { light: "#FFC08A", mid: "#F16001", deep: "#8F1503" };

/** What each kind of tile looks at: a part of the hunter, in fractions of the canvas width. */
const PEEK: Record<Slot | "face" | "whole", Box> = {
  whole: { cx: 0.5, cy: 0.9, size: 1.56 },
  face: { cx: 0.5, cy: 0.345, size: 0.37 },
  body: { cx: 0.5, cy: 0.345, size: 0.37 },
  hair: { cx: 0.5, cy: 0.4, size: 0.62 },
  beard: { cx: 0.5, cy: 0.41, size: 0.36 },
  top: { cx: 0.5, cy: 0.73, size: 0.72 },
  bottoms: { cx: 0.5, cy: 1.14, size: 0.66 },
  shoes: { cx: 0.5, cy: 1.52, size: 0.6 },
  socks: { cx: 0.5, cy: 1.42, size: 0.62 },
  headwear: { cx: 0.5, cy: 0.31, size: 0.5 },
  glasses: { cx: 0.5, cy: 0.35, size: 0.36 },
  wrist: { cx: 0.25, cy: 0.88, size: 0.42 },
  racket: { cx: 0.2, cy: 1.2, size: 0.62 },
};

function Tile({
  w,
  look,
  name,
  label = name,
  peek,
  on,
  tag,
  locked,
  width,
  onPress,
}: {
  w: Wardrobe;
  look: Look;
  /** Shown under the tile. */ name?: string;
  /** Read out instead, for a tile with no name. */ label?: string;
  peek: Box;
  on: boolean;
  /** Not theirs yet: what it costs in coins, or how it's won. */ tag?: number | string;
  locked?: boolean;
  width: number;
  onPress: () => void;
}) {
  const height = width * 1.08;
  const full = width / peek.size;
  const view = useMemo(() => ({ ...peek, size: peek.size * 1.08 }), [peek]);
  const art = useMemo(() => ({ position: "absolute" as const, left: width / 2 - peek.cx * full, top: height / 2 - peek.cy * full }), [width, height, peek, full]);
  const cost = tag == null ? "" : locked ? ", needs Hunter Pro" : typeof tag === "number" ? `, ${tag} Coins` : `, ${tag} prize`;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${label ?? ""}${cost}`} accessibilityState={{ selected: on }} onPress={onPress} style={({ pressed }) => ({ width, transform: [{ scale: pressed ? 0.96 : 1 }] })}>
      <View style={[s.tile, { height }]}>
        {on ? <Rising fill={1} tint={LIT} stretch={1.15} /> : null}
        <Character wardrobe={w} look={look} width={full} view={view} style={art} />
        {locked ? (
          <View style={[s.tag, { width: 28, paddingHorizontal: 0, justifyContent: "center" }]}>
            <LockIcon size={14} color={colors.white} />
          </View>
        ) : tag != null ? (
          <View style={s.tag}>{typeof tag === "number" ? <Price coins={tag} size={12.5} style={{ gap: 4 }} /> : <Txt style={s.tagText}>{tag}</Txt>}</View>
        ) : null}
      </View>
      {name ? (
        <Txt numberOfLines={2} style={{ fontFamily: on ? fonts.bodySemi : fonts.bodyMedium, fontSize: 14, lineHeight: 17, minHeight: 34, textAlign: "center", marginTop: 7 }}>
          {name}
        </Txt>
      ) : null}
    </Pressable>
  );
}

const s = StyleSheet.create({
  fill: { flex: 1, backgroundColor: "#070404", overflow: "hidden" },
  tray: { position: "absolute", left: 10, right: 10 },
  tab: { height: 44, paddingHorizontal: 15, borderRadius: 22, justifyContent: "center" },
  swatch: { width: 44, height: 44, borderRadius: 22, borderWidth: 3, borderColor: "transparent", alignItems: "center", justifyContent: "center" },
  genders: { flexDirection: "row", padding: 3, borderRadius: 22, backgroundColor: "rgba(255,255,255,0.07)" },
  gender: { height: 38, paddingHorizontal: 13, borderRadius: 19, justifyContent: "center" },
  dot: { width: 32, height: 32, borderRadius: 16, borderWidth: 1, borderColor: "rgba(255,255,255,0.2)" },
  tile: { borderRadius: 26, overflow: "hidden", backgroundColor: "rgba(255,255,255,0.07)" },
  tag: { position: "absolute", right: 6, top: 6, height: 28, borderRadius: 14, paddingHorizontal: 9, flexDirection: "row", alignItems: "center", backgroundColor: "rgba(0,0,0,0.72)" },
  tagText: { fontFamily: fonts.bodySemi, fontSize: 12.5 },
});
