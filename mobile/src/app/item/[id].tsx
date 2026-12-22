import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Alert, Pressable, ScrollView, StyleSheet, View } from "react-native";
import Animated from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAuth } from "@/lib/auth";
import {
  RARITY_COLOUR,
  buyItem,
  coinsToPence,
  pounds,
  defaultLook,
  getCoins,
  getPrizeSources,
  getShop,
  fits,
  getWardrobe,
  lookFor,
  saveLook,
  setWish,
  waitForCoins,
  wearing,
} from "@/lib/character";
import { useLoad } from "@/lib/data";
import { buyCoins, getCoinProducts } from "@/lib/purchases";
import { Balance, Character, ItemArt } from "@/ui/Character";
import { Glow } from "@/ui/fx";
import { BackHeader } from "@/ui/Header";
import { HeartIcon, LockIcon } from "@/ui/icons";
import { Button, Chip, ErrorNote, Kicker, Loading, Panel, Txt, tap } from "@/ui/kit";
import { rise } from "@/ui/motion";
import { colors, fonts } from "@/theme";

export default function ItemScreen() {
  const insets = useSafeAreaInsets();
  const { id } = useLocalSearchParams<{ id: string }>();
  const itemId = Number(id);
  const { session } = useAuth();
  const uid = session?.user.id ?? null;
  const data = useLoad(async () => {
    const [w, shop, coins, sources] = await Promise.all([getWardrobe(uid), getShop(), uid ? getCoins(uid) : Promise.resolve(0), getPrizeSources(itemId)]);
    return { w, shop, coins, sources };
  }, [uid, itemId]);
  const [tryOn, setTryOn] = useState(true);
  const [busy, setBusy] = useState(false);
  const [wish, setWishState] = useState<boolean | null>(null);
  const [justBought, setJustBought] = useState(false);

  const d = data.data;
  const item = d?.w.byId.get(itemId);
  const look = d ? defaultLook(d.w) : null;

  if (!d || !item || !look) {
    return (
      <View style={s.fill}>
        <BackHeader />
        {data.error ? <ErrorNote message={data.error} onRetry={data.reload} /> : d ? <ErrorNote message="This item isn't available." /> : <Loading />}
      </View>
    );
  }

  const owned = d.w.owned.has(item.id) || justBought;
  const onSale = d.shop.items.find((i) => i.id === item.id);
  const isPrize = item.source === "prize";
  const canShop = d.shop.can_shop;
  const wished = wish ?? d.w.wishlist.has(item.id);
  const short = onSale ? Math.max(0, onSale.price - d.coins) : 0;
  const soldOut = onSale?.stock_left != null && onSale.stock_left <= 0;
  const moneyProduct = onSale ? d.shop.products.find((p) => p.kind === "item" && p.coins === onSale.price) : undefined;

  async function toggleWish() {
    if (!uid) return router.push("/sign-in");
    tap();
    const next = !wished;
    setWishState(next);
    try {
      await setWish(item!.id, next, uid);
    } catch {
      setWishState(!next);
    }
  }

  async function spend() {
    setBusy(true);
    try {
      const r = await buyItem(item!.id);
      if (r === "bought" || r === "already_owned") {
        tap("success");
        setJustBought(true);
      } else {
        const msg: Record<string, string> = {
          not_pro: "The Shop is for Hunter Pro members.",
          not_enough_coins: "You need a few more coins for this one.",
          sold_out: "That one's sold out.",
          unavailable: "This item isn't on sale right now.",
        };
        Alert.alert(item!.name, msg[r] ?? "Couldn't buy it.");
      }
    } catch (e) {
      Alert.alert(item!.name, e instanceof Error ? e.message : "Couldn't buy it.");
    } finally {
      setBusy(false);
    }
  }

  function confirmCoins() {
    Alert.alert(item!.name, `Buy for ${onSale!.price} coins?`, [
      { text: "Not now", style: "cancel" },
      { text: "Buy", onPress: spend },
    ]);
  }

  /** Buying one item for money: a top-up of exactly its price, then the coin buy. */
  async function buyWithMoney() {
    if (!uid || !moneyProduct || !onSale) return;
    const product = (await getCoinProducts(uid, [moneyProduct.product_id]).catch(() => new Map())).get(moneyProduct.product_id);
    if (!product) {
      Alert.alert("Coming soon", "Buying with money opens when PadelHunt is in the App Store and Google Play.");
      return;
    }
    setBusy(true);
    try {
      if ((await buyCoins(uid, product)) === "bought") {
        await waitForCoins(uid, d!.coins + moneyProduct.coins);
        await spend();
      }
    } catch (e) {
      Alert.alert(item!.name, e instanceof Error ? e.message : "Something went wrong.");
    } finally {
      setBusy(false);
    }
  }

  async function wearNow() {
    // An item made for the other gender can't go on this body; the studio lets them switch.
    if (item!.slot !== "body" && !fits(d!.w, item!, look!.body)) return router.push("/character");
    setBusy(true);
    try {
      await saveLook(wearing(look!, item!, d!.w));
      router.replace("/character");
    } catch {
      router.push("/character");
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={s.fill}>
      <BackHeader right={uid && canShop ? <Balance coins={d.coins} /> : null} />
      <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + 32, paddingHorizontal: 16, gap: 14 }}>
        <View style={s.stage}>
          <Glow size={320} opacity={0.3} style={{ top: 0 }} />
          {isPrize ? (
            <ItemArt wardrobe={d.w} look={look} item={item} size={240} style={{ opacity: owned ? 1 : 0.5 }} />
          ) : (
            <Character wardrobe={d.w} look={tryOn ? wearing(lookFor(d.w, look, item), item, d.w) : look} width={170} />
          )}
          {!isPrize ? (
            <Pressable accessibilityRole="button" accessibilityLabel={wished ? "Remove from wishlist" : "Add to wishlist"} onPress={toggleWish} style={s.heart} hitSlop={10}>
              <HeartIcon size={24} color={wished ? colors.orange : colors.white} filled={wished} />
            </Pressable>
          ) : null}
        </View>

        {!isPrize ? (
          <View style={{ flexDirection: "row", gap: 8, alignSelf: "center" }}>
            <Chip label="Try On" active={tryOn} onPress={() => setTryOn(true)} />
            <Chip label="As Now" active={!tryOn} onPress={() => setTryOn(false)} />
          </View>
        ) : null}

        <Animated.View entering={rise(40)} style={{ gap: 6 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <View style={[s.rarity, { backgroundColor: RARITY_COLOUR[item.rarity] }]} />
            <Kicker style={{ color: RARITY_COLOUR[item.rarity] }}>{item.rarity}</Kicker>
            {item.brand ? <Kicker>{item.brand}</Kicker> : null}
            {item.limited ? <Kicker style={{ color: colors.white }}>Limited</Kicker> : null}
          </View>
          <Txt v="title">{item.name}</Txt>
          {item.description ? <Txt style={{ color: colors.grey }}>{item.description}</Txt> : null}
          {item.gender && item.slot !== "body" ? <Txt v="small">Made for {item.gender} bodies.</Txt> : null}
          {onSale?.limited && onSale.stock_left != null && !soldOut ? <Txt v="small">{onSale.stock_left} left</Txt> : null}
        </Animated.View>

        {isPrize ? (
          <Panel style={{ gap: 6 }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
              {!owned ? <LockIcon size={16} color={colors.orange} /> : null}
              <Kicker>{owned ? "Yours" : "Hunter Pro prize"}</Kicker>
            </View>
            <Txt>{d.sources.length ? d.sources.join(" or ") : "Comes from a quest or level."}</Txt>
            {owned ? (
              <Button label="Wear It Now" busy={busy} onPress={wearNow} />
            ) : !canShop ? (
              <Button kind="secondary" label="See Hunter Pro" onPress={() => router.push("/pro")} />
            ) : null}
          </Panel>
        ) : owned ? (
          <Panel glow={justBought} style={{ gap: 8 }}>
            <Txt v="h2">{justBought ? "It's yours" : "You own this"}</Txt>
            <Button label="Wear It Now" busy={busy} onPress={wearNow} />
          </Panel>
        ) : !onSale ? (
          <Txt v="small">This item isn&apos;t on sale right now.</Txt>
        ) : !uid ? (
          <Button label="Sign in to shop" onPress={() => router.push("/sign-in")} />
        ) : !canShop ? (
          <Panel style={{ gap: 8 }}>
            <Txt v="h2">Upgrade to Hunter Pro to unlock the Shop</Txt>
            <Txt v="small">Your {d.coins.toLocaleString("en-GB")} coins are saved for when you go Pro.</Txt>
            <Button label="See Hunter Pro" onPress={() => router.push("/pro")} />
          </Panel>
        ) : soldOut ? (
          <Txt v="h2">Sold out</Txt>
        ) : (
          <View style={{ gap: 8 }}>
            <Button label={`Buy For ${onSale.price} Coins`} busy={busy} disabled={short > 0} onPress={confirmCoins} />
            {short > 0 ? (
              <Txt v="small" style={{ textAlign: "center" }}>
                {short} coins short. Top up in the Shop or keep hunting.
              </Txt>
            ) : null}
            {moneyProduct ? <Button kind="secondary" label={`Buy For ${pounds(coinsToPence(onSale.price, d.shop.pence_per_100))}`} disabled={busy} onPress={buyWithMoney} /> : null}
          </View>
        )}
        {!owned && onSale && canShop ? (
          <Txt style={{ fontFamily: fonts.bodyMedium, fontSize: 11, color: colors.greyDim, textAlign: "center" }}>
            Coins can&apos;t be refunded once spent.
          </Txt>
        ) : null}
      </ScrollView>
    </View>
  );
}

const s = StyleSheet.create({
  fill: { flex: 1, backgroundColor: colors.black },
  stage: { alignItems: "center", justifyContent: "center", minHeight: 310, overflow: "hidden", borderRadius: 20, backgroundColor: colors.panel },
  heart: { position: "absolute", top: 14, right: 14, width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  rarity: { width: 8, height: 8, borderRadius: 4 },
});
