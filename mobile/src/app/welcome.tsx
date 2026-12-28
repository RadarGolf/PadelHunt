import { LinearGradient } from "expo-linear-gradient";
import { router, useFocusEffect } from "expo-router";
import { type ReactNode, useCallback, useEffect, useState } from "react";
import { BackHandler, Image, Pressable, StyleSheet, View } from "react-native";
import Animated, { FadeOut, useAnimatedStyle, useReducedMotion } from "react-native-reanimated";
import { useAuth } from "@/lib/auth";
import { getPins, type Pin } from "@/lib/data";
import { useSocialSignIn } from "@/lib/social-auth";
import { count } from "@/lib/usage";
import { UK_MAP, ukPoint } from "@/lib/ukmap";
import { MetalCoin } from "@/ui/coin";
import { Flood } from "@/ui/flood";
import { Button, Txt, tap } from "@/ui/kit";
import { Glass, Halo } from "@/ui/light";
import { fade, rise } from "@/ui/motion";
import { PracticeQr } from "@/ui/PracticeQr";
import { noWidow } from "@/ui/quest";
import { SocialButtons } from "@/ui/SocialButtons";
import { MAP_AT, PRACTICE_AT, useGlide, useStage } from "@/ui/stage";
import { Steps } from "@/ui/Steps";
import { UkLights } from "@/ui/UkLights";
import { VIEW_H, VIEW_W, Viewfinder } from "@/ui/Viewfinder";
import { Wordmark } from "@/ui/Wordmark";
import { colors, fonts } from "@/theme";

/**
 * The welcome: one photo becomes everything. It shrinks into a Club Card, blurs behind the practice stand,
 * and the coin you win flies off to become a light on the map. Then an account. It carries on in Home town,
 * Make your hunter and Free or Pro. Nothing moves on until the player taps.
 */
enum At {
  Photo,
  Card,
  Scan,
  Win,
  Map,
  Account,
}

const COURT = require("../../assets/welcome/court.jpg");
const CARD = require("../../assets/welcome/card.jpg");
const COIN = 240;

