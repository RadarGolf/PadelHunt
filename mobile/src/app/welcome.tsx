import { router } from "expo-router";
import { type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Image, Pressable, StyleSheet, useWindowDimensions, View } from "react-native";
import Animated, {
  Easing,
  useAnimatedProps,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withTiming,
} from "react-native-reanimated";
import { EASE, Settle, Sheen, cascade, fade, rise } from "@/ui/motion";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Circle, Path } from "react-native-svg";
import { useAuth } from "@/lib/auth";
import { getWardrobe, type Wardrobe } from "@/lib/character";
import { getPins, type Pin } from "@/lib/data";
import { setPrefs } from "@/lib/prefs";
import { useSocialSignIn } from "@/lib/social-auth";
import { UK_MAP, UK_PATH, UK_TOWNS, inUkBox, ukPoint } from "@/lib/ukmap";
import { Character } from "@/ui/Character";
import { MetalCoin, QuestCoin } from "@/ui/coin";
import { PracticeQr } from "@/ui/PracticeQr";
import { Glow, Rays } from "@/ui/fx";
import { CrownIcon, LockIcon, QuestsIcon } from "@/ui/icons";
import { Button, Kicker, Txt, tap } from "@/ui/kit";
import { Steps } from "@/ui/Steps";
import { colors, fonts, radius } from "@/theme";

/**
 * The new-player walkthrough (Sam, 21 Dec): splash, every club on one map, a practice scan and its reveal,
 * how it works, then an account. Account set-up carries on in About you (home-town), Make your hunter and
 * the Free vs Hunter Pro page, and ends on the map, which asks for location and points at Scan once.
 * Self-paced: after the splash nothing moves on until the player taps. Skip jumps to sign-up: there's no
 * way in without an account.
 */
type Step = "splash" | "hook" | "practice" | "reveal" | "how" | "account";
const DOT: Record<Step, number> = { splash: 0, hook: 1, practice: 2, reveal: 3, how: 4, account: 5 };

export default function Welcome() {
  const insets = useSafeAreaInsets();
  const [step, setStep] = useState<Step>("splash");
  const [pins, setPins] = useState<Pin[] | null>(null);
  const [wardrobe, setWardrobe] = useState<Wardrobe | null>(null);

  useEffect(() => {
    getPins().then(setPins).catch(() => {});
    getWardrobe(null).then(setWardrobe).catch(() => {});
  }, []);

  const go = (n: Step) => {
    tap();
    setStep(n);
  };
  const skip = step !== "splash" && step !== "account" ? () => go("account") : undefined;

  return (
    <View style={{ flex: 1, backgroundColor: colors.black }}>
      {step !== "splash" ? <Steps at={DOT[step]} onSkip={skip} /> : null}
      <View style={{ flex: 1, paddingTop: insets.top + 50, paddingBottom: insets.bottom + 20, paddingHorizontal: 20 }}>
        {step === "splash" ? <Splash onDone={() => setStep("hook")} /> : null}
        {step === "hook" ? <Hook pins={pins} wardrobe={wardrobe} onNext={() => go("practice")} /> : null}
        {step === "practice" ? <Practice onScanned={() => setStep("reveal")} /> : null}
        {step === "reveal" ? <PracticeReveal onNext={() => go("how")} /> : null}
        {step === "how" ? <HowItWorks onNext={() => go("account")} /> : null}
        {step === "account" ? <Account /> : null}
      </View>
    </View>
  );
}

/* Wordmark height on the splash; the full mark is 1924 x 159. */
const WM_H = 26;
const WM_W = WM_H * (1924 / 159);
const APath = Animated.createAnimatedComponent(Path);

