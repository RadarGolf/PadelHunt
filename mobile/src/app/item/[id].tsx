import { Redirect, router, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { Alert, BackHandler, StyleSheet, useWindowDimensions, View } from "react-native";
import Animated, { Extrapolation, interpolate, runOnJS, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withTiming } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAuth } from "@/lib/auth";
import {
  buyItem,
  coinsToPence,
  defaultLook,
  fits,
  getCoins,
  getPrizeSources,
  getShop,
  getWardrobe,
  lookFor,
  pounds,
  saveLook,
  boxOf,
  setWish,
  waitForCoins,
  wearing,
  type Item,
  type Look,
  type ShopState,
  type Wardrobe,
} from "@/lib/character";
import { getPro, useLoad } from "@/lib/data";
import { buyCoins, getCoinProducts } from "@/lib/purchases";
import { EMBER_TINT, floorOf } from "@/lib/tint";
import { Character, CHAR_RATIO, ItemArt } from "@/ui/Character";
import { Fade } from "@/ui/fx";
import { ChevronLeft, HeartIcon } from "@/ui/icons";
import { heldItem, setItemOut, type ItemFrom } from "@/ui/item-store";
import { Button, Empty, ErrorNote, Loading, Txt, tap } from "@/ui/kit";
import { Lift } from "@/ui/Lift";
import { EASE } from "@/ui/motion";
import { noWidow } from "@/ui/quest";
import { Backdrop, Price, Purse, Round, soldOut, tintOf } from "@/ui/shop";
import { colors, fonts } from "@/theme";

const leave = () => (router.canGoBack() ? router.back() : router.dismissTo("/shop"));

/** One item. It grows out of its tile, then your hunter puts it on. */
export default function ItemScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const itemId = Number(id);
  const { session } = useAuth();
  const uid = session?.user.id ?? null;
  const [held] = useState(() => heldItem(itemId));
  const data = useLoad(async () => {
    const [w, shop, coins] = await Promise.all([getWardrobe(uid), getShop(), uid ? getCoins(uid) : Promise.resolve(0)]);
    return { w, shop, coins };
  }, [uid, itemId]);
  const d = data.data ?? held;
  const item = d?.w.byId.get(itemId);
  const look = d ? defaultLook(d.w) : null;

  if (!d || !item || !look) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.black, justifyContent: "center", padding: 16 }}>
        {data.error ? (
          <ErrorNote message={data.error} onRetry={data.reload} />
        ) : d ? (
          <Empty title="This item isn’t available" body="There’s plenty more on the shelves.">
            <Button label="Back to the Shop" onPress={() => router.dismissTo("/shop")} />
          </Empty>
        ) : (
          <Loading />
        )}
      </View>
    );
  }
  // Only when Admin has made the Shop Pro only: locked items go to Hunter Pro instead of opening (Sam, 22 Dec).
  if (item.source === "shop" && !d.shop.can_shop && !d.w.owned.has(item.id)) return <Redirect href="/pro" />;
  return <Page key={item.id} item={item} look={look} w={d.w} shop={d.shop} coins={d.coins} uid={uid} from={held?.from ?? null} />;
}

