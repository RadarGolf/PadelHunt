import { router } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import { Alert, Dimensions, Pressable, ScrollView, StyleSheet, View } from "react-native";
import Animated from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAuth } from "@/lib/auth";
import {
  RARITY_COLOUR,
  SLOT_LABEL,
  coinsToPence,
  defaultLook,
  getCoins,
  getShop,
  getWardrobe,
  packPence,
  pounds,
  waitForCoins,
  type CoinProduct,
  type ShopItem,
  type ShopState,
  type Slot,
  type Wardrobe,
} from "@/lib/character";
import { timeLeft, useLoad } from "@/lib/data";
import { buyCoins, getCoinProducts, purchasesReady } from "@/lib/purchases";
import { Balance, ItemArt } from "@/ui/Character";
import { MetalCoin } from "@/ui/coin";
import { BackHeader } from "@/ui/Header";
import { HeartIcon, LockIcon } from "@/ui/icons";
import { Button, Chip, ErrorNote, Kicker, Loading, Panel, Txt, tap } from "@/ui/kit";
import { cascade, rise } from "@/ui/motion";
import { colors, fonts } from "@/theme";

type Filter = "all" | "wishlist" | "limited" | Slot;

export default function ShopScreen() {
  const insets = useSafeAreaInsets();
  const { session } = useAuth();
  const uid = session?.user.id ?? null;
  const data = useLoad(async () => {
    const [shop, w, coins] = await Promise.all([getShop(), getWardrobe(uid), uid ? getCoins(uid) : Promise.resolve(0)]);
    return { shop, w, coins };
  }, [uid]);
  const d = data.data;

  return (
    <View style={s.fill}>
      <BackHeader title="Shop" right={d && uid ? <Balance coins={d.coins} /> : null} />
      {data.error ? <ErrorNote message={data.error} onRetry={data.reload} /> : null}
      {!d ? <Loading /> : <Shop shop={d.shop} w={d.w} coins={d.coins} uid={uid} bottom={insets.bottom} reload={data.reload} />}
    </View>
  );
}

function Shop({ shop, w, coins, uid, bottom, reload }: { shop: ShopState; w: Wardrobe; coins: number; uid: string | null; bottom: number; reload: () => void }) {
  const [filter, setFilter] = useState<Filter>("all");
  const look = useMemo(() => defaultLook(w), [w]);
  const locked = !shop.can_shop;
  const slots = [...new Set(shop.items.map((i) => i.slot))];
  const byId = new Map(shop.items.map((i) => [i.id, i]));
  const featured = shop.featured.map((f) => ({ ...f, item: byId.get(f.item_id) })).filter((f) => f.item);
  const list = shop.items.filter((i) =>
    filter === "all" ? true : filter === "wishlist" ? w.wishlist.has(i.id) : filter === "limited" ? i.limited || !!i.brand : i.slot === filter,
  );

  if (!shop.enabled) {
    return (
      <Panel style={{ margin: 16, gap: 6 }}>
        <Txt v="h2">The Shop is closed for now</Txt>
        <Txt v="small">Keep earning coins. They&apos;ll be here when it opens.</Txt>
      </Panel>
    );
  }

  return (
    <ScrollView contentContainerStyle={{ paddingBottom: bottom + 32, gap: 16 }}>
      {locked ? (
        <Animated.View entering={rise(20)} style={{ paddingHorizontal: 16 }}>
          <Panel glow style={{ gap: 8 }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
              <LockIcon size={18} color={colors.orange} />
              <Kicker>Hunter Pro</Kicker>
            </View>
            <Txt v="h2">Upgrade to Hunter Pro to unlock the Shop</Txt>
            <Txt v="small">
              {uid
                ? `Your ${coins.toLocaleString("en-GB")} coins are saved. Keep earning, and spend them on gear once you're Pro.`
                : "Sign in to earn coins as you play. Spend them on gear with Hunter Pro."}
            </Txt>
            <Button label={uid ? "See Hunter Pro" : "Sign in or join"} onPress={() => router.push(uid ? "/pro" : "/sign-in")} />
          </Panel>
        </Animated.View>
      ) : null}

      <View style={locked ? s.greyed : null} pointerEvents={locked ? "none" : "auto"}>
        {featured.length && look ? <Carousel items={featured as { item: ShopItem; headline: string | null; ends_at: string | null }[]} w={w} /> : null}

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 16, gap: 8, paddingVertical: 14 }}>
          <Chip label="All" active={filter === "all"} onPress={() => setFilter("all")} />
          <Chip label="Wishlist" active={filter === "wishlist"} onPress={() => setFilter("wishlist")} />
          <Chip label="Limited" active={filter === "limited"} onPress={() => setFilter("limited")} />
          {slots.map((sl) => (
            <Chip key={sl} label={SLOT_LABEL[sl]} active={filter === sl} onPress={() => setFilter(sl)} />
          ))}
        </ScrollView>

        <View style={s.grid}>
          {list.map((item, i) => (
            <Animated.View key={item.id} entering={rise(cascade(i, 60))} style={s.cell}>
              <ItemCard item={item} w={w} owned={w.owned.has(item.id)} wished={w.wishlist.has(item.id)} />
            </Animated.View>
          ))}
          {!list.length ? (
            <Txt v="small" style={{ paddingHorizontal: 16 }}>
              {filter === "wishlist" ? "Tap the heart on any item to keep it here." : "Nothing here yet. New drops land every week."}
            </Txt>
          ) : null}
        </View>

        <CoinPacks products={shop.products.filter((p) => p.kind === "pack")} per100={shop.pence_per_100} uid={uid} coins={coins} onBought={reload} />
      </View>
    </ScrollView>
  );
}