export default function Welcome() {
  const st = useStage();
  const { session, ready } = useAuth();
  const reduce = useReducedMotion();
  const [at, setAt] = useState<At>(At.Photo);
  const [hit, setHit] = useState(false);
  const [pins, setPins] = useState<Pin[] | null>(null);

  useEffect(() => {
    getPins().then(setPins).catch(() => {});
  }, []);

  // How far new players get. Someone replaying the welcome isn't one.
  const fresh = ready && !session;
  useEffect(() => {
    if (fresh) count("join_welcome");
  }, [fresh]);
  const joining = fresh && at === At.Account;
  useEffect(() => {
    if (joining) count("join_account");
  }, [joining]);

  const go = useCallback((n: At) => {
    setHit(false);
    setAt(n);
  }, []);

  // Android back goes back a page. A win isn't something to go back to.
  useFocusEffect(
    useCallback(() => {
      const sub = BackHandler.addEventListener("hardwareBackPress", () => {
        if (at === At.Photo) return false;
        go(at === At.Map ? At.Scan : at - 1);
        return true;
      });
      return () => sub.remove();
    }, [at, go]),
  );

  // The corners close in, then the win.
  useEffect(() => {
    if (!hit) return;
    const t = setTimeout(
      () => {
        tap("success");
        go(At.Win);
      },
      reduce ? 150 : 750,
    );
    return () => clearTimeout(t);
  }, [hit, reduce, go]);
  const scan = () => setHit(true);
  const joinOrLeave = () => (session ? router.replace("/home") : go(At.Account));
  const signIn = () => router.push({ pathname: "/sign-in", params: { from: "welcome" } });

  const over = pins?.length ? Math.max(100, Math.floor((pins.length - 1) / 100) * 100) : 700;
  const page: Partial<Record<At, { title?: string; body?: string; cta: string; next: () => void }>> = {
    [At.Photo]: { cta: "Start hunting", next: () => go(At.Card) },
    [At.Card]: { title: "Every club is a card", body: "Yours starts locked. Go\nand play there to bag it.", cta: "Show me how", next: () => go(At.Scan) },
    [At.Scan]: { title: "Scan the stand\nat the desk", body: "This one is for practice, so have a go now.", cta: "Scan it", next: scan },
    [At.Win]: { cta: "Keep going", next: () => go(At.Map) },
    [At.Map]: { title: `That's one. There\nare over ${over} more`, body: "The bright lights are ready to bag.\nThe rest are still to join.", cta: session ? "Back to the hunt" : "I'm in", next: joinOrLeave },
  };
  const p = page[at];

  return (
    <View style={{ flex: 1, backgroundColor: colors.black, overflow: "hidden" }}>
      <Layer on={at >= At.Map}>
        <UkMap pins={pins} dim={at === At.Account} />
      </Layer>
      <CardBack on={at === At.Card} />
      <Photo at={at} />
      <Layer on={at === At.Scan}>
        <Stand hit={hit} onPress={scan} />
      </Layer>
      <Layer on={at === At.Win}>{at === At.Win || at === At.Map ? <Flood level={at === At.Win ? 2 : 1} /> : null}</Layer>
      <Coin at={at} />

      {at === At.Photo ? (
        <Animated.View entering={fade(0, 700)} exiting={FadeOut.duration(200)} style={{ position: "absolute", left: 24, top: st.top + 22 }}>
          <Wordmark width={196} />
        </Animated.View>
      ) : (
        <Steps at={at} onSkip={at < At.Account && !session ? () => go(At.Account) : undefined} />
      )}

      {at === At.Win ? (
        <Animated.View entering={rise(300, 700)} style={[s.words, { top: st.y(474) }]} accessible accessibilityLiveRegion="polite">
          <Txt v="win" style={{ fontSize: 34 * Math.max(0.8, st.u), textAlign: "center" }}>{"First club\nbagged"}</Txt>
          <Txt style={{ fontSize: 18, marginTop: 14, textAlign: "center" }}>+100 XP, just for practice</Txt>
        </Animated.View>
      ) : null}

      {p ? (
        <View style={[s.foot, { bottom: st.base }]} pointerEvents="box-none">
          <Animated.View key={at} entering={rise(at === At.Photo ? 200 : 120)} style={{ alignItems: "center", marginBottom: at === At.Photo ? 30 : 32 }}>
            {at === At.Photo ? (
              <Txt v="display" accessibilityRole="header" style={{ fontSize: 44, lineHeight: 46, letterSpacing: -1.8, textAlign: "center" }}>
                {"Collect every\nclub you play"}
              </Txt>
            ) : p.title ? (
              <>
                <Txt v="display" accessibilityRole="header" style={{ textAlign: "center" }}>
                  {p.title}
                </Txt>
                <Txt style={s.body}>{noWidow(p.body!)}</Txt>
              </>
            ) : null}
          </Animated.View>
          <Button label={p.cta} busy={hit} onPress={p.next} />
          {at === At.Photo && !session ? (
            <Pressable onPress={signIn} accessibilityRole="button" style={s.alt}>
              <Txt style={{ fontFamily: fonts.bodySemi }}>I have an account</Txt>
            </Pressable>
          ) : null}
        </View>
      ) : null}

      {at === At.Account ? <Account /> : null}
    </View>
  );
}

/** A full-screen layer that fades in and out, and is out of reach while it's hidden. */
function Layer({ on, children }: { on: boolean; children?: ReactNode }) {
  const v = useGlide(on ? 1 : 0, 500);
  const a = useAnimatedStyle(() => ({ opacity: v.value }));
  return (
    <Animated.View style={[StyleSheet.absoluteFill, a]} pointerEvents={on ? "box-none" : "none"} accessibilityElementsHidden={!on} importantForAccessibility={on ? "auto" : "no-hide-descendants"}>
      {children}
    </Animated.View>
  );
}

/** The photo: the whole screen, then the top of a Club Card, then a blur behind the practice stand. */
function Photo({ at }: { at: At }) {
  const st = useStage();
  const card = useGlide(at === At.Card ? 1 : 0);
  const blur = useGlide(at >= At.Scan ? 1 : 0, 600);
  const words = useGlide(at === At.Photo ? 1 : 0, 400);
  const show = useGlide(at <= At.Scan ? 1 : 0, 500);
  const to = { left: st.x(36), top: st.y(118), width: 330 * st.u, height: 284 * st.u, r: 28 * st.u };
  const { W, H } = st;
  const frame = useAnimatedStyle(() => {
    const v = card.value;
    return { opacity: show.value, left: to.left * v, top: to.top * v, width: W + (to.width - W) * v, height: H + (to.height - H) * v, borderRadius: to.r * v };
  });
  const cardPic = useAnimatedStyle(() => ({ opacity: card.value }));
  const blurPic = useAnimatedStyle(() => ({ opacity: blur.value }));
  const shade = useAnimatedStyle(() => ({ opacity: words.value }));
  return (
    <Animated.View pointerEvents="none" style={[{ position: "absolute", overflow: "hidden" }, frame]}>
      <Image source={COURT} style={s.pic} resizeMode="cover" alt="" />
      <Animated.View style={[StyleSheet.absoluteFill, cardPic]}>
        <Image source={CARD} style={s.pic} resizeMode="cover" alt="" />
      </Animated.View>
      <Animated.View style={[StyleSheet.absoluteFill, blurPic]}>
        <Image source={COURT} blurRadius={12} style={s.pic} resizeMode="cover" alt="" />
        <LinearGradient colors={["rgba(5,4,4,0.5)", "rgba(5,4,4,0.5)", "rgba(5,4,4,0.9)"]} locations={[0, 0.5, 0.85]} style={StyleSheet.absoluteFill} />
      </Animated.View>
      <Animated.View style={[StyleSheet.absoluteFill, shade]}>
        <LinearGradient colors={["rgba(0,0,0,0.5)", "rgba(0,0,0,0)", "rgba(0,0,0,0)", "rgba(5,4,4,0.86)", colors.black]} locations={[0, 0.22, 0.46, 0.76, 1]} style={StyleSheet.absoluteFill} />
      </Animated.View>
    </Animated.View>
  );
}