/** One court line that draws itself. */
function Draw({ d: path, delay, width = 2, faint }: { d: string; delay: number; width?: number; faint?: boolean }) {
  const reduce = useReducedMotion();
  const off = useSharedValue(reduce ? 0 : 1000);
  useEffect(() => {
    if (!reduce) off.set(withDelay(delay, withTiming(0, { duration: 1100, easing: EASE })));
  }, [reduce, delay, off]);
  const props = useAnimatedProps(() => ({ strokeDashoffset: off.value }));
  return (
    <APath d={path} stroke={colors.orange} strokeOpacity={faint ? 0.45 : 1} strokeWidth={width} fill="none" strokeDasharray={1000} animatedProps={props} />
  );
}

/* ---------- 0. splash (2.4 s): court draws, icon settles and catches the light, wordmark wipes in ---------- */

function Splash({ onDone: done }: { onDone: () => void }) {
  const reduce = useReducedMotion();
  const ref = useRef(done);
  useEffect(() => {
    ref.current = done;
  });
  const onDone = useCallback(() => ref.current(), []);
  const wipe = useSharedValue(reduce ? 1 : 0);
  useEffect(() => {
    if (reduce) {
      const t = setTimeout(onDone, 900);
      return () => clearTimeout(t);
    }
    wipe.set(withDelay(900, withTiming(1, { duration: 650, easing: EASE })));
    const t = setTimeout(onDone, 2400);
    return () => clearTimeout(t);
  }, [reduce, wipe, onDone]);
  const wipeStyle = useAnimatedStyle(() => ({ width: WM_W * wipe.value }));
  return (
    <Pressable style={{ flex: 1, alignItems: "center", justifyContent: "center" }} onPress={onDone} accessibilityLabel="PadelHunt. Tap to continue">
      <Animated.View entering={fade(0, 900)} style={{ position: "absolute", width: 420, height: 420 }}>
        <Glow size={420} opacity={0.35} />
      </Animated.View>
      <Svg width={300} height={172} style={{ position: "absolute" }}>
        <Draw delay={0} d="M10 2 H290 Q298 2 298 10 V162 Q298 170 290 170 H10 Q2 170 2 162 V10 Q2 2 10 2 Z" />
        <Draw delay={150} d="M150 2 V170" />
        <Draw delay={250} d="M46 2 V170" width={1.5} faint />
        <Draw delay={250} d="M254 2 V170" width={1.5} faint />
        <Draw delay={350} d="M46 86 H254" width={1.5} faint />
      </Svg>
      <Settle delay={600} duration={700} style={{ position: "absolute" }}>
        <View style={{ width: 112, height: 114, alignItems: "center", justifyContent: "center" }}>
          <Image source={require("../../assets/logo-orange.png")} style={{ width: 112, height: 114 }} resizeMode="contain" accessibilityIgnoresInvertColors />
          <Sheen size={112} delay={1000} />
        </View>
      </Settle>
      {/* Wordmark wipes in left to right, then the line rises. */}
      <View style={{ position: "absolute", bottom: "22%", alignItems: "center", gap: 14 }} accessible accessibilityLabel="PadelHunt. Bag every club">
        <View style={{ width: WM_W, height: WM_H }}>
          <Animated.View style={[{ height: WM_H, overflow: "hidden" }, wipeStyle]}>
            <View style={{ flexDirection: "row", width: WM_W }}>
              <Image source={require("../../assets/wordmark-padel.png")} style={{ width: WM_H * (1053 / 159), height: WM_H }} />
              <Image source={require("../../assets/wordmark-hunt.png")} style={{ width: WM_H * (871 / 159), height: WM_H }} />
            </View>
          </Animated.View>
        </View>
        <Animated.View entering={rise(1350)}>
          <Kicker style={{ color: colors.grey }}>Bag every club</Kicker>
        </Animated.View>
      </View>
    </Pressable>
  );
}

/* ---------- 1. hook: every club on one map, with hunters out on it ---------- */

/* Where the sample hunters stand: Glasgow, Manchester, Bristol, London. */
const HUNTER_SPOTS: [number, number][] = [[55.864, -4.252], [53.481, -2.243], [51.455, -2.588], [51.507, -0.128]];