function Carousel({ items, w }: { items: { item: ShopItem; headline: string | null; ends_at: string | null }[]; w: Wardrobe }) {
  const width = Dimensions.get("window").width - 32;
  const look = defaultLook(w)!;
  const [page, setPage] = useState(0);
  return (
    <View style={{ gap: 8 }}>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        snapToInterval={width + 12}
        decelerationRate="fast"
        contentContainerStyle={{ paddingHorizontal: 16, gap: 12 }}
        onMomentumScrollEnd={(e) => setPage(Math.round(e.nativeEvent.contentOffset.x / (width + 12)))}
      >
        {items.map(({ item, headline, ends_at }) => (
          <Pressable
            key={item.id}
            accessibilityRole="button"
            accessibilityLabel={`${headline ?? "Featured"}: ${item.name}, ${item.price} coins`}
            onPress={() => router.push({ pathname: "/item/[id]", params: { id: String(item.id) } })}
            style={[s.hero, { width }]}
          >
            <View style={s.heroArt}>
              <ItemArt wardrobe={w} look={look} item={item} size={170} />
            </View>
            <View style={{ flex: 1, gap: 4, justifyContent: "center" }}>
              <Kicker>{headline ?? "Featured"}</Kicker>
              <Txt v="title" style={{ fontSize: 22 }}>
                {item.name}
              </Txt>
              {item.brand ? <Txt style={{ color: colors.orange, fontFamily: fonts.bodyBold, fontSize: 13 }}>{item.brand}</Txt> : null}
              <Txt style={{ fontFamily: fonts.monoMedium, fontSize: 14 }}>{item.price} coins</Txt>
              {ends_at ? <Txt v="small">{timeLeft(ends_at)} left</Txt> : null}
            </View>
          </Pressable>
        ))}
      </ScrollView>
      {items.length > 1 ? (
        <View style={{ flexDirection: "row", gap: 6, alignSelf: "center" }}>
          {items.map((it, i) => (
            <View key={it.item.id} style={[s.dot, i === page && s.dotOn]} />
          ))}
        </View>
      ) : null}
    </View>
  );
}

