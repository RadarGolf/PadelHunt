import { router } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import { Alert, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from "react-native";
import Animated, { useAnimatedScrollHandler, useAnimatedStyle, useSharedValue, type SharedValue } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAuth } from "@/lib/auth";
import {
  SLOT_LABEL,
  coinsToPence,
  defaultLook,
  dressedIn,
  getCoins,
  getShop,
  getWardrobe,
  packPence,
  pounds,
  waitForCoins,
  type CoinProduct,
  type ShopBrand,
  type ShopItem,
  type Slot,
} from "@/lib/character";
import { getHeldPrizes, getRewards, getShipments, timeLeft, useLoad } from "@/lib/data";
import { buyCoins, getCoinProducts, purchasesReady } from "@/lib/purchases";
import { itemsOf, outfit } from "@/lib/shop";
import { EMBER_TINT, floorOf, tintFrom, type Tint } from "@/lib/tint";
import { Character, CHAR_RATIO, ItemArt } from "@/ui/Character";
import { MetalCoin } from "@/ui/coin";
import { Fade } from "@/ui/fx";
import { FilterIcon, LockIcon } from "@/ui/icons";
import { openItem } from "@/ui/item-store";
import { Chip, ErrorNote, Loading, Txt, tap } from "@/ui/kit";
import { Lift } from "@/ui/Lift";
import { Ember, Glass } from "@/ui/light";
import { rise } from "@/ui/motion";
import { BackGlass } from "@/ui/Page";
import { noWidow } from "@/ui/quest";
import { Backdrop, LockBadge, Price, Purse, Shelves, type Shelf } from "@/ui/shop";
import { colors, fonts, radius, TAB_SPACE } from "@/theme";

type Filter = "all" | "saved" | "limited" | Slot;
const GAP = 12;

/**
 * The Shop window (Sam, 21 Dec): big lit windows at the front, then everything on the shelves. Every
 * player can spend their Coins (Sam, 30 Dec). If Admin makes it Pro only, free players see a lock on each thing.
 */
export default function ShopScreen() {
  const insets = useSafeAreaInsets();
  const { session } = useAuth();
  const uid = session?.user.id ?? null;
  const data = useLoad(async () => {
    const [shop, w, coins] = await Promise.all([getShop(), getWardrobe(uid), uid ? getCoins(uid) : Promise.resolve(0)]);
    return { shop, w, coins };
  }, [uid]);
  // What's waiting on the codes page: codes to use, parcels still to come and prizes held for Pro.
  const won = useLoad(async () => {
    if (!uid) return null;
    const [codes, posted, held] = await Promise.all([getRewards(), getShipments(), getHeldPrizes()]);
    return {
      ready: codes.filter((c) => c.state === "ready").length + posted.filter((x) => x.status === "needs_address" || x.status === "address_given").length,
      held: held.length,
    };
  }, [uid]);
  const d = data.data;

  return (
    <View style={{ flex: 1, backgroundColor: colors.black }}>
      <Ember shift={-90} strength={0.7} />
      <View style={[s.top, { paddingTop: insets.top + 12 }]}>
        <BackGlass to="/me" />
        <Txt v="display" style={{ flex: 1, fontSize: 30, lineHeight: 36 }} accessibilityRole="header">
          Shop
        </Txt>
        {d && uid ? <Purse coins={d.coins} /> : null}
      </View>
      {data.error ? (
        <View style={{ padding: 16 }}>
          <ErrorNote message={data.error} onRetry={data.reload} />
        </View>
      ) : null}
      {d ? <Front shelf={d} uid={uid} bottom={TAB_SPACE + insets.bottom} reload={data.reload} won={uid ? wonLine(won.data) : null} /> : data.error ? null : <Loading />}
    </View>
  );
}

const wonLine = (w: { ready: number; held: number } | null) => (!w ? "" : w.ready ? `${w.ready} ready` : w.held ? `${w.held} held for you` : "None waiting");

/** Codes and prizes sit with the coins: everything you've won is spent from one place (Sam, 23 Dec). */
function Codes({ line }: { line: string }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={["Codes and prizes", line].filter(Boolean).join(", ")}
      onPress={() => {
        tap();
        router.push("/rewards");
      }}
      style={({ pressed }) => [s.codes, { transform: [{ scale: pressed ? 0.98 : 1 }] }]}
    >
      <Txt style={{ fontFamily: fonts.bodySemi, fontSize: 19, letterSpacing: -0.3 }}>Codes and prizes</Txt>
      <Txt style={{ flex: 1, textAlign: "right", color: colors.sand }} numberOfLines={1}>
        {line}
      </Txt>
    </Pressable>
  );
}