function Hook({ pins, wardrobe, onNext }: { pins: Pin[] | null; wardrobe: Wardrobe | null; onNext: () => void }) {
  const { width, height } = useWindowDimensions();
  const [n, setN] = useState(0);
  const target = pins?.length || 700;
  useEffect(() => {
    const t0 = Date.now();
    const id = setInterval(() => {
      const k = Math.min(1, (Date.now() - t0) / 1400);
      setN(Math.round(target * (1 - Math.pow(1 - k, 3))));
      if (k >= 1) clearInterval(id);
    }, 30);
    return () => clearInterval(id);
  }, [target]);
  const mapH = Math.min(height * 0.46, ((width - 40) * UK_MAP.height) / UK_MAP.width);
  const k = mapH / UK_MAP.height;
  const mapW = UK_MAP.width * k;
  const dots = useMemo(() => {
    const list = pins?.length
      ? pins.filter((p) => inUkBox(p.lat, p.lng)).map((p) => ({ at: ukPoint(p.lat, p.lng), partner: p.partner, seed: p.id }))
      : UK_TOWNS.map(([lat, lng], i) => ({ at: ukPoint(lat, lng), partner: i % 4 === 0, seed: i }));
    return list
      .sort((a, b) => Number(a.partner) - Number(b.partner))
      .map((d) => {
        const h = ((Number(d.seed) * 2654435761) % 1000) / 1000;
        return {
          x: d.at[0] * k,
          y: d.at[1] * k,
          partner: d.partner,
          r: d.partner ? 2.6 : 1.2 + h * 1,
          fill: d.partner ? colors.orange : h < 0.5 ? colors.sand : colors.grey,
          opacity: d.partner ? 1 : 0.3 + h * 0.4,
        };
      });
  }, [pins, k]);
  const looks = wardrobe?.starters.slice(0, HUNTER_SPOTS.length) ?? [];
  const HEAD = 34;
  return (
    <View style={{ flex: 1 }}>
      <View style={{ height: mapH, alignItems: "center", justifyContent: "center" }}>
        <Glow size={mapH * 1.1} opacity={0.22} />
        <Animated.View entering={fade(0, 700)} style={{ width: mapW, height: mapH }}>
          <Svg width={mapW} height={mapH} viewBox={`0 0 ${mapW} ${mapH}`}>
            <Path d={UK_PATH} scale={k} fill={colors.panel2} stroke={colors.greyDark} strokeWidth={0.8 / k} />
            {dots.map((d, i) => (
              <Circle key={i} cx={d.x} cy={d.y} r={d.r} fill={d.fill} opacity={d.opacity} />
            ))}
          </Svg>
          {wardrobe
            ? looks.map((st, i) => {
                const [x, y] = ukPoint(...HUNTER_SPOTS[i]!);
                return (
                  <Animated.View
                    key={st.name}
                    entering={rise(500 + cascade(i, 0) * 3)}
                    style={[s.head, { left: x * k - HEAD / 2, top: y * k - HEAD / 2, width: HEAD, height: HEAD, borderRadius: HEAD / 2 }]}
                  >
                    <Character wardrobe={wardrobe} look={st.look} width={HEAD - 4} crop="head" />
                  </Animated.View>
                );
              })
            : null}
        </Animated.View>
      </View>
      <View style={{ flex: 1, justifyContent: "flex-end", gap: 10 }}>
        <Txt style={{ fontFamily: fonts.display, fontSize: 64, color: colors.orange }} accessibilityLabel={`${target} clubs`}>
          {n}
        </Txt>
        <Txt v="display" style={{ marginTop: -8 }}>padel clubs. How many can you bag?</Txt>
        <Txt v="small">Scan the stand at a club to bag it. Collect coins, climb the Crown and finish hunts with your crew.</Txt>
        <Button label="Show me how" onPress={onNext} style={{ marginTop: 8 }} />
      </View>
    </View>
  );
}