function ItemCard({ item, w, owned, wished }: { item: ShopItem; w: Wardrobe; owned: boolean; wished: boolean }) {
  const look = defaultLook(w)!;
  const soldOut = item.stock_left != null && item.stock_left <= 0;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${item.name}, ${owned ? "owned" : soldOut ? "sold out" : `${item.price} coins`}`}
      onPress={() => router.push({ pathname: "/item/[id]", params: { id: String(item.id) } })}
      style={s.card}
    >
      <View style={[s.rarity, { backgroundColor: RARITY_COLOUR[item.rarity] }]} />
      <ItemArt wardrobe={w} look={look} item={item} size={110} style={{ alignSelf: "center" }} />
      {wished ? (
        <View style={s.heart}>
          <HeartIcon size={16} color={colors.orange} filled />
        </View>
      ) : null}
      {item.brand || item.limited ? (
        <Txt style={s.tag} numberOfLines={1}>
          {item.brand ?? "LIMITED"}
          {item.limited && item.stock_left != null && !soldOut ? ` · ${item.stock_left} LEFT` : ""}
        </Txt>
      ) : null}
      <Txt numberOfLines={1} style={{ fontFamily: fonts.bodyBold, fontSize: 14 }}>
        {item.name}
      </Txt>
      <Txt style={{ fontFamily: fonts.monoMedium, fontSize: 12, color: owned ? colors.success : colors.grey }}>
        {owned ? "OWNED" : soldOut ? "SOLD OUT" : `${item.price} COINS`}
      </Txt>
    </Pressable>
  );
}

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
    <View style={{ gap: 10, paddingHorizontal: 16, marginTop: 20 }}>
      <Kicker>Coin packs</Kicker>
      {products.map((p) => {
        const list = coinsToPence(p.coins, per100);
        const price = packPence(p.coins, per100, p.discount_pct);
        const live = store.get(p.product_id)?.priceString;
        return (
          <Pressable key={p.product_id} accessibilityRole="button" onPress={() => buy(p)} disabled={busy != null} style={s.pack}>
            <MetalCoin size={40} tier="gold" />
            <View style={{ flex: 1 }}>
              <Txt style={{ fontFamily: fonts.bodyBold, fontSize: 16 }}>{p.coins.toLocaleString("en-GB")} coins</Txt>
              {p.discount_pct ? <Txt v="small">Save {p.discount_pct}% on buying single items</Txt> : null}
            </View>
            {p.label ? <Txt style={s.packLabel}>{p.label.toUpperCase()}</Txt> : null}
            <View style={{ alignItems: "flex-end" }}>
              <Txt style={{ fontFamily: fonts.monoMedium, fontSize: 15 }}>{busy === p.product_id ? "…" : (live ?? pounds(price))}</Txt>
              {p.discount_pct && price < list ? <Txt style={s.strike}>{pounds(list)}</Txt> : null}
            </View>
          </Pressable>
        );
      })}
      <Txt v="small">Coins are only for gear in the Shop. They can&apos;t be swapped back for money.</Txt>
    </View>
  );
}

const s = StyleSheet.create({
  fill: { flex: 1, backgroundColor: colors.black },
  greyed: { opacity: 0.38 },
  hero: { height: 200, borderRadius: 20, backgroundColor: colors.panel, borderWidth: 1, borderColor: colors.orange, flexDirection: "row", alignItems: "center", gap: 12, padding: 14, overflow: "hidden" },
  heroArt: { width: 170, height: 170, borderRadius: 16, backgroundColor: colors.panel2, alignItems: "center", justifyContent: "center" },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.greyDark },
  dotOn: { backgroundColor: colors.orange, width: 18 },
  grid: { flexDirection: "row", flexWrap: "wrap", paddingHorizontal: 12 },
  cell: { width: "50%", padding: 4 },
  card: { borderRadius: 16, backgroundColor: colors.panel, borderWidth: 1, borderColor: colors.line, padding: 10, gap: 3, overflow: "hidden" },
  rarity: { position: "absolute", left: 0, right: 0, top: 0, height: 3 },
  heart: { position: "absolute", top: 10, right: 10 },
  tag: { fontFamily: fonts.monoMedium, fontSize: 10, color: colors.orange, letterSpacing: 1 },
  pack: { flexDirection: "row", alignItems: "center", gap: 12, padding: 14, borderRadius: 16, backgroundColor: colors.panel, borderWidth: 1, borderColor: colors.line },
  packLabel: { fontFamily: fonts.monoMedium, fontSize: 10, color: colors.black, backgroundColor: colors.orange, paddingHorizontal: 6, paddingVertical: 2, borderRadius: 6, overflow: "hidden" },
  strike: { fontFamily: fonts.mono, fontSize: 12, color: colors.grey, textDecorationLine: "line-through" },
});
