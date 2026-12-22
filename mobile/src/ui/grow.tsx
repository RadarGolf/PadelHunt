import { LinearGradient } from "expo-linear-gradient";
import { router } from "expo-router";
import { useEffect, useSyncExternalStore } from "react";
import { Image, StyleSheet, View, useWindowDimensions } from "react-native";
import Animated, {
  Extrapolation,
  cancelAnimation,
  interpolate,
  makeMutable,
  runOnJS,
  useAnimatedStyle,
  useReducedMotion,
  withTiming,
} from "react-native-reanimated";
import { getClub } from "@/lib/data";
import { colors, fonts } from "@/theme";
import { Txt } from "./kit";
import { EASE } from "./motion";

/**
 * Grow: a Club Card opens by becoming the club page, and closes by going back to being the card
 * (Sam, 21 Dec). A copy of the card is drawn above every screen, grows from where the card sits,
 * and hands over to the real page underneath once that page is ready. It runs in plain JavaScript,
 * so it works the same on iPhone, Android and Expo Go.
 */
type Box = { x: number; y: number; w: number; h: number };
type Flight = { slug: string; name: string; sub: string | null; photo: string; box: Box; /** Opened from a small map card, where the photo sits on the left. */ mini?: boolean };

/** The photo's place inside a card, and on the club page. */
export const CARD_PHOTO = { inset: 6, height: 292, radius: 28 };
export const CARD_RADIUS = 34;
export const MINI = { inset: 12, w: 96, h: 104, radius: 19, corner: 28 };
export const HERO = 500;

let flight: Flight | null = null;
/** Drawn above the screens right now. */
let showing = false;
/** The card on the list that should look "taken" while its copy is out. */
let taken: string | null = null;
const subs = new Set<() => void>();
let version = 0;
const changed = () => {
  version += 1;
  subs.forEach((f) => f());
};
const subscribe = (f: () => void) => {
  subs.add(f);
  return () => {
    subs.delete(f);
  };
};
const useVersion = () =>
  useSyncExternalStore(
    subscribe,
    () => version,
    () => version,
  );

const grown = makeMutable(0);
const seen = makeMutable(0);
const pull = makeMutable({ x: 0, y: 0 });

let loading: { slug: string; club: ReturnType<typeof getClub> } | null = null;
let giveUp: ReturnType<typeof setTimeout> | undefined;

/** The club the card started loading as it grew, once. After that the page loads as normal. */
export function loadGrownClub(slug: string): ReturnType<typeof getClub> {
  const early = loading?.slug === slug ? loading.club : null;
  loading = null;
  return early ?? getClub(slug);
}

const push = (slug: string, grow: boolean) => router.push({ pathname: "/club/[slug]", params: grow ? { slug, grow: "1" } : { slug } });

const arrive = (slug: string) => {
  if (flight?.slug !== slug) return;
  taken = null;
  changed();
  push(slug, true);
  // Never leave the copy on screen if the page is slow: it has its own loading state.
  clearTimeout(giveUp);
  giveUp = setTimeout(() => growReady(slug), 1600);
};

/** Opens a club from its card. */
export function growOpen(next: Flight) {
  if (showing) return;
  flight = next;
  showing = true;
  taken = next.slug;
  const club = getClub(next.slug);
  club.catch(() => {}); // the page reports the error
  loading = { slug: next.slug, club };
  cancelAnimation(grown);
  grown.set(0);
  seen.set(1);
  pull.set({ x: 0, y: 0 });
  changed();
  const { slug } = next;
  grown.set(
    withTiming(1, { duration: 520, easing: EASE }, (done) => {
      if (done) runOnJS(arrive)(slug);
    }),
  );
}

const hide = () => {
  showing = false;
  taken = null;
  changed();
};

/** The club page calls this when it has something to show: the copy fades away over it. */
export function growReady(slug: string) {
  if (!showing || flight?.slug !== slug || grown.get() < 1) return;
  clearTimeout(giveUp);
  seen.set(
    withTiming(0, { duration: 180 }, (done) => {
      if (done) runOnJS(hide)();
    }),
  );
}

export const cameFromCard = (slug: string) => flight?.slug === slug;
export const cardPhoto = (slug: string) => (flight?.slug === slug ? flight.photo : null);

const shrink = () => {
  if (router.canGoBack()) router.back();
  else router.replace("/map");
  // Two frames for the list to be back on screen under the copy.
  requestAnimationFrame(() =>
    requestAnimationFrame(() => {
      grown.set(
        withTiming(0, { duration: 420, easing: EASE }, (done) => {
          if (done) runOnJS(landed)();
        }),
      );
    }),
  );
};
const landed = () => {
  flight = null;
  hide();
};

/** Closes a club page back into its card. `from` is how far the page had been dragged. */
export function growClose(slug: string, from = { x: 0, y: 0 }) {
  if (showing) return;
  if (flight?.slug !== slug) {
    if (router.canGoBack()) router.back();
    else router.replace("/map");
    return;
  }
  showing = true;
  taken = slug;
  grown.set(1);
  pull.set(from);
  seen.set(0);
  changed();
  seen.set(
    withTiming(1, { duration: 110 }, (done) => {
      if (done) runOnJS(shrink)();
    }),
  );
}