/* ---------- 2. practice scan ---------- */

function Practice({ onScanned }: { onScanned: () => void }) {
  const reduce = useReducedMotion();
  const [scanning, setScanning] = useState(false);
  const laser = useSharedValue(0);
  const scan = () => {
    if (scanning) return;
    tap("medium");
    setScanning(true);
    if (!reduce) laser.set(withRepeat(withTiming(1, { duration: 380 }), 4, true));
    setTimeout(() => {
      tap("success");
      onScanned();
    }, reduce ? 200 : 1500);
  };
  const beam = useAnimatedStyle(() => ({ transform: [{ translateY: laser.value * 166 }] }));
  return (
    <View style={{ flex: 1 }}>
      <View style={{ flex: 1, alignItems: "center", justifyContent: "center" }}>
        <Glow size={360} opacity={0.3} />
        <Pressable onPress={scan} accessibilityRole="button" accessibilityLabel="Scan the practice stand" style={s.stand}>
          <View style={s.qr}>
            <PracticeQr size={170} />
            {scanning ? <Animated.View style={[s.laser, beam]} /> : null}
          </View>
          <Kicker style={{ color: colors.black, marginTop: 12 }}>Practice club</Kicker>
        </Pressable>
      </View>
      <View style={{ gap: 10 }}>
        <Txt v="display" style={{ textAlign: "center" }}>Have a go</Txt>
        <Txt v="small" style={{ textAlign: "center" }}>This is a practice stand. Tap it like you&apos;d point your camera.</Txt>
        <Button label={scanning ? "Scanning…" : "Scan it"} busy={scanning} onPress={scan} />
      </View>
    </View>
  );
}

/* ---------- 3. practice reveal: the real reveal's look, tap anywhere to carry on ---------- */

function PracticeReveal({ onNext }: { onNext: () => void }) {
  return (
    <Pressable style={{ flex: 1, alignItems: "center" }} onPress={onNext} accessibilityRole="button" accessibilityLabel="Practice Club bagged, 100 XP. Tap to continue">
      <View style={StyleSheet.absoluteFill} pointerEvents="none">
        <View style={{ flex: 1, alignItems: "center", justifyContent: "center" }}>
          <Rays size={900} opacity={0.22} />
        </View>
      </View>
      <Animated.View entering={rise(0)} style={{ alignItems: "center", gap: 6, marginTop: 40 }}>
        <Kicker>Club 1 · Practice</Kicker>
        <Txt v="display" style={{ fontSize: 34, textAlign: "center" }}>Practice Club</Txt>
      </Animated.View>
      <View style={{ flex: 1, alignItems: "center", justifyContent: "center" }}>
        <Glow size={320} opacity={0.45} />
        <Settle delay={150}>
          <MetalCoin size={190} tier="bronze" />
          <Sheen size={190} delay={650} />
        </Settle>
        <Animated.View entering={rise(500)} style={s.xp}>
          <Txt style={{ fontFamily: fonts.bodySemi, color: colors.orange }}>+100 XP</Txt>
        </Animated.View>
      </View>
      <Animated.View entering={fade(900)} style={{ alignItems: "center", gap: 14 }}>
        <Txt style={{ color: colors.white, textAlign: "center" }}>
          That&apos;s how you bag a club. This one&apos;s practice, so it isn&apos;t saved. Your first real club is.
        </Txt>
        <Txt v="small">Tap to continue</Txt>
      </Animated.View>
    </Pressable>
  );
}

/* ---------- 4. how it works ---------- */

