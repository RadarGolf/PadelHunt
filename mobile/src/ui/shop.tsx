import { useId, useRef, type ComponentRef, type ReactNode } from "react";
import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import Svg, { Defs, RadialGradient, Rect, Stop } from "react-native-svg";
import { defaultLook, type ShopItem, type ShopState, type Wardrobe } from "@/lib/character";
import { itemsOf } from "@/lib/shop";
import { floorOf, SHELF_TINT, tintFrom, type Tint } from "@/lib/tint";
import { colors, fonts } from "@/theme";
import { ItemArt } from "./Character";
import { MetalCoin } from "./coin";
import { HeartIcon, LockIcon } from "./icons";
import { openItem, useItemOut } from "./item-store";
import { Txt, tap } from "./kit";
import { Glass, Grain } from "./light";
import { noWidow } from "./quest";

export type Shelf = { shop: ShopState; w: Wardrobe; coins: number };

/** A brand's kit is lit in its own colour. Everything else sits in a quiet warm light. */
export function tintOf(shop: ShopState, item: { brand: string | null }): Tint {
  const store = item.brand ? shop.brands.find((b) => itemsOf([{ id: 0, slot: "", price: 0, stock_left: null, brand: item.brand }], b.name).length) : undefined;
  return store ? tintFrom(store.colour) : SHELF_TINT;
}

/** Coloured light behind one thing. `y` is how far down its centre sits; `low` puts it at the foot, for tiles. */
export function Backdrop({ tint, y = 0.38, low, grain = 0.1 }: { tint: Tint; y?: number; low?: boolean; grain?: number }) {
  const id = `shop${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  const floor = low ? "#100C0B" : floorOf(tint);
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: floor, overflow: "hidden" }]}>
      <Svg width="100%" height="100%" viewBox="0 0 100 100" preserveAspectRatio="none" style={StyleSheet.absoluteFill}>
        <Defs>
          {low ? (
            <RadialGradient id={id} gradientUnits="userSpaceOnUse" cx={50} cy={104} fx={50} fy={104} r={84}>
              <Stop offset="0" stopColor={tint.mid} />
              <Stop offset="0.48" stopColor={tint.deep} />
              <Stop offset="1" stopColor={tint.deep} stopOpacity={0} />
            </RadialGradient>
          ) : (
            <RadialGradient id={id} gradientUnits="userSpaceOnUse" cx={50} cy={y * 100} fx={50} fy={y * 100} r={66}>
              <Stop offset="0" stopColor={tint.light} />
              <Stop offset="0.34" stopColor={tint.mid} />
              <Stop offset="0.68" stopColor={tint.deep} />
              <Stop offset="1" stopColor={tint.deep} stopOpacity={0} />
            </RadialGradient>
          )}
        </Defs>
        <Rect width={100} height={100} fill={`url(#${id})`} />
      </Svg>
      <Grain opacity={grain} />
    </View>
  );
}

/** A coin and a number. */
export function Price({ coins, size = 16, color = colors.white, style }: { coins: number; size?: number; color?: string; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[{ flexDirection: "row", alignItems: "center", gap: 6 }, style]}>
      <MetalCoin size={Math.round(size * 1.35)} tier="gold" />
      <Txt style={{ fontFamily: fonts.bodySemi, fontSize: size, color }}>{coins.toLocaleString("en-GB")}</Txt>
    </View>
  );
}

/** What you have to spend. */
export function Purse({ coins }: { coins: number }) {
  return (
    <Glass radius={22}>
      <View style={{ height: 44, paddingLeft: 11, paddingRight: 16, justifyContent: "center" }} accessible accessibilityLabel={`${coins} coins`}>
        <Price coins={coins} />
      </View>
    </Glass>
  );
}

/** A round glass button that floats over a picture. */
export function Round({ label, onPress, children }: { label: string; onPress: () => void; children: ReactNode }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} hitSlop={4} onPress={onPress} style={({ pressed }) => ({ opacity: pressed ? 0.7 : 1 })}>
      <Glass radius={22} style={{ width: 44, height: 44 }}>
        <View style={{ flex: 1, alignItems: "center", justifyContent: "center" }}>{children}</View>
      </Glass>
    </Pressable>
  );
}