function Front({ shelf, uid, bottom, reload, won }: { shelf: Shelf; uid: string | null; bottom: number; reload: () => void; /** Null when signed out. */ won: string | null }) {
  const { shop, w, coins } = shelf;
  const { width } = useWindowDimensions();
  const [filter, setFilter] = useState<Filter>("all");
  const [open, setOpen] = useState(false);
  const locked = !shop.can_shop;
  const slots = [...new Set(shop.items.map((i) => i.slot))];
  const list = shop.items.filter((i) =>
    filter === "all" ? true : filter === "saved" ? w.wishlist.has(i.id) : filter === "limited" ? i.limited : i.slot === filter,
  );
  const names: Record<string, string> = { all: "On the shelves", saved: "Saved", limited: "Limited", ...SLOT_LABEL };

  if (!shop.enabled || !shop.items.length) {
    return (
      <View>
        <View style={s.shut}>
          <Txt v="title">{shop.enabled ? "The shelves are empty" : "The Shop is shut for now"}</Txt>
          <Txt style={{ color: colors.sand }}>{noWidow("New kit is on its way.")}</Txt>
        </View>
        {won != null ? <Codes line={won} /> : null}
      </View>
    );
  }

  return (
    <ScrollView contentContainerStyle={{ paddingTop: 8, paddingBottom: bottom + 32 }}>
      <Windows shelf={shelf} />

      {locked ? (
        <Animated.View entering={rise(80)} style={s.pro}>
          <LockIcon size={22} color={colors.sand} />
          <Txt style={{ flex: 1, fontSize: 15, lineHeight: 20, color: colors.sand }}>
            {noWidow(uid && coins ? `Your ${coins.toLocaleString("en-GB")} Coins are safe. Go Pro to spend them.` : "Earn Coins as you play. Go Pro to spend them.")}
          </Txt>
          <Chip label="Go Pro" active onPress={() => router.push("/pro")} />
        </Animated.View>
      ) : null}
      {won != null ? <Codes line={won} /> : null}

      <View style={{ paddingHorizontal: 16 }}>
        <View style={s.head}>
          <Txt v="title" style={{ flex: 1 }} accessibilityRole="header">
            {names[filter]}
          </Txt>
          <Pressable
            onPress={() => {
              tap();
              setOpen(true);
            }}
            accessibilityRole="button"
            accessibilityLabel="Choose what to see"
            style={({ pressed }) => ({ opacity: pressed ? 0.7 : 1 })}
          >
            <Glass radius={24} style={{ width: 48, height: 48 }}>
              <View style={{ flex: 1, alignItems: "center", justifyContent: "center" }}>
                <FilterIcon color={colors.white} />
              </View>
            </Glass>
          </Pressable>
        </View>
        {list.length ? (
          <Shelves items={list} shelf={shelf} width={width - 32} />
        ) : (
          <Txt style={{ color: colors.sand }}>{noWidow(filter === "saved" ? "Tap the heart on anything you like and it waits for you here." : "Nothing here yet. New kit lands every week.")}</Txt>
        )}
        {locked ? null : <CoinPacks products={shop.products.filter((p) => p.kind === "pack")} per100={shop.pence_per_100} uid={uid} coins={coins} onBought={reload} />}
      </View>

      <Lift open={open} onClose={() => setOpen(false)} title="Show me" done="Done">
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: 18 }}>
          {(["all", ...(locked ? [] : ["saved" as const]), ...(shop.items.some((i) => i.limited) ? ["limited" as const] : []), ...slots] as Filter[]).map((f) => (
            <Chip key={f} label={f === "all" ? "Everything" : names[f]!} active={f === filter} onPress={() => setFilter(f)} />
          ))}
        </View>
      </Lift>
    </ScrollView>
  );
}

/* ---------- the windows ---------- */

type Pane =
  | { key: string; kind: "brand"; brand: ShopBrand; pieces: ShopItem[] }
  | { key: string; kind: "item"; item: ShopItem; headline: string; ends: string | null };

