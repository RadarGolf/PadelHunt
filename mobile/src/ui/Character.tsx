import { Image } from "expo-image";
import { memo, useEffect, useMemo, useRef, useState } from "react";
import { PixelRatio, Image as PlainImage, View, type StyleProp, type ViewStyle } from "react-native";
import { CANVAS, boxOf, layersFor, type Box, type Layer, type Look, type Slot, type Wardrobe } from "@/lib/character";

/** A hunter's height for every point of width. */
export const CHAR_RATIO = CANVAS.h / CANVAS.w;

type Kit = Pick<Wardrobe, "art" | "byId">;

/** Head box on the canvas, as fractions of its width: every head, hat and hairstyle fits in it. */
const HEAD: Box = { cx: 0.5, cy: 0.348, size: 0.472 };

/** How long to wait for a picture before showing the rest. */
const GIVE_UP = 4000;

const same = (a: Layer[], b: Layer[]) => a.length === b.length && a.every((l, i) => l.uri === b[i]!.uri);

/**
 * Pictures stacked back to front. A new outfit appears all at once: the old one stays until every new
 * picture has loaded, so a hunter is never seen half dressed.
 */
function Stack({ layers, still, onReady }: { layers: Layer[]; still?: boolean; onReady?: (layers: Layer[]) => void }) {
  const [ready, setReady] = useState<Layer[]>([]);
  const loaded = useRef(new Set<string>());
  const [tries, setTries] = useState<Record<string, number>>({});
  const settle = () => {
    if (!layers.every((l) => loaded.current.has(l.uri))) return;
    setReady(layers);
    onReady?.(layers);
  };
  // Taking something off needs nothing new to load.
  useEffect(() => {
    settle();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [layers]);
  // Android sometimes never says a picture has loaded. Show the hunter anyway rather than nothing.
  // A snapshot is never taken half dressed, so it keeps waiting.
  useEffect(() => {
    if (still) return;
    const t = setTimeout(() => {
      layers.forEach((l) => loaded.current.add(l.uri));
      settle();
    }, GIVE_UP);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [layers, still]);
  const done = same(ready, layers);
  const up = new Set(ready.map((l) => l.uri));
  const drawn = done ? layers : [...ready, ...layers.filter((l) => !up.has(l.uri))];
  return drawn.map((l) => {
    const props = {
      source: { uri: l.uri },
      style: { position: "absolute" as const, left: l.left, top: l.top, width: l.width, height: l.height, opacity: done || up.has(l.uri) ? 1 : 0 },
      onLoad: () => {
        loaded.current.add(l.uri);
        settle();
      },
      // One missing picture shouldn't hide the whole hunter: ask for it again, then go on without it.
      onError: () => {
        if ((tries[l.uri] ?? 0) < 2) return setTries((t) => ({ ...t, [l.uri]: (t[l.uri] ?? 0) + 1 }));
        loaded.current.add(l.uri);
        settle();
      },
    };
    // Snapshots can't see expo-image's pictures on Android, so they're taken of plain ones.
    const key = `${l.uri} ${tries[l.uri] ?? 0}`;
    return still ? <PlainImage key={key} {...props} resizeMode="stretch" fadeDuration={0} /> : <Image key={key} {...props} contentFit="fill" cachePolicy="memory-disk" />;
  });
}

type Props = {
  wardrobe: Kit;
  look: Look;
  /** Width in points; height follows the art. */
  width: number;
  /** Only this square of the canvas can be seen, so nothing outside it is loaded. */
  view?: Box;
  style?: StyleProp<ViewStyle>;
  /** For taking a picture of. */
  still?: boolean;
  onReady?: () => void;
};

const inView = (l: Layer, view: Box | undefined, width: number) =>
  !view ||
  (l.left < (view.cx + view.size / 2) * width &&
    l.left + l.width > (view.cx - view.size / 2) * width &&
    l.top < (view.cy + view.size / 2) * width &&
    l.top + l.height > (view.cy - view.size / 2) * width);

/** Draws a hunter from stacked transparent pictures, back to front. */
export const Character = memo(function Character({ wardrobe, look, width, view, style, still, onReady }: Props) {
  const layers = useMemo(() => layersFor(wardrobe, look, width, PixelRatio.get()).filter((l) => inView(l, view, width)), [wardrobe, look, width, view]);
  return (
    <View style={[{ width, height: width * CHAR_RATIO }, style]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Stack layers={layers} still={still} onReady={onReady} />
    </View>
  );
});

/** A hunter's face and hair in a square, for lists and circles. */
export const CharacterHead = memo(function CharacterHead({ style, ...p }: Omit<Props, "view">) {
  const { width } = p;
  const full = width / HEAD.size;
  return (
    <View style={[{ width, height: width, overflow: "hidden" }, style]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Character {...p} width={full} view={HEAD} style={{ position: "absolute", left: width / 2 - HEAD.cx * full, top: width / 2 - HEAD.cy * full }} />
    </View>
  );
});

/** One item on its own, filling the square (Shop carousel and item cards). */
export const ItemArt = memo(function ItemArt({
  wardrobe,
  look,
  item,
  size,
  style,
}: {
  wardrobe: Kit;
  look: Look;
  item: { id: number; slot: Slot };
  size: number;
  style?: StyleProp<ViewStyle>;
}) {
  const { box, layers } = useMemo(() => {
    const b = boxOf(wardrobe, look, item);
    return { box: b, layers: layersFor(wardrobe, look, size / b.size, PixelRatio.get(), item.id) };
  }, [wardrobe, look, item, size]);
  const full = size / box.size;
  return (
    <View style={[{ width: size, height: size, overflow: "hidden" }, style]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <View style={{ position: "absolute", width: full, height: full * CHAR_RATIO, left: size / 2 - box.cx * full, top: size / 2 - box.cy * full }}>
        <Stack layers={layers} />
      </View>
    </View>
  );
});