/** The corner lock free players see on everything in the Shop. */
export function LockBadge({ size = 36, style }: { size?: number; style?: StyleProp<ViewStyle> }) {
  return (
    <View pointerEvents="none" style={[{ position: "absolute", top: 12, right: 12, width: size, height: size, borderRadius: size / 2, backgroundColor: "rgba(10,7,6,0.72)", alignItems: "center", justifyContent: "center" }, style]}>
      <LockIcon size={size * 0.47} color={colors.white} />
    </View>
  );
}

export const soldOut = (i: ShopItem) => i.stock_left != null && i.stock_left <= 0;

/** One thing on the shelf: its picture in a pool of light, its name and what it costs. */
export function Tile({ item, shelf, width }: { item: ShopItem; shelf: Shelf; width: number }) {
  const { shop, w } = shelf;
  const pic = useRef<ComponentRef<typeof View>>(null);
  const out = useItemOut(item.id);
  const look = defaultLook(w);
  if (!look) return null;
  const owned = w.owned.has(item.id);
  const locked = !shop.can_shop && !owned;
  const gone = soldOut(item);
  const art = Math.min(130, width * 0.74);
  const open = () => {
    tap();
    const held = { item, ...shelf };
    if (!pic.current) return openItem({ ...held, from: null });
    pic.current.measureInWindow((x, y, pw, h) => openItem({ ...held, from: pw ? { x, y, w: pw, h } : null }));
  };
  const state = owned ? "Yours" : gone ? "Sold out" : null;
  return (
    <Pressable
      onPress={open}
      accessibilityRole="button"
      accessibilityLabel={[item.name, item.brand, state ?? `${item.price} coins`, locked ? "Locked, opens Hunter Pro" : null].filter(Boolean).join(", ")}
      style={({ pressed }) => ({ width, transform: [{ scale: pressed ? 0.97 : 1 }] })}
    >
      <View ref={pic} collapsable={false} style={[s.pic, { opacity: out ? 0 : 1 }]}>
        <Backdrop tint={tintOf(shop, item)} low grain={0.07} />
        <ItemArt wardrobe={w} look={look} item={item} size={art} style={gone && !owned ? { opacity: 0.45 } : undefined} />
        {locked ? <LockBadge /> : w.wishlist.has(item.id) ? <View style={s.heart}><HeartIcon size={19} color={colors.white} filled /></View> : null}
        {item.limited && !gone && !owned ? (
          <View style={s.tag}>
            <Txt style={{ fontFamily: fonts.bodySemi, fontSize: 13 }}>{item.stock_left != null ? `${item.stock_left} left` : "Limited"}</Txt>
          </View>
        ) : null}
      </View>
      <Txt style={s.name} numberOfLines={2}>
        {noWidow(item.name)}
      </Txt>
      {state ? <Txt style={{ marginLeft: 4, color: owned ? colors.success : colors.grey, fontFamily: fonts.bodySemi }}>{state}</Txt> : <Price coins={item.price} style={{ marginLeft: 4 }} />}
    </Pressable>
  );
}

/** Two tiles a row. */
export function Shelves({ items, shelf, width }: { items: ShopItem[]; shelf: Shelf; width: number }) {
  const w = Math.floor((width - 12) / 2);
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", columnGap: 12, rowGap: 22 }}>
      {items.map((i) => (
        <Tile key={i.id} item={i} shelf={shelf} width={w} />
      ))}
    </View>
  );
}

const s = StyleSheet.create({
  pic: { height: 172, borderRadius: 28, overflow: "hidden", alignItems: "center", justifyContent: "center" },
  heart: { position: "absolute", top: 14, right: 14 },
  tag: { position: "absolute", left: 12, top: 12, height: 28, borderRadius: 14, paddingHorizontal: 11, justifyContent: "center", backgroundColor: "rgba(10,7,6,0.72)" },
  name: { fontFamily: fonts.bodySemi, fontSize: 17, lineHeight: 21, letterSpacing: -0.2, marginTop: 10, marginBottom: 4, marginHorizontal: 4 },
});