function Windows({ shelf }: { shelf: Shelf }) {
  const { shop } = shelf;
  const { width, height } = useWindowDimensions();
  const W = Math.min(width - 52, 380);
  const H = Math.min(440, Math.max(340, height * 0.5));
  const x = useSharedValue(0);
  const onScroll = useAnimatedScrollHandler((e) => {
    x.set(e.contentOffset.x);
  });
  const panes = useMemo<Pane[]>(() => {
    const brands: Pane[] = shop.brands.map((b) => ({ key: b.slug, kind: "brand", brand: b, pieces: outfit(itemsOf(shop.items, b.name)) }));
    const picks = shop.featured.flatMap((f): Pane[] => {
      const item = shop.items.find((i) => i.id === f.item_id);
      return item ? [{ key: `i${item.id}`, kind: "item", item, headline: f.headline ?? "In the window", ends: f.ends_at }] : [];
    });
    // Nothing chosen in Admin: the priciest thing on the shelves takes the window, so the Shop never opens bare.
    const best = [...shop.items].sort((a, b) => b.price - a.price)[0];
    return brands.length + picks.length || !best ? [...brands, ...picks] : [{ key: "best", kind: "item", item: best, headline: "In the window", ends: null }];
  }, [shop]);

  return (
    <Animated.ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      snapToInterval={W + GAP}
      decelerationRate="fast"
      onScroll={onScroll}
      scrollEventThrottle={16}
      contentContainerStyle={{ paddingHorizontal: 16, gap: GAP }}
    >
      {panes.map((p, i) => (
        <Window key={p.key} p={p} i={i} x={x} W={panes.length > 1 ? W : width - 32} H={H} step={W + GAP} shelf={shelf} />
      ))}
    </Animated.ScrollView>
  );
}

function Window({ p, i, x, W, H, step, shelf }: { p: Pane; i: number; x: SharedValue<number>; W: number; H: number; step: number; shelf: Shelf }) {
  const { shop, w } = shelf;
  // What's in the window drifts a little behind the glass as you swipe.
  const drift = useAnimatedStyle(() => ({ transform: [{ translateX: (i - x.value / step) * 60 }] }));
  const look = defaultLook(w);
  if (!look) return null;
  // A brand's store is open to everyone to look round; the lock is on each piece inside.
  const locked = p.kind === "item" && !shop.can_shop && !w.owned.has(p.item.id);
  const tint: Tint = p.kind === "brand" ? tintFrom(p.brand.colour) : itemTint(shelf, p.item);
  const floor = floorOf(tint);
  const small = p.kind === "brand" ? (p.brand.headline ? `${p.brand.name} for PadelHunt` : "New in the Shop") : p.headline;
  const big = p.kind === "brand" ? (p.brand.headline ?? p.brand.name) : p.item.name;
  const more = p.kind === "brand" ? `${p.pieces.length} ${p.pieces.length === 1 ? "piece" : "pieces"} for your Hunter` : p.ends ? `${timeLeft(p.ends)} left` : null;
  const wide = (H * 1.1) / CHAR_RATIO;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={[small, big, more, p.kind === "item" ? `${p.item.price} Coins` : null, locked ? "Locked, opens Hunter Pro" : null].filter(Boolean).join(", ")}
      onPress={() => {
        tap();
        if (p.kind === "item") openItem({ item: p.item, ...shelf, from: null });
        else router.push({ pathname: "/brand/[slug]", params: { slug: p.brand.slug } });
      }}
      style={({ pressed }) => [s.window, { width: W, height: H, transform: [{ scale: pressed ? 0.985 : 1 }] }]}
    >
      <Backdrop tint={tint} y={0.36} />
      <Animated.View style={[{ position: "absolute", left: 0, right: 0, top: p.kind === "brand" ? 22 : H * 0.07, alignItems: "center" }, drift]}>
        {p.kind === "brand" ? (
          <Character wardrobe={w} look={dressedIn(w, look, p.pieces.map((it) => it.id))} width={wide} />
        ) : (
          <ItemArt wardrobe={w} look={look} item={p.item} size={Math.min(W * 0.74, H * 0.58)} />
        )}
      </Animated.View>
      <Fade colour={floor} style={{ top: "44%" }} />
      {locked ? <LockBadge size={42} style={{ top: 16, right: 16 }} /> : null}
      <View style={s.words}>
        <Txt style={{ fontFamily: fonts.bodySemi }}>{small}</Txt>
        <Txt v="display" style={{ fontSize: 38, letterSpacing: -1.5 }} numberOfLines={2} adjustsFontSizeToFit>
          {noWidow(big)}
        </Txt>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 14, marginTop: 4 }}>
          {p.kind === "item" ? <Price coins={p.item.price} /> : null}
          {more ? <Txt>{more}</Txt> : null}
        </View>
      </View>
    </Pressable>
  );
}

