import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { ScrollView, StyleSheet, useWindowDimensions, View } from "react-native";
import Animated from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAuth } from "@/lib/auth";
import { buyItem, defaultLook, dressedIn, getCoins, getShop, getWardrobe, saveLook } from "@/lib/character";
import { useLoad } from "@/lib/data";
import { itemsOf, leftToBuy, outfit } from "@/lib/shop";
import { floorOf, tintFrom } from "@/lib/tint";
import { Character, CHAR_RATIO } from "@/ui/Character";
import { Fade } from "@/ui/fx";
import { BackHeader } from "@/ui/Header";
import { ChevronLeft } from "@/ui/icons";
import { Button, Empty, ErrorNote, Loading, Txt, tap } from "@/ui/kit";
import { Lift } from "@/ui/Lift";
import { fade } from "@/ui/motion";
import { noWidow } from "@/ui/quest";
import { Backdrop, Price, Purse, Round, Shelves } from "@/ui/shop";
import { colors } from "@/theme";

/** A brand's own store: your hunter in the whole look, lit in the brand's colour, then every piece. */
export default function BrandStore() {
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const { session } = useAuth();
  const uid = session?.user.id ?? null;
  const data = useLoad(async () => {
    const [shop, w, coins] = await Promise.all([getShop(), getWardrobe(uid), uid ? getCoins(uid) : Promise.resolve(0)]);
    return { shop, w, coins };
  }, [uid]);
  const [ask, setAsk] = useState(false);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const d = data.data;
  const brand = d?.shop.brands.find((b) => b.slug === slug);
  const look = d ? defaultLook(d.w) : null;

  if (!d || !brand || !look) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.black }}>
        <BackHeader />
        {data.error ? (
          <View style={{ padding: 16 }}>
            <ErrorNote message={data.error} onRetry={data.reload} />
          </View>
        ) : d ? (
          <Empty title="This store has closed" body="There’s plenty more on the shelves.">
            <Button label="Back to the Shop" onPress={() => router.dismissTo("/shop")} />
          </Empty>
        ) : (
          <Loading />
        )}
      </View>
    );
  }

  const { shop, w, coins } = d;
  const items = itemsOf(shop.items, brand.name);
  const pieces = outfit(items);
  const dressed = dressedIn(w, look, pieces.map((i) => i.id));
  const { need, price } = leftToBuy(pieces, w.owned);
  const tint = tintFrom(brand.colour);
  const floor = floorOf(tint);
  const tall = Math.min(440, height * 0.5);
  const short = price - coins;

  /** One at a time, so a piece that can't be bought never costs anything and the rest still arrive. */
  async function buyAll() {
    setAsk(false);
    setBusy(true);
    setNote(null);
    let got = 0;
    for (const i of need) {
      const r = await buyItem(i.id).catch(() => "unavailable" as const);
      if (r === "bought" || r === "already_owned") got += 1;
    }
    if (got) tap("success");
    if (got < need.length) setNote(got ? `You got ${got} of ${need.length}. The rest couldn’t be bought, and you haven’t paid for them.` : "Couldn’t buy these. You haven’t been charged.");
    setBusy(false);
    data.reload();
  }

  async function wearAll() {
    setBusy(true);
    try {
      await saveLook(dressed);
      router.dismissTo("/character");
    } catch {
      setNote("Couldn’t change your look. Check your signal and try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={{ flex: 1, backgroundColor: floor }}>
      <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + 32 }}>
        <View style={{ position: "absolute", left: 0, right: 0, top: 0, height }}>
          <Backdrop tint={tint} y={0.28} />
        </View>
        <Animated.View entering={fade(0, 600)} style={{ alignItems: "center", marginTop: insets.top + 44, height: tall }}>
          <Character wardrobe={w} look={dressed} width={tall / CHAR_RATIO} />
        </Animated.View>
        <View style={{ marginTop: -HEM }}>
          <Fade colour={floor} style={{ bottom: undefined, height: HEM }} />
          <View style={{ position: "absolute", left: 0, right: 0, top: HEM - 1, bottom: -400, backgroundColor: floor }} />
          <View style={s.body}>
            <Txt v="display" style={{ fontSize: 40, letterSpacing: -1.6 }} accessibilityRole="header">
              {brand.name}
            </Txt>
            {brand.about ? <Txt style={{ marginTop: 6 }}>{noWidow(brand.about)}</Txt> : null}
            <View style={{ marginTop: 18, gap: 10 }}>
              {!shop.can_shop ? (
                <Button label="Unlock with Hunter Pro" onPress={() => router.push("/pro")} />
              ) : need.length ? (
                <Button label={need.length === pieces.length ? "Get the whole look" : `Get the last ${need.length === 1 ? "piece" : `${need.length} pieces`}`} busy={busy} onPress={() => (uid ? setAsk(true) : router.push("/sign-in"))} />
              ) : (
                <Button label="Wear the whole look" busy={busy} onPress={wearAll} />
              )}
              {note ? <Txt accessibilityLiveRegion="polite">{noWidow(note)}</Txt> : null}
            </View>
            <Txt v="title" style={{ marginTop: 34, marginBottom: 16 }} accessibilityRole="header">
              For your Hunter
            </Txt>
            <Shelves items={items} shelf={d} width={width - 32} />
          </View>
        </View>
      </ScrollView>

      <View pointerEvents="box-none" style={[s.bar, { top: insets.top + 8 }]}>
        <Round label="Back" onPress={() => (router.canGoBack() ? router.back() : router.dismissTo("/shop"))}>
          <ChevronLeft color={colors.white} size={26} />
        </Round>
        {uid ? <Purse coins={coins} /> : null}
      </View>

      <Lift open={ask} onClose={() => setAsk(false)} title={`${need.length} ${need.length === 1 ? "piece" : "pieces"} from ${brand.name}`} done="Not now" quiet>
        <View style={{ flexDirection: "row", justifyContent: "space-between", marginBottom: 6 }}>
          <Txt style={{ color: colors.sand }}>Together</Txt>
          <Price coins={price} />
        </View>
        <View style={{ flexDirection: "row", justifyContent: "space-between", marginBottom: 20 }}>
          <Txt style={{ color: colors.sand }}>{short > 0 ? "You’re short by" : "Leaves you with"}</Txt>
          <Price coins={Math.abs(short)} />
        </View>
        {short > 0 ? (
          <Button label="Get more Coins" onPress={() => { setAsk(false); router.dismissTo("/shop"); }} />
        ) : (
          <Button label="Buy them" onPress={buyAll} />
        )}
      </Lift>
    </View>
  );
}

/** How far up the hunter's legs the page's ground colour starts to rise. */
const HEM = 150;
const s = StyleSheet.create({
  body: { marginTop: HEM - 48, paddingHorizontal: 16 },
  bar: { position: "absolute", left: 16, right: 16, flexDirection: "row", justifyContent: "space-between" },
});