function Page({ item, look, w, shop, coins, uid, from }: { item: Item; look: Look; w: Wardrobe; shop: ShopState; coins: number; uid: string | null; from: ItemFrom | null }) {
  const insets = useSafeAreaInsets();
  const { width: W, height: H } = useWindowDimensions();
  const reduce = useReducedMotion();
  const isPrize = item.source === "prize";
  const sources = useLoad(() => (isPrize ? getPrizeSources(item.id) : Promise.resolve([])), [item.id]);
  // Anyone can spend Coins, but prizes are only won with Hunter Pro (Sam, 30 Dec).
  const pro = useLoad(() => (isPrize && uid ? getPro() : Promise.resolve(null)), [isPrize, uid]);
  const needsPro = !uid || pro.data?.pro === false;
  const [bought, setBought] = useState(false);
  const [left, setLeft] = useState<number | null>(null);
  const [wish, setWishState] = useState<boolean | null>(null);
  const [on, setOn] = useState(true);
  const [ask, setAsk] = useState(false);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const closing = useRef(false);

  const owned = bought || w.owned.has(item.id);
  const onSale = shop.items.find((i) => i.id === item.id);
  const gone = onSale ? soldOut(onSale) : false;
  const wished = wish ?? w.wishlist.has(item.id);
  const purse = left ?? coins;
  const short = onSale ? Math.max(0, onSale.price - purse) : 0;
  const money = onSale ? shop.products.find((p) => p.kind === "item" && p.coins === onSale.price) : undefined;
  const tint = item.brand ? tintOf(shop, item) : EMBER_TINT;
  const floor = floorOf(tint);

  /* ---------- movement ---------- */
  const tall = Math.min(H * 0.58, (W - 60) * CHAR_RATIO);
  const top = insets.top + 34;
  // Pieces you wear fly to the exact spot they're worn; prizes are shown large on their own.
  const spot = boxOf(w, look, item);
  const width = tall / CHAR_RATIO;
  const size = isPrize ? Math.min(W * 0.72, H * 0.36) : spot.size * width;
  const at = isPrize ? { x: W / 2, y: insets.top + H * 0.3 } : { x: (W - width) / 2 + spot.cx * width, y: top + spot.cy * width };
  const box = from ?? { x: 0, y: H * 0.08, w: W, h: H };
  const small = from ? Math.min(130, from.w * 0.74) : size * 0.9;
  const v = useSharedValue(0);
  const worn = useSharedValue(0);
  /** The flying picture: there until the hunter has it on, and again on the way back to the shelf. */
  const loose = useSharedValue(1);
  const win = useSharedValue(0);

  useEffect(() => {
    if (from) setItemOut(item.id);
    v.set(reduce ? 1 : withTiming(1, { duration: 560, easing: EASE }));
    return () => setItemOut(null);
  }, [from, item.id, reduce, v]);
  const first = useRef(true);
  useEffect(() => {
    if (isPrize) return;
    const wait = first.current && !reduce ? 520 : 0;
    first.current = false;
    worn.set(withDelay(wait, withTiming(on ? 1 : 0, { duration: reduce ? 0 : 420, easing: EASE })));
    loose.set(withDelay(wait, withTiming(0, { duration: reduce ? 0 : 420, easing: EASE })));
  }, [on, isPrize, loose, reduce, worn]);

  const close = useCallback(() => {
    if (closing.current) return;
    closing.current = true;
    if (reduce) return leave();
    worn.set(withTiming(0, { duration: 160 }));
    loose.set(withTiming(1, { duration: 160 }));
    v.set(
      withTiming(0, { duration: 400, easing: EASE }, (ok) => {
        if (ok) runOnJS(leave)();
      }),
    );
  }, [loose, reduce, v, worn]);
  useEffect(() => {
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      close();
      return true;
    });
    return () => sub.remove();
  }, [close]);

  const scrim = useAnimatedStyle(() => ({ opacity: v.value }));
  const sheet = useAnimatedStyle(() => {
    const g = v.value;
    const mix = (a: number, b: number) => a + (b - a) * g;
    return { left: mix(box.x, 0), top: mix(box.y, 0), width: mix(box.w, W), height: mix(box.h, H), borderRadius: 28 * (1 - g), opacity: from ? 1 : g };
  });
  const picture = useAnimatedStyle(() => {
    const g = v.value;
    const mix = (a: number, b: number) => a + (b - a) * g;
    const s = mix(small / size, 1);
    const x = mix(from ? box.x + box.w / 2 : at.x, at.x) - mix(box.x, 0);
    const y = mix(from ? box.y + box.h / 2 : at.y, at.y) - mix(box.y, 0);
    return { opacity: loose.value, transform: [{ translateX: x - size / 2 }, { translateY: y - size / 2 }, { scale: s }] };
  });
  const late = useAnimatedStyle(() => {
    const o = interpolate(v.value, [0.45, 1], [0, 1], Extrapolation.CLAMP);
    return { opacity: o, transform: [{ translateY: (1 - o) * 20 }] };
  });
  const before = useAnimatedStyle(() => ({ opacity: interpolate(v.value, [0.45, 1], [0, 1], Extrapolation.CLAMP) * interpolate(worn.value, [0.6, 1], [1, 0], Extrapolation.CLAMP) }));
  const after = useAnimatedStyle(() => ({ opacity: worn.value }));
  const swell = useAnimatedStyle(() => ({ transform: [{ scale: 1 + win.value * 0.55 }] }));

  /* ---------- buying ---------- */
  async function toggleWish() {
    if (!uid) return router.push("/sign-in");
    tap();
    const next = !wished;
    setWishState(next);
    try {
      await setWish(item.id, next, uid);
    } catch {
      setWishState(!next);
    }
  }

  async function spend() {
    setBusy(true);
    setNote(null);
    try {
      const r = await buyItem(item.id);
      if (r === "bought" || r === "already_owned") {
        tap("success");
        setBought(true);
        setOn(true);
        if (r === "bought" && onSale) setLeft(Math.max(0, purse - onSale.price));
        win.set(withTiming(1, { duration: reduce ? 0 : 900, easing: EASE }));
      } else {
        const why: Record<string, string> = {
          not_pro: "The Shop is for Hunter Pro members.",
          not_enough_coins: "You need a few more Coins for this one.",
          sold_out: "Someone just got the last one.",
          unavailable: "This isn’t on sale right now.",
        };
        setNote(why[r] ?? "Couldn’t buy it. You haven’t been charged.");
      }
    } catch (e) {
      setNote(e instanceof Error ? e.message : "Couldn’t buy it. You haven’t been charged.");
    } finally {
      setBusy(false);
    }
  }

  /** Buying one item for money: a top-up of exactly its price, then the coin buy. */
  async function buyWithMoney() {
    setAsk(false);
    if (!uid || !money || !onSale) return;
    const product = (await getCoinProducts(uid, [money.product_id]).catch(() => new Map())).get(money.product_id);
    if (!product) {
      Alert.alert("Coming soon", "Buying with money opens when PadelHunt is in the App Store and Google Play.");
      return;
    }
    setBusy(true);
    try {
      if ((await buyCoins(uid, product)) === "bought") {
        setLeft(await waitForCoins(uid, purse + money.coins));
        await spend();
      }
    } catch (e) {
      setNote(e instanceof Error ? e.message : "Something went wrong.");
    } finally {
      setBusy(false);
    }
  }

  async function wearNow() {
    // An item made for the other gender can't go on this body; the studio lets them switch.
    if (item.slot !== "body" && !fits(w, item, look.body)) return router.dismissTo("/character");
    setBusy(true);
    try {
      await saveLook(wearing(look, item, w));
    } catch {
      // the studio opens with the old look, and they can put it on there
    }
    router.dismissTo("/character");
  }

  const tried = isPrize ? look : wearing(lookFor(w, look, item), item, w);
  const facts = [item.brand, item.limited ? (onSale?.stock_left != null && !gone ? `${onSale.stock_left} left` : "Limited") : null, item.gender && item.slot !== "body" ? `for ${item.gender} Hunters` : null].filter(Boolean).join(", ");

  return (
    <View style={{ flex: 1 }} accessibilityViewIsModal>
      <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: colors.black }, scrim]} />
      <Animated.View style={[{ position: "absolute", overflow: "hidden" }, sheet]}>
        <Animated.View style={[{ position: "absolute", left: 0, top: 0, width: W, height: H }, swell]}>
          <Backdrop tint={tint} />
        </Animated.View>

        {isPrize ? null : (
          <View style={{ position: "absolute", left: 0, top, width: W, height: tall }} pointerEvents="none">
            <Animated.View style={[{ position: "absolute", left: (W - width) / 2 }, before]}>
              <Character wardrobe={w} look={look} width={width} />
            </Animated.View>
            <Animated.View style={[{ position: "absolute", left: (W - width) / 2 }, after]}>
              <Character wardrobe={w} look={tried} width={width} />
            </Animated.View>
          </View>
        )}
        <Animated.View pointerEvents="none" style={[{ position: "absolute", left: 0, top: 0, width: size, height: size }, picture]}>
          <ItemArt wardrobe={w} look={look} item={item} size={size} />
        </Animated.View>

        <Animated.View style={[{ position: "absolute", left: 0, top: 0, width: W, height: H }, late]} pointerEvents="box-none">
          <Fade colour={floor} style={{ top: H * 0.48, bottom: 0 }} />
          <View style={[s.bar, { top: insets.top + 8 }]}>
            <Round label="Back" onPress={close}>
              <ChevronLeft color={colors.white} size={26} />
            </Round>
            <View style={{ flexDirection: "row", gap: 8 }}>
              {!isPrize && !owned ? (
                <Round label={wished ? "Take off your saved list" : "Save for later"} onPress={toggleWish}>
                  <HeartIcon size={22} color={colors.white} filled={wished} />
                </Round>
              ) : null}
              {uid && shop.can_shop ? <Purse coins={purse} /> : null}
            </View>
          </View>

          <View style={[s.words, { paddingBottom: insets.bottom + 22 }]}>
            {facts ? <Txt style={{ fontFamily: fonts.bodySemi }}>{facts}</Txt> : null}
            <Txt v="display" style={{ fontSize: 38, letterSpacing: -1.5 }} numberOfLines={2} adjustsFontSizeToFit accessibilityRole="header">
              {noWidow(item.name)}
            </Txt>
            {item.description ? <Txt numberOfLines={3}>{noWidow(item.description)}</Txt> : null}
            {isPrize && !owned ? <Txt style={{ color: colors.sand }}>{sources.data?.length ? `${sources.data.join(" or ")} to win it.` : "You win this from a Quest or a Level."}</Txt> : null}
            {note ? <Txt accessibilityLiveRegion="polite">{note}</Txt> : null}
            <View style={{ marginTop: 14, gap: 4 }}>
              {owned ? (
                <Button label={bought ? "It’s yours. Wear it now" : "Wear it"} busy={busy} onPress={wearNow} />
              ) : isPrize ? (
                needsPro ? <Button label="Unlock with Hunter Pro" onPress={() => router.replace("/pro")} /> : null
              ) : !onSale || gone ? (
                <Button kind="secondary" label={gone ? "Sold out" : "Not on sale right now"} disabled />
              ) : (
                <Button label={`Buy for ${onSale.price.toLocaleString("en-GB")} Coins`} busy={busy} onPress={() => (uid ? setAsk(true) : router.push("/sign-in"))} />
              )}
              {isPrize ? null : <Button kind="ghost" label={on ? "See it off" : "See it on"} onPress={() => setOn(!on)} />}
            </View>
          </View>
        </Animated.View>
      </Animated.View>

      {onSale ? (
        <Lift open={ask} onClose={() => setAsk(false)} title={short ? "Not quite enough Coins" : `Buy the ${item.name}?`} done="Not now" quiet>
          <Sum label="Price" coins={onSale.price} />
          <Sum label={short ? "You’re short by" : "Leaves you with"} coins={short || purse - onSale.price} />
          <View style={{ marginTop: 14, gap: 10 }}>
            {short ? (
              <Button label="Get more Coins" onPress={() => { setAsk(false); router.dismissTo("/shop"); }} />
            ) : (
              <Button label="Buy it" onPress={() => { setAsk(false); spend(); }} />
            )}
            {money ? <Button kind="secondary" label={`Buy For ${pounds(coinsToPence(onSale.price, shop.pence_per_100))}`} onPress={buyWithMoney} /> : null}
          </View>
          <Txt v="small" style={{ textAlign: "center", marginTop: 14 }}>
            Coins can’t be refunded once they’re spent.
          </Txt>
        </Lift>
      ) : null}
    </View>
  );
}

function Sum({ label, coins }: { label: string; coins: number }) {
  return (
    <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", minHeight: 34 }}>
      <Txt style={{ color: colors.sand }}>{label}</Txt>
      <Price coins={coins} />
    </View>
  );
}

const s = StyleSheet.create({
  bar: { position: "absolute", left: 16, right: 16, flexDirection: "row", justifyContent: "space-between" },
  words: { position: "absolute", left: 20, right: 20, bottom: 0, gap: 5 },
});