const itemTint = (shelf: Shelf, item: ShopItem) => {
  const b = shelf.shop.brands.find((x) => itemsOf([item], x.name).length);
  return b ? tintFrom(b.colour) : EMBER_TINT;
};

/* ---------- coins for money ---------- */

function CoinPacks({ products, per100, uid, coins, onBought }: { products: CoinProduct[]; per100: number; uid: string | null; coins: number; onBought: () => void }) {
  const [store, setStore] = useState<Map<string, { priceString: string }>>(new Map());
  const [busy, setBusy] = useState<string | null>(null);
  useEffect(() => {
    if (!uid || !purchasesReady()) return;
    getCoinProducts(uid, products.map((p) => p.product_id))
      .then((m) => setStore(m))
      .catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [uid, products.map((p) => p.product_id).join()]);
  if (!products.length) return null;

  async function buy(p: CoinProduct) {
    if (!uid) return router.push("/sign-in");
    const product = (await getCoinProducts(uid, [p.product_id]).catch(() => new Map())).get(p.product_id);
    if (!product) {
      Alert.alert("Coming soon", "Coin packs open when PadelHunt is in the App Store and Google Play.");
      return;
    }
    setBusy(p.product_id);
    try {
      const r = await buyCoins(uid, product);
      if (r === "bought") {
        await waitForCoins(uid, coins + p.coins);
        tap("success");
        onBought();
      }
    } catch (e) {
      Alert.alert("Coins", e instanceof Error ? e.message : "Something went wrong.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <View style={{ gap: 10, marginTop: 38 }}>
      <Txt v="title" style={{ marginBottom: 4 }} accessibilityRole="header">
        Top up your Coins
      </Txt>
      {products.map((p) => {
        const price = store.get(p.product_id)?.priceString ?? pounds(packPence(p.coins, per100, p.discount_pct));
        const saves = p.discount_pct && packPence(p.coins, per100, p.discount_pct) < coinsToPence(p.coins, per100);
        return (
          <Pressable
            key={p.product_id}
            accessibilityRole="button"
            accessibilityLabel={`${p.coins.toLocaleString("en-GB")} Coins for ${price}${saves ? `, save ${p.discount_pct}%` : ""}`}
            onPress={() => buy(p)}
            disabled={busy != null}
            style={({ pressed }) => [s.pack, { transform: [{ scale: pressed ? 0.98 : 1 }], opacity: busy && busy !== p.product_id ? 0.5 : 1 }]}
          >
            <MetalCoin size={46} tier="gold" />
            <View style={{ flex: 1 }}>
              <Txt v="h2">{p.coins.toLocaleString("en-GB")}</Txt>
              {p.label || saves ? <Txt v="small">{[p.label, saves ? `${p.label ? "save" : "Save"} ${p.discount_pct}%` : null].filter(Boolean).join(", ")}</Txt> : null}
            </View>
            <View style={s.money}>
              <Txt style={{ fontFamily: fonts.bodySemi, color: colors.black }}>{busy === p.product_id ? "…" : price}</Txt>
            </View>
          </Pressable>
        );
      })}
      <Txt v="small" style={{ marginTop: 4 }}>
        {noWidow("Coins are only for kit in the Shop. They can’t be swapped back for money.")}
      </Txt>
    </View>
  );
}

const s = StyleSheet.create({
  top: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 16, paddingBottom: 8 },
  codes: { height: 68, borderRadius: 26, marginHorizontal: 16, marginTop: 12, paddingHorizontal: 20, flexDirection: "row", alignItems: "center", gap: 14, backgroundColor: colors.card },
  shut: { margin: 16, padding: 24, gap: 8, borderRadius: radius.xl, backgroundColor: colors.card },
  window: { borderRadius: radius.xl, overflow: "hidden" },
  words: { position: "absolute", left: 22, right: 22, bottom: 20, gap: 4 },
  pro: { flexDirection: "row", alignItems: "center", gap: 14, marginHorizontal: 16, marginTop: 14, paddingLeft: 20, paddingRight: 14, paddingVertical: 14, borderRadius: 26, backgroundColor: colors.card },
  head: { flexDirection: "row", alignItems: "center", gap: 12, marginTop: 28, marginBottom: 16 },
  pack: { flexDirection: "row", alignItems: "center", gap: 14, padding: 14, paddingLeft: 16, borderRadius: 26, backgroundColor: colors.card },
  money: { minWidth: 78, height: 44, paddingHorizontal: 16, borderRadius: 22, alignItems: "center", justifyContent: "center", backgroundColor: colors.white },
});
