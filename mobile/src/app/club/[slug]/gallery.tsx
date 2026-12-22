import { router } from "expo-router";
import { useEffect, useState, type ComponentRef } from "react";
import { BackHandler, Image, Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, { interpolate, runOnJS, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { Club, Photo } from "@/lib/data";
import { BackButton } from "@/ui/club";
import { PlayIcon } from "@/ui/club-icons";
import { ClubPage, useTopRoom } from "@/ui/club-page";
import { measureOnScreen, type Box } from "@/ui/grow";
import { Txt, tap } from "@/ui/kit";
import { EASE, cascade, rise } from "@/ui/motion";
import { colors, fonts } from "@/theme";

const GAP = 6;
const ROW = 118;

/** All of a club's photos, with its tour video leading on Gold. Tap one and it grows to fill the screen. */
export default function GalleryScreen() {
  return (
    <ClubPage plan ember>
      {(c) => <Gallery c={c} />}
    </ClubPage>
  );
}

function Gallery({ c }: { c: Club }) {
  const top = useTopRoom();
  const insets = useSafeAreaInsets();
  const [tiles] = useState(() => new Map<number, ComponentRef<typeof View>>());
  const [open, setOpen] = useState<{ at: number; box: Box } | null>(null);
  const video = c.plan === "gold" ? c.video : null;

  const show = (at: number) => {
    tap();
    measureOnScreen({ current: tiles.get(at) ?? null }, (box) => box && setOpen({ at, box }));
  };
  const tile = (i: number, tall: number) => {
    const p = c.photos[i];
    if (!p) return null;
    return (
      <Animated.View key={p.uri} entering={rise(cascade(i))}>
        <Pressable
          ref={(v) => {
            if (v) tiles.set(i, v);
            else tiles.delete(i);
          }}
          collapsable={false}
          accessibilityRole="imagebutton"
          accessibilityLabel={`Photo ${i + 1} of ${c.photos.length}, open full screen`}
          onPress={() => show(i)}
          style={[s.tile, { height: tall }]}
        >
          <Image source={{ uri: p.uri }} style={StyleSheet.absoluteFill} accessibilityIgnoresInvertColors />
        </Pressable>
      </Animated.View>
    );
  };

  // With no video the first photo leads. The rest fill two columns, tall and short in turn.
  const lead = video ? 0 : 1;
  const left: number[] = [];
  const right: number[] = [];
  c.photos.slice(lead).forEach((_, i) => (i % 2 ? right : left).push(i + lead));
  const tall = ROW * 2 + GAP;
  /** Two left over sit side by side at one height; one left over takes the whole width. */
  const few = left.length + right.length < 3;
  return (
    // An open photo sits above everything, the page's own back button included.
    <View style={{ flex: 1, zIndex: open ? 10 : 0 }}>
      <ScrollView contentContainerStyle={{ paddingTop: top, paddingBottom: insets.bottom + 30, paddingHorizontal: 12, gap: GAP }}>
        <Txt v="display" accessibilityRole="header" style={{ marginHorizontal: 6, marginBottom: 12 }}>
          Photos
        </Txt>
        {video ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Play the ${c.name} club tour`}
            onPress={() => {
              tap();
              router.push(`/club/${c.slug}/video` as never);
            }}
            style={[s.tile, { height: tall, alignItems: "center", justifyContent: "center" }]}
          >
            {c.photos[0] ? <Image source={{ uri: c.photos[0].uri }} style={StyleSheet.absoluteFill} accessibilityIgnoresInvertColors /> : null}
            <View style={s.play}>
              <PlayIcon size={28} color="#000" />
            </View>
          </Pressable>
        ) : (
          tile(0, tall)
        )}
        <View style={{ flexDirection: "row", gap: GAP }}>
          <View style={{ flex: 1, gap: GAP }}>{left.map((at, i) => tile(at, i % 2 && !few ? ROW : tall))}</View>
          <View style={{ flex: right.length ? 1 : 0, gap: GAP }}>{right.map((at, i) => tile(at, i % 2 || few ? tall : ROW))}</View>
        </View>
      </ScrollView>
      {open ? (
        <Viewer
          photos={c.photos}
          start={open.at}
          from={open.box}
          club={c.name}
          find={(at, done) => measureOnScreen({ current: tiles.get(at) ?? null }, done)}
          onClosed={() => setOpen(null)}
        />
      ) : null}
    </View>
  );
}

/** One photo grown out of its tile. Swipe for the next, pull down (or tap) to put it back. */
function Viewer({
  photos,
  start,
  from,
  club,
  find,
  onClosed,
}: {
  photos: Photo[];
  start: number;
  from: Box;
  club: string;
  find: (at: number, done: (b: Box | null) => void) => void;
  onClosed: () => void;
}) {
  const { width: W, height: H } = useWindowDimensions();
  const reduce = useReducedMotion();
  const [at, setAt] = useState(start);
  const [box, setBox] = useState(from);
  const [landed, setLanded] = useState(false);
  const [closing, setClosing] = useState(false);
  const v = useSharedValue(0);
  const dx = useSharedValue(0);
  const dy = useSharedValue(0);
  const tallOf = (p: Photo) => (p.width && p.height ? Math.min((W * p.height) / p.width, H) : W * 1.2);
  const h = tallOf(photos[at]!);

  useEffect(() => {
    v.set(
      withTiming(1, { duration: reduce ? 0 : 420, easing: EASE }, (ok) => {
        if (ok) runOnJS(setLanded)(true);
      }),
    );
  }, [v, reduce]);

  const close = () => {
    if (closing) return;
    setClosing(true);
    find(at, (b) => {
      if (b) setBox(b);
      setLanded(false);
      requestAnimationFrame(() =>
        v.set(
          withTiming(0, { duration: reduce ? 0 : 340, easing: EASE }, () => {
            runOnJS(onClosed)();
          }),
        ),
      );
    });
  };
  useEffect(() => {
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      close();
      return true;
    });
    return () => sub.remove();
  });

  const pull = Gesture.Pan()
    .activeOffsetY([-14, 14])
    .failOffsetX([-14, 14])
    .onUpdate((e) => {
      dx.set(e.translationX);
      dy.set(e.translationY);
    })
    .onEnd((e) => {
      if (Math.abs(e.translationY) > 90 || Math.abs(e.velocityY) > 900) runOnJS(close)();
      else {
        dx.set(withTiming(0, { duration: 260, easing: EASE }));
        dy.set(withTiming(0, { duration: 260, easing: EASE }));
      }
    });

  const dark = useAnimatedStyle(() => ({ opacity: v.value * interpolate(Math.abs(dy.value), [0, 400], [1, 0.4], "clamp") }));
  const fly = useAnimatedStyle(() => {
    const q = v.value;
    const mix = (a: number, b: number) => a + (b - a) * q;
    return {
      left: mix(box.x, 0) + dx.value * q,
      top: mix(box.y, (H - h) / 2) + dy.value * q,
      width: mix(box.w, W),
      height: mix(box.h, h),
      borderRadius: mix(22, 0),
    };
  });
  const pulled = useAnimatedStyle(() => ({ transform: [{ translateX: dx.value }, { translateY: dy.value }] }));
  const words = useAnimatedStyle(() => ({ opacity: interpolate(v.value, [0.6, 1], [0, 1], "clamp") * interpolate(Math.abs(dy.value), [0, 80], [1, 0], "clamp") }));

  return (
    <View style={[StyleSheet.absoluteFill, { zIndex: 20 }]} accessibilityViewIsModal>
      <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: "#000" }, dark]} />
      {landed ? (
        <GestureDetector gesture={pull}>
          <Animated.View style={[{ flex: 1 }, pulled]}>
            <ScrollView
              horizontal
              pagingEnabled
              showsHorizontalScrollIndicator={false}
              contentOffset={{ x: at * W, y: 0 }}
              scrollEventThrottle={32}
              onScroll={(e) => {
                const i = Math.max(0, Math.min(photos.length - 1, Math.round(e.nativeEvent.contentOffset.x / W)));
                if (i !== at) setAt(i);
              }}
            >
              {photos.map((p, i) => (
                <Pressable
                  key={p.uri}
                  onPress={close}
                  accessibilityRole="imagebutton"
                  accessibilityLabel={`${club}, photo ${i + 1} of ${photos.length}. Close`}
                  style={{ width: W, height: H, justifyContent: "center" }}
                >
                  <Image source={{ uri: p.uri }} style={{ width: W, height: tallOf(p) }} fadeDuration={0} accessibilityIgnoresInvertColors />
                </Pressable>
              ))}
            </ScrollView>
          </Animated.View>
        </GestureDetector>
      ) : (
        <Animated.View style={[{ position: "absolute", overflow: "hidden", backgroundColor: colors.panel2 }, fly]}>
          <Image source={{ uri: photos[at]!.uri }} style={StyleSheet.absoluteFill} fadeDuration={0} accessibilityIgnoresInvertColors />
        </Animated.View>
      )}
      <Animated.View pointerEvents="box-none" style={[StyleSheet.absoluteFill, words]}>
        <BackButton close label="Close photo" onPress={close} />
        <Txt style={{ position: "absolute", left: 0, right: 0, bottom: 60, textAlign: "center", fontFamily: fonts.bodySemi }}>{`${at + 1} of ${photos.length}`}</Txt>
      </Animated.View>
    </View>
  );
}

const s = StyleSheet.create({
  tile: { borderRadius: 22, overflow: "hidden", backgroundColor: colors.panel2 },
  play: { width: 64, height: 64, borderRadius: 32, paddingLeft: 3, alignItems: "center", justifyContent: "center", backgroundColor: colors.white },
});