/** The card the photo lands on. */
function CardBack({ on }: { on: boolean }) {
  const { u, x, y } = useStage();
  const v = useGlide(on ? 1 : 0, 600);
  const a = useAnimatedStyle(() => ({ opacity: v.value, transform: [{ scale: 0.94 + v.value * 0.06 }] }));
  // The words wait for the photo to get out of their way.
  const words = useAnimatedStyle(() => ({ opacity: Math.max(0, (v.value - 0.985) / 0.015) }));
  return (
    <Animated.View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[{ position: "absolute", left: x(30), top: y(112), width: 342 * u, height: 438 * u, borderRadius: 34 * u, backgroundColor: colors.card }, a]}
    >
      <Animated.View style={[StyleSheet.absoluteFill, words]}>
      <View style={{ position: "absolute", left: 0, right: 0, top: 302 * u, alignItems: "center" }}>
        <Txt style={{ fontFamily: fonts.display, fontSize: 25 * u, letterSpacing: -0.8 }}>Practice Club</Txt>
        <Txt style={{ fontSize: 16 * u, color: "#DCD4CF" }}>Just around the corner</Txt>
      </View>
      <View style={[s.facts, { left: 16 * u, right: 16 * u, bottom: 16 * u, height: 46 * u }]}>
        <Txt style={{ fontFamily: fonts.bodyMedium, fontSize: 15 * u }}>★ 4.8</Txt>
        <Txt style={{ fontFamily: fonts.bodyMedium, fontSize: 15 * u }}>8 courts, indoor</Txt>
      </View>
      </Animated.View>
    </Animated.View>
  );
}

/** The practice stand. The corners close in and it lights up, just like the real scanner. */
function Stand({ hit, onPress }: { hit: boolean; onPress: () => void }) {
  const { u, x, y } = useStage();
  const v = useGlide(hit ? 1 : 0, 360);
  const corners = useAnimatedStyle(() => ({ transform: [{ scale: 1 - v.value * 0.1 }] }));
  const flare = useAnimatedStyle(() => ({ opacity: v.value, transform: [{ scale: 0.8 + v.value * 0.2 }] }));
  const w = VIEW_W * u;
  const h = VIEW_H * u;
  return (
    <View style={{ position: "absolute", left: x(201) - w / 2, top: y(118), width: w, height: h, alignItems: "center", justifyContent: "center" }}>
      <Animated.View pointerEvents="none" style={[{ position: "absolute", left: -90, top: -70 }, flare]}>
        <Halo width={w + 180} height={h + 140} />
      </Animated.View>
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel="Scan the practice stand"
        style={{ width: 220 * u, height: 254 * u, borderRadius: 30 * u, backgroundColor: colors.white, alignItems: "center", justifyContent: "center", gap: 10 * u }}
      >
        <PracticeQr size={182 * u} />
        <Txt style={{ fontFamily: fonts.bodySemi, fontSize: 17 * u, color: colors.black }}>Practice Club</Txt>
      </Pressable>
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, corners]}>
        <Viewfinder scale={u} />
      </Animated.View>
    </View>
  );
}