function Row({ icon, title, body, pro, i }: { icon: ReactNode; title: string; body: string; pro?: boolean; i: number }) {
  return (
    <Animated.View entering={rise(cascade(i, 200, 6) * 2)} style={{ flexDirection: "row", gap: 14, alignItems: "flex-start" }}>
      <View style={s.rowIcon}>{icon}</View>
      <View style={{ flex: 1, gap: 2 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <Txt style={{ fontFamily: fonts.bodyBold, fontSize: 16 }}>{title}</Txt>
          {pro ? (
            <View style={s.proTag}>
              <Txt style={{ fontFamily: fonts.monoMedium, fontSize: 10, letterSpacing: 1.5, color: colors.black }}>PRO</Txt>
            </View>
          ) : null}
        </View>
        <Txt v="small">{body}</Txt>
      </View>
    </Animated.View>
  );
}

function HowItWorks({ onNext }: { onNext: () => void }) {
  return (
    <View style={{ flex: 1 }}>
      <View style={{ height: 150, alignItems: "center", justifyContent: "center" }}>
        <Glow size={300} opacity={0.28} />
        <View style={{ flexDirection: "row", alignItems: "flex-end", gap: 10 }}>
          <Settle delay={60}><MetalCoin size={84} tier="bronze" initials="1" /></Settle>
          <Settle delay={120}><MetalCoin size={110} tier="silver" initials="3" /></Settle>
          <Settle delay={180}><MetalCoin size={84} tier="gold" initials="5" /></Settle>
        </View>
      </View>
      <View style={{ gap: 8, marginTop: 16 }}>
        <Kicker>How it works</Kicker>
        <Txt v="display">Bag clubs. Wear the crown. Unlock prizes.</Txt>
      </View>
      <View style={{ flex: 1, gap: 16, marginTop: 22 }}>
        <Row i={0} icon={<Txt style={{ color: colors.orange, fontSize: 20, fontFamily: fonts.bodyBold }}>✓</Txt>} title="Collect Coins" body="Bag Clubs and complete Quests to fill your collection." />
        <Row i={1} icon={<QuestsIcon size={22} color={colors.orange} />} title="Take on quests" body="Town, county and monthly quests pay big XP to level you up faster." />
        <Row i={2} icon={<CrownIcon size={22} color={colors.orange} />} title="Win the Club Crown" body="Most visits at a club this month wins its Crown coin, and any prize the club offers." />
        <Row i={3} pro icon={<LockIcon size={20} color={colors.gold} />} title="Win Prizes and Discounts!" body="Retailer Discounts, Limited Edition Apparel and Equipment." />
      </View>
      <Button label="Got it" onPress={onNext} />
    </View>
  );
}

/* ---------- 5. account: a slow carousel of coins, then Apple, Google or email ---------- */

const CAROUSEL = ["first-footer", "clubs-5", "clubs-10", "counties-3", "county-champion", "night-owl"];
const C_SIZE = 130;
const C_GAP = 26;
const C_RUN = CAROUSEL.length * (C_SIZE + C_GAP);

/** Six quest coins drifting left to right on a loop, First Footer first. Still when Reduce Motion is on. */
function CoinCarousel() {
  const { width } = useWindowDimensions();
  const reduce = useReducedMotion();
  // Three copies in reverse so that, moving right, First Footer comes first and the rest follow in order.
  const row = useMemo(() => [...CAROUSEL].reverse(), []);
  const firstX = 2 * C_RUN + (row.length - 1) * (C_SIZE + C_GAP);
  const start = width / 2 - C_SIZE / 2 - firstX;
  const x = useSharedValue(start);
  useEffect(() => {
    if (reduce) return;
    // From the start point to the end of one lap, then loop whole laps.
    const lapEnd = start + C_RUN;
    const toEnd = ((lapEnd - start) / C_RUN) * 18000;
    x.set(
      withTiming(lapEnd, { duration: toEnd, easing: Easing.linear }, (done) => {
        if (done) {
          x.value = start;
          x.value = withRepeat(withTiming(lapEnd, { duration: 18000, easing: Easing.linear }), -1, false);
        }
      }),
    );
  }, [reduce, start, x]);
  const move = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));
  return (
    <View style={{ height: C_SIZE + 20, marginHorizontal: -20, overflow: "hidden" }} accessible accessibilityLabel="Quest coins you can collect">
      <Animated.View style={[{ flexDirection: "row", gap: C_GAP, paddingTop: 10 }, move]}>
        {[0, 1, 2].flatMap((copy) =>
          row.map((slug) => <QuestCoin key={`${copy}-${slug}`} slug={slug} size={C_SIZE} />),
        )}
      </Animated.View>
    </View>
  );
}

