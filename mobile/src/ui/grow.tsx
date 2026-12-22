import { LinearGradient } from "expo-linear-gradient";
import { router } from "expo-router";
import { useCallback, useEffect, useRef, useSyncExternalStore, type ComponentRef, type ReactNode, type RefObject } from "react";
import { Image, StyleSheet, View, useWindowDimensions } from "react-native";
import Animated, {
  Easing,
  Extrapolation,
  cancelAnimation,
  interpolate,
  makeMutable,
  runOnJS,
  useAnimatedReaction,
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
 * and hands over to the real page underneath once that page is ready. The page opens while the card
 * is still growing, so nobody waits on an empty screen. No native module, so it works in Expo Go.
 */
export type Box = { x: number; y: number; w: number; h: number };
type Flight = {
  slug: string;
  id: number;
  name: string;
  sub: string | null;
  photo: string;
  box: Box;
  /** Opened from a small map card, where the photo sits on the left. */
  mini?: boolean;
  /** What else the card shows (labels, coin, facts), drawn over the copy at the card's size and gone as it grows. */
  dress?: ReactNode;
  /** What a map card shows under its name. */
  under?: ReactNode;
};

/** The photo's place inside a card, and on the club page. */
export const CARD_PHOTO = { inset: 6, height: 292, radius: 28 };
export const CARD_RADIUS = 34;
export const MINI = { inset: 12, w: 96, h: 104, radius: 19, corner: 28 };
export const HERO = 500;
/** The club's name on its page, shared so the copy can show it early: under the 76px logo, 104px up the photo. */
export const PAGE_NAME = { fontFamily: fonts.display, fontSize: 36, lineHeight: 39, letterSpacing: -1.3 };
const PAGE_NAME_TOP = HERO - 104 + 76 + 12;

let flight: Flight | null = null;
/** Drawn above the screens right now. */
let showing = false;
/** One number per trip, so each copy starts fresh from its own card. */
let trip = 0;
let way: "open" | "close" = "open";
/** The card on the list that should look "taken" while its copy is out. */
let taken: string | null = null;
/** The two things the hand-over waits for: the copy fills the screen, and the page has something to show. */
let filled = false;
let ready = false;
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
const veil = makeMutable(0);
const pull = makeMutable({ x: 0, y: 0 });

const OPEN_MS = 480;
const CLOSE_MS = 380;
/** The page opens under the copy once the list behind it has gone dark. */
const PUSH_AFTER = 110;
/** A softer start than EASE, so the page is seen to let go before it shrinks. */
const SHRINK = Easing.bezier(0.4, 0, 0.1, 1);

/** The full-screen layer the copy is drawn in. Every card is measured against it. */
const layer: { current: ComponentRef<typeof View> | null } = { current: null };

/**
 * Where a view sits on the screen. Android leaves the status bar out of measureInWindow, so the
 * answer is about 40px too high; measuring our own full-screen layer the same way cancels that out.
 */
export function measureOnScreen(ref: RefObject<ComponentRef<typeof View> | null>, done: (box: Box | null) => void) {
  if (!ref.current) return done(null);
  ref.current.measureInWindow((x, y, w, h) => {
    if (!w || !h) return done(null);
    if (!layer.current) return done({ x, y, w, h });
    layer.current.measureInWindow((lx, ly) => done({ x: x - (lx || 0), y: y - (ly || 0), w, h }));
  });
}

let loading: { slug: string; at: number; club: ReturnType<typeof getClub> } | null = null;
let giveUp: ReturnType<typeof setTimeout> | undefined;

/** The club the card started loading as it grew, once. After that the page loads as normal. */
export function loadGrownClub(slug: string): ReturnType<typeof getClub> {
  const early = loading?.slug === slug && Date.now() - loading.at < 10000 ? loading.club : null;
  loading = null;
  return early ?? getClub(slug);
}

const push = (slug: string, grow: boolean) => router.push({ pathname: "/club/[slug]", params: grow ? { slug, grow: "1" } : { slug } });

/** Starts loading a club the moment a finger is on its card, so it is ready by the time the card has grown. */
export function growWarm(slug: string, id: number) {
  if (loading?.slug === slug && Date.now() - loading.at < 10000) return;
  const club = getClub(slug, id);
  // A failed early load is forgotten, so the page tries again and reports it.
  club.catch(() => {
    if (loading?.club === club) loading = null;
  });
  loading = { slug, at: Date.now(), club };
}

/** Opens a club from its card. */
export function growOpen(next: Flight) {
  if (showing) return;
  flight = next;
  showing = true;
  way = "open";
  trip += 1;
  filled = false;
  ready = false;
  growWarm(next.slug, next.id);
  cancelAnimation(grown);
  grown.set(0);
  veil.set(0);
  seen.set(0);
  pull.set({ x: 0, y: 0 });
  changed(); // the copy shows itself and sets off once its photo is drawn: see Flying
}

const setOff = () => {
  if (!flight || !showing) return;
  taken = flight.slug;
  changed();
  if (way === "open") {
    const { slug } = flight;
    seen.set(1);
    grown.set(withTiming(1, { duration: OPEN_MS, easing: EASE }));
    veil.set(withTiming(1, { duration: 150 }));
    setTimeout(() => push(slug, true), PUSH_AFTER);
    // Never leave the copy on screen if the page is slow: it has its own loading state.
    clearTimeout(giveUp);
    giveUp = setTimeout(() => growReady(slug), 1800);
  } else {
    seen.set(withTiming(1, { duration: 50 }));
    grown.set(
      withTiming(0, { duration: CLOSE_MS, easing: SHRINK }, (done) => {
        if (done) runOnJS(landed)();
      }),
    );
    setTimeout(goBack, 50);
  }
};

const goBack = () => {
  if (router.canGoBack()) router.back();
  else router.replace("/map");
  // The list comes back under the dark, then the dark lifts.
  requestAnimationFrame(() => veil.set(withTiming(0, { duration: 240 })));
};

const handOver = () => {
  if (!filled || !ready || !showing || way !== "open") return;
  clearTimeout(giveUp);
  seen.set(
    withTiming(0, { duration: 180 }, (done) => {
      if (done) runOnJS(hide)();
    }),
  );
};
const fill = () => {
  filled = true;
  handOver();
};

const hide = () => {
  showing = false;
  taken = null;
  changed();
};

/** The real card is back in the list: the copy fades off it, so nothing snaps. */
const landed = () => {
  taken = null;
  changed();
  seen.set(
    withTiming(0, { duration: 120 }, (done) => {
      if (done) runOnJS(forget)();
    }),
  );
};
const forget = () => {
  flight = null;
  hide();
};

/** The club page calls this when it has something to show: the copy fades away over it. */
export function growReady(slug: string) {
  if (!showing || way !== "open" || flight?.slug !== slug) return;
  ready = true;
  handOver();
}

export const cameFromCard = (slug: string) => flight?.slug === slug;
export const cardPhoto = (slug: string) => (flight?.slug === slug ? flight.photo : null);

/** Closes a club page back into its card. `from` is how far the page had been dragged. */
export function growClose(slug: string, from = { x: 0, y: 0 }) {
  if (showing) return;
  if (flight?.slug !== slug) {
    if (router.canGoBack()) router.back();
    else router.replace("/map");
    return;
  }
  showing = true;
  way = "close";
  trip += 1;
  grown.set(1);
  veil.set(1);
  pull.set(from);
  seen.set(0);
  changed();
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

/** True while this club's page is still opening under its card: the page leaves its lower half until then. */
export function useOpening(slug: string) {
  useVersion();
  return showing && way === "open" && flight?.slug === slug;
}

/** Whether cards should grow at all: with Reduce Motion on, pages simply open. */
export const useGrows = () => !useReducedMotion();

/** Drawn once, above every screen. */
export function GrowLayer() {
  useVersion();
  useEffect(() => () => clearTimeout(giveUp), []);
  return (
    <View
      ref={(v) => {
        layer.current = v;
      }}
      collapsable={false}
      pointerEvents={flight && showing ? "auto" : "none"}
      style={StyleSheet.absoluteFill}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {flight && showing ? <Flying key={trip} f={flight} /> : null}
    </View>
  );
}

/** The copy itself. It is made new for each trip, so its very first frame is exactly on the card. */
function Flying({ f }: { f: Flight }) {
  const { width, height } = useWindowDimensions();
  // Nothing changes on screen until the copy's photo is drawn, so there is never a blank frame.
  const off = useRef(false);
  const start = useCallback(() => {
    if (off.current) return;
    off.current = true;
    setOff();
  }, []);
  useEffect(() => {
    const id = setTimeout(start, 90);
    return () => clearTimeout(id);
  }, [start]);
  const opening = way === "open";
  useAnimatedReaction(
    () => opening && grown.value > 0.985,
    (now, before) => {
      if (now && !before) runOnJS(fill)();
    },
  );

  const mini = !!f.mini;
  const box = f.box;
  const scrim = useAnimatedStyle(() => ({ opacity: seen.value * veil.value * 0.94 }));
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

  // The club's name is already in its place on the page while the rest of the page loads.
  const title = useAnimatedStyle(() => ({ opacity: interpolate(grown.value, [0.7, 0.97], [0, 1], Extrapolation.CLAMP) }));
  const dress = useAnimatedStyle(() => ({ opacity: interpolate(grown.value, [0, 0.22], [1, 0], Extrapolation.CLAMP) }));

  return (
    <>
      <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: colors.black }, scrim]} />
      <Animated.View style={[s.sheet, sheet]}>
        <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: colors.card }, cardFace]} />
        <Animated.View style={[s.photo, photo]}>
          <Image source={{ uri: f.photo }} style={StyleSheet.absoluteFill} resizeMode="cover" fadeDuration={0} onLoad={start} alt="" />
          <Animated.View style={[StyleSheet.absoluteFill, shade]}>
            <HeroShade />
          </Animated.View>
        </Animated.View>
        <Animated.View style={[mini ? s.miniWords : s.words, { width: mini ? f.box.w - MINI.inset * 3 - MINI.w : f.box.w }, words]}>
          <Txt style={mini ? s.miniName : s.name} numberOfLines={mini ? 2 : 1}>
            {f.name}
          </Txt>
          {f.sub && !mini ? <Txt style={s.sub}>{f.sub}</Txt> : null}
          {f.under}
        </Animated.View>
        {f.dress ? (
          <Animated.View pointerEvents="none" style={[{ position: "absolute", left: 0, top: 0, width: box.w, height: box.h }, dress]}>
            {f.dress}
          </Animated.View>
        ) : null}
        <Animated.View pointerEvents="none" style={[{ position: "absolute", left: 20, top: PAGE_NAME_TOP, width: width - 40 }, title]}>
          <Txt style={PAGE_NAME}>{f.name}</Txt>
        </Animated.View>
      </Animated.View>
    </>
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