/** One coin all the way through: locked on the card, won in bronze, then a light on the map. */
function Coin({ at }: { at: At }) {
  const { u, x, y } = useStage();
  const k = (MAP_AT.w * u) / UK_MAP.width;
  const [mx, my] = ukPoint(...PRACTICE_AT);
  // Middle of the coin and its width, page by page.
  const spot = {
    [At.Photo]: [x(328), y(158), 54 * u, 0],
    [At.Card]: [x(328), y(158), 54 * u, 1],
    [At.Scan]: [x(201), y(283), 60 * u, 0],
    [At.Win]: [x(201), y(290), COIN * u, 1],
    [At.Map]: [x(MAP_AT.x) + mx * k, y(MAP_AT.y) + my * k, 42 * u, 1],
    [At.Account]: [x(MAP_AT.x) + mx * k, y(MAP_AT.y) + my * k, 42 * u, 0],
  }[at] as [number, number, number, number];
  const cx = useGlide(spot[0], 850);
  const cy = useGlide(spot[1], 850);
  const size = useGlide(spot[2], 850);
  const show = useGlide(spot[3], 350);
  const won = useGlide(at >= At.Win ? 1 : 0, 300);
  const a = useAnimatedStyle(() => ({ opacity: show.value, transform: [{ translateX: cx.value - COIN / 2 }, { translateY: cy.value - COIN / 2 }, { scale: size.value / COIN }] }));
  const bronze = useAnimatedStyle(() => ({ opacity: won.value }));
  return (
    <Animated.View pointerEvents="none" style={[{ position: "absolute", left: 0, top: 0, width: COIN, height: COIN }, a]}>
      <MetalCoin size={COIN} tier={null} initials="PC" />
      <Animated.View style={[StyleSheet.absoluteFill, bronze]}>
        <MetalCoin size={COIN} tier="bronze" initials="PC" />
      </Animated.View>
    </Animated.View>
  );
}

function UkMap({ pins, dim }: { pins: Pin[] | null; dim: boolean }) {
  const { u, x, y, W, H } = useStage();
  const w = MAP_AT.w * u;
  const h = (w * UK_MAP.height) / UK_MAP.width;
  const v = useGlide(dim ? 0.3 : 1, 500);
  const a = useAnimatedStyle(() => ({ opacity: v.value }));
  return (
    <Animated.View style={[StyleSheet.absoluteFill, a]} pointerEvents="none" accessible accessibilityRole="image" accessibilityLabel="A map of the UK with a light for every padel club">
      <Halo width={W * 1.7} height={H * 0.95} style={{ left: -W * 0.25, top: -H * 0.03, opacity: 0.32 }} />
      <View style={{ position: "absolute", left: x(MAP_AT.x), top: y(MAP_AT.y) }}>
        <UkLights pins={pins} width={w} height={h} />
      </View>
      <LinearGradient colors={["rgba(5,4,4,0)", colors.black]} locations={[0, 0.62]} style={{ position: "absolute", left: 0, right: 0, bottom: 0, top: "60%" }} />
    </Animated.View>
  );
}

/** Keep your hunt: Apple, Google or email, on glass over the map. */
function Account() {
  const { base, H } = useStage();
  const social = useSocialSignIn();
  const v = useGlideIn();
  const a = useAnimatedStyle(() => ({ transform: [{ translateY: (1 - v.value) * H * 0.6 }] }));
  return (
    <Animated.View style={[{ position: "absolute", left: 10, right: 10, bottom: Math.max(10, base - 10) }, a]}>
      <Glass radius={44} style={{ paddingHorizontal: 24, paddingTop: 34, paddingBottom: 24 }}>
        <Txt v="display" accessibilityRole="header" style={{ fontSize: 31 }}>
          Keep your hunt
        </Txt>
        <Txt style={[s.body, { textAlign: "left", marginBottom: 28 }]}>{noWidow("Your coins, level and hunter are saved, and friends can find you.")}</Txt>
        <SocialButtons social={social} onEmail={() => router.push({ pathname: "/sign-in", params: { mode: "up", from: "welcome" } })} />
      </Glass>
    </Animated.View>
  );
}

/** Glides from 0 to 1 when it first appears. */
function useGlideIn() {
  const [on, setOn] = useState(false);
  useEffect(() => {
    const f = requestAnimationFrame(() => setOn(true));
    return () => cancelAnimationFrame(f);
  }, []);
  return useGlide(on ? 1 : 0, 600);
}

const s = StyleSheet.create({
  pic: { position: "absolute", left: 0, top: 0, width: "100%", height: "100%" },
  words: { position: "absolute", left: 20, right: 20, alignItems: "center" },
  foot: { position: "absolute", left: 18, right: 18 },
  body: { fontSize: 17, lineHeight: 24, color: "#DDD2CB", textAlign: "center", marginTop: 12 },
  alt: { height: 48, marginTop: 4, alignItems: "center", justifyContent: "center" },
  facts: { position: "absolute", borderRadius: 99, backgroundColor: "rgba(255,255,255,0.07)", flexDirection: "row", alignItems: "center", justifyContent: "space-evenly" },
});
