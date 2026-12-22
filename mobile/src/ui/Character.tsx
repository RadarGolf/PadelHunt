import { memo } from "react";
import { Image, View, type StyleProp, type ViewStyle } from "react-native";
import { SLOT_BOX, layersFor, type Look, type Slot, type Wardrobe } from "@/lib/character";

/** Art canvas is 9:16 (576 x 1024 Flora kit); the finished kit is padded to the same shape. */
export const CHAR_RATIO = 1024 / 576;

type Props = {
  wardrobe: Pick<Wardrobe, "art" | "byId" | "colours">;
  look: Look;
  /** Width in points; height follows the art. */
  width: number;
  /** "head" crops to the head box for lists and avatars. */
  crop?: "full" | "head";
  style?: StyleProp<ViewStyle>;
};

/** Explicit size for each layer: on the web an image otherwise takes its file's own pixel size. */
const fit = (width: number, height: number) => ({ position: "absolute" as const, left: 0, top: 0, width, height });

/** Head box on the shared canvas (fractions of width/height), centred on the face of the Flora kit (Sam, 19 Dec). */
const HEAD = { cx: 0.52, top: 0.045, size: 0.48 };

/**
 * Draws a hunter from stacked transparent layers, back to front. White "fill" parts take the player's
 * skin, hair or eye colour through tintColor, so one file serves every colour.
 */
export const Character = memo(function Character({ wardrobe, look, width, crop = "full", style }: Props) {
  const layers = layersFor(wardrobe, look);
  if (crop === "head") {
    const full = width / HEAD.size;
    const W = full;
    const h = full * CHAR_RATIO;
    return (
      <View style={[{ width, height: width, overflow: "hidden" }, style]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <View style={{ position: "absolute", width: full, height: h, left: -(HEAD.cx * full - width / 2), top: -HEAD.top * h }}>
          {layers.map((l) => (
            <Image key={l.key} source={l.source} style={[fit(W, W * CHAR_RATIO), l.tint ? { tintColor: l.tint } : null, l.opacity < 1 ? { opacity: l.opacity } : null]} resizeMode="contain" />
          ))}
        </View>
      </View>
    );
  }
  const W = width;
  return (
    <View style={[{ width, height: width * CHAR_RATIO }, style]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {layers.map((l) => (
        <Image key={l.key} source={l.source} style={[fit(W, W * CHAR_RATIO), l.tint ? { tintColor: l.tint } : null, l.opacity < 1 ? { opacity: l.opacity } : null]} resizeMode="contain" />
      ))}
    </View>
  );
});

/** One item on its own, zoomed to where it sits on the body (Shop carousel and item cards). */
export const ItemArt = memo(function ItemArt({
  wardrobe,
  look,
  item,
  size,
  style,
}: {
  wardrobe: Pick<Wardrobe, "art" | "byId" | "colours">;
  look: Look;
  item: { id: number; slot: Slot };
  size: number;
  style?: StyleProp<ViewStyle>;
}) {
  const box = SLOT_BOX[item.slot];
  const layers = layersFor(wardrobe, look, item.id);
  const full = size / box.size;
  const W = full;
  return (
    <View style={[{ width: size, height: size, overflow: "hidden" }, style]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <View style={{ position: "absolute", width: full, height: full * CHAR_RATIO, left: -(box.cx * full - size / 2), top: -(box.cy * full - size / 2) }}>
        {layers.map((l) => (
          <Image key={l.key} source={l.source} style={[fit(W, W * CHAR_RATIO), l.tint ? { tintColor: l.tint } : null, l.opacity < 1 ? { opacity: l.opacity } : null]} resizeMode="contain" />
        ))}
      </View>
    </View>
  );
});