function Account() {
  const { session } = useAuth();
  const social = useSocialSignIn();
  const email = () => router.push({ pathname: "/sign-in", params: { mode: "up" } });
  return (
    <View style={{ flex: 1 }}>
      <View style={{ marginTop: 20 }}>
        <Glow size={340} opacity={0.3} style={{ alignSelf: "center", top: -40 }} />
        <CoinCarousel />
      </View>
      <View style={{ flex: 1, justifyContent: "center", gap: 28 }}>
        <Animated.View entering={rise(100)} style={{ gap: 8 }}>
          <Kicker>Save your hunt</Kicker>
          <Txt v="display">Make an account so every club counts</Txt>
          <Txt style={{ color: colors.grey }}>Your coins, level and hunter are saved, and friends can find you.</Txt>
        </Animated.View>
        <Animated.View entering={rise(200)} style={{ gap: 10 }}>
          {session ? (
            <Button
              label="Back to the map"
              onPress={async () => {
                await setPrefs({ introDone: true });
                router.replace("/map");
              }}
            />
          ) : (
            <>
              {social.appleOk ? (
                <Pressable accessibilityRole="button" accessibilityLabel="Continue with Apple" onPress={social.apple} disabled={social.busy} style={[s.auth, { backgroundColor: colors.white }]}>
                  <Txt style={{ fontFamily: fonts.bodySemi, color: colors.black, fontSize: 16 }}> Continue with Apple</Txt>
                </Pressable>
              ) : null}
              {social.googleOk ? <Button kind="secondary" label="Continue with Google" busy={social.busy} onPress={social.google} /> : null}
              <Button kind={social.appleOk || social.googleOk ? "secondary" : "primary"} label="Continue with email" onPress={email} />
              {social.error ? <Txt style={{ color: "#FF8A65", textAlign: "center" }} accessibilityLiveRegion="polite">{social.error}</Txt> : null}
              <Txt v="small" style={{ textAlign: "center", fontSize: 12 }}>Already hunting? Any of these signs you back in.</Txt>
            </>
          )}
        </Animated.View>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  head: { position: "absolute", overflow: "hidden", backgroundColor: colors.panel2, borderWidth: 2, borderColor: colors.orange, alignItems: "center", justifyContent: "center" },
  stand: { backgroundColor: colors.white, borderRadius: radius.xl, padding: 22, alignItems: "center", shadowColor: colors.orange, shadowOpacity: 0.35, shadowRadius: 30 },
  qr: { width: 170, height: 170, overflow: "hidden" },
  laser: { position: "absolute", left: 0, right: 0, top: 0, height: 4, backgroundColor: colors.orange, shadowColor: colors.orange, shadowOpacity: 1, shadowRadius: 12 },
  xp: { marginTop: 22, paddingHorizontal: 14, paddingVertical: 6, borderRadius: radius.pill, borderWidth: 1, borderColor: "rgba(232,80,2,0.5)", backgroundColor: "rgba(232,80,2,0.12)" },
  rowIcon: { width: 44, height: 44, borderRadius: 14, backgroundColor: colors.panel2, borderWidth: 1, borderColor: colors.greyDark, alignItems: "center", justifyContent: "center" },
  proTag: { backgroundColor: colors.gold, borderRadius: radius.pill, paddingHorizontal: 8, paddingVertical: 2 },
  auth: { height: 54, borderRadius: radius.md, alignItems: "center", justifyContent: "center" },
});