/** The page went away some other way (the iPhone back swipe): forget the card. */
export function growForget(slug: string) {
  if (!showing && flight?.slug === slug) flight = null;
}

/** True while this club's card is out of the list, so the card hides itself. */
export function useTaken(slug: string) {
  useVersion();
  return taken === slug;
}

/** Whether cards should grow at all: with Reduce Motion on, pages simply open. */
export const useGrows = () => !useReducedMotion();

/** Drawn once, above every screen. */
export function GrowLayer() {
  useVersion();
  const { width, height } = useWindowDimensions();
  const f = flight;
  useEffect(() => () => clearTimeout(giveUp), []);

  const mini = !!f?.mini;
  const box = f?.box ?? { x: 0, y: 0, w: width, h: height };
  const scrim = useAnimatedStyle(() => ({ opacity: seen.value * interpolate(grown.value, [0, 1], [0, 0.94]) }));
  const sheet = useAnimatedStyle(() => {
    const v = grown.value;
    const mix = (a: number, b: number) => a + (b - a) * v;
    return {
      opacity: seen.value,
      left: mix(box.x, 0) + pull.value.x * v,
      top: mix(box.y, 0) + pull.value.y * v,
      width: mix(box.w, width),
      height: mix(box.h, height),
      borderRadius: mix(mini ? MINI.corner : CARD_RADIUS, 0),
    };
  });
  const cardFace = useAnimatedStyle(() => ({ opacity: 1 - grown.value }));
  const photo = useAnimatedStyle(() => {
    const v = grown.value;
    if (mini)
      return {
        left: MINI.inset * (1 - v),
        right: (box.w - MINI.inset - MINI.w) * (1 - v),
        top: MINI.inset * (1 - v),
        height: MINI.h + (HERO - MINI.h) * v,
        borderRadius: MINI.radius * (1 - v),
      };
    const n = CARD_PHOTO.inset * (1 - v);
    return {
      left: n,
      right: n,
      top: n,
      height: CARD_PHOTO.height + (HERO - CARD_PHOTO.height) * v,
      borderRadius: CARD_PHOTO.radius * (1 - v),
    };
  });
  const shade = useAnimatedStyle(() => ({ opacity: grown.value }));
  const words = useAnimatedStyle(() => ({
    opacity: interpolate(grown.value, [0, 0.3], [1, 0], Extrapolation.CLAMP),
    // Under the photo on a big card, beside it on a map card: either way the words move with its edge.
    transform: mini ? [{ translateX: (width - MINI.inset - MINI.w) * grown.value }] : [{ translateY: (HERO - CARD_PHOTO.height) * grown.value }],
  }));

  if (!f || !showing) return null;
  return (
    <View style={StyleSheet.absoluteFill} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: colors.black }, scrim]} />
      <Animated.View style={[s.sheet, sheet]}>
        <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: colors.card }, cardFace]} />
        <Animated.View style={[s.photo, photo]}>
          <Image source={{ uri: f.photo }} style={StyleSheet.absoluteFill} resizeMode="cover" alt="" />
          <Animated.View style={[StyleSheet.absoluteFill, shade]}>
            <HeroShade />
          </Animated.View>
        </Animated.View>
        <Animated.View style={[mini ? s.miniWords : s.words, { width: mini ? f.box.w - MINI.inset * 3 - MINI.w : f.box.w }, words]}>
          <Txt style={mini ? s.miniName : s.name} numberOfLines={mini ? 2 : 1}>
            {f.name}
          </Txt>
          {f.sub && !mini ? <Txt style={s.sub}>{f.sub}</Txt> : null}
        </Animated.View>
      </Animated.View>
    </View>
  );
}

/** The dark edges over a club page photo. Shared, so the hand-over from the card can't be seen. */
export const HeroShade = () => (
  <>
    <LinearGradient pointerEvents="none" colors={["rgba(5,4,4,0.6)", "rgba(5,4,4,0)"]} style={{ position: "absolute", left: 0, right: 0, top: 0, height: 130 }} />
    <LinearGradient
      pointerEvents="none"
      colors={["rgba(5,4,4,0)", "rgba(5,4,4,0.72)", colors.black]}
      locations={[0, 0.58, 1]}
      style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: 270 }}
    />
  </>
);

const s = StyleSheet.create({
  sheet: { position: "absolute", overflow: "hidden", backgroundColor: colors.black },
  photo: { position: "absolute", overflow: "hidden", backgroundColor: colors.panel2 },
  words: { position: "absolute", left: 0, top: CARD_PHOTO.inset + CARD_PHOTO.height + 16, alignItems: "center", paddingHorizontal: 20 },
  miniWords: { position: "absolute", left: MINI.inset * 2 + MINI.w, top: MINI.inset, height: MINI.h, justifyContent: "center" },
  miniName: { fontFamily: fonts.display, fontSize: 19, lineHeight: 23, letterSpacing: -0.4 },
  name: { fontFamily: fonts.display, fontSize: 25, lineHeight: 29, letterSpacing: -0.8, textAlign: "center" },
  sub: { fontSize: 16, lineHeight: 22, color: "#DCD4CF", textAlign: "center", marginTop: 3 },
});
