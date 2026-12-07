import { router } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Image, Pressable, StyleSheet, useWindowDimensions, View } from "react-native";
import Animated, {
  FadeOut,
  useAnimatedProps,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withTiming,
} from "react-native-reanimated";
import { EASE, Settle, Sheen, fade, rise } from "@/ui/motion";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Circle, Path } from "react-native-svg";
import { getPins, type Pin } from "@/lib/data";
import { setPrefs } from "@/lib/prefs";
import { UK_MAP, UK_PATH, UK_TOWNS, inUkBox, ukPoint } from "@/lib/ukmap";
import { askLocation } from "@/lib/where";
import { MetalCoin, QuestCoin } from "@/ui/coin";
import { PracticeQr } from "@/ui/PracticeQr";
import { Glow, PulseRing, Rays } from "@/ui/fx";
import { Button, Kicker, Ring, Txt, tap } from "@/ui/kit";
import { colors, fonts, radius } from "@/theme";

/**
 * First open. Teaches by playing: a practice scan, one quick card, then location and an account.
 * Self-paced: after the splash nothing moves on until the player taps (Sam, 5 Dec).
 */
export default function Welcome() {
  const insets = useSafeAreaInsets();
  const [step, setStep] = useState(0);
  const [pins, setPins] = useState<Pin[] | null>(null);
  const [card, setCard] = useState(0);

  useEffect(() => {
    getPins()
      .then(setPins)
      .catch(() => {});
  }, []);

  /* Four dots: hook, practice, how it works, location. */
  const pip = step === 1 ? 1 : step === 2 ? 2 : step === 3 ? 3 : 4;

  const go = (n: number) => {
    tap();
    setStep(n);
  };

  const finish = async (to: "up" | "in" | "guest") => {
    await setPrefs({ introDone: true, guest: to === "guest" });
    if (to === "guest") router.replace("/map");
    else router.replace({ pathname: "/sign-in", params: { mode: to } });
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.black }}>
      {step > 0 && step < 5 ? (
        <View style={[s.top, { paddingTop: insets.top + 10 }]}>
          <View style={{ flexDirection: "row", gap: 6 }}>
            {[1, 2, 3, 4].map((i) => (
              <View key={i} style={[s.pip, i <= pip && s.pipOn, i === pip && { width: 22 }]} />
            ))}
          </View>
          <Pressable onPress={() => go(5)} accessibilityRole="button" hitSlop={12}>
            <Txt style={{ fontFamily: fonts.bodySemi, color: colors.grey }}>Skip</Txt>
          </Pressable>
        </View>
      ) : null}

      <View style={{ flex: 1, paddingTop: insets.top + 50, paddingBottom: insets.bottom + 20, paddingHorizontal: 20 }}>
        {step === 0 ? <Splash onDone={() => setStep(1)} /> : null}
        {step === 1 ? <Hook pins={pins} onNext={() => go(2)} /> : null}
        {step === 2 ? <Practice onNext={() => go(3)} /> : null}
        {step === 3 ? <Cards i={card} setI={setCard} onNext={() => go(4)} /> : null}
        {step === 4 ? <LocationPrimer onNext={() => go(5)} /> : null}
        {step === 5 ? <KeepCoin onPick={finish} /> : null}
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

/* ---------- 0. splash: court draws, icon settles and catches the light, wordmark wipes in ---------- */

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
    wipe.set(withDelay(1100, withTiming(1, { duration: 700, easing: EASE })));
    const t = setTimeout(onDone, 3000);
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
          <Sheen size={112} delay={1200} />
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
        <Animated.View entering={rise(1600)}>
          <Kicker style={{ color: colors.grey }}>Bag every club</Kicker>
        </Animated.View>
      </View>
    </Pressable>
  );
}

/* ---------- 1. hook: every club on one map ---------- */

function Hook({ pins, onNext }: { pins: Pin[] | null; onNext: () => void }) {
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
  const mapH = Math.min(height * 0.44, ((width - 40) * UK_MAP.height) / UK_MAP.width);
  const k = mapH / UK_MAP.height;
  const mapW = UK_MAP.width * k;
  /* Partner clubs glow orange; the rest vary between sand and grey so the map reads as real places. */
  const dots = useMemo(() => {
    const list = pins?.length
      ? pins.filter((p) => inUkBox(p.lat, p.lng)).map((p) => ({ at: ukPoint(p.lat, p.lng), partner: p.partner, seed: p.id }))
      : UK_TOWNS.map(([lat, lng], i) => ({ at: ukPoint(lat, lng), partner: i % 4 === 0, seed: i }));
    return list
      .sort((a, b) => Number(a.partner) - Number(b.partner))
      .map((d) => {
        const h = (Number(d.seed) * 2654435761) % 1000 / 1000;
        return {
          x: d.at[0] * k,
          y: d.at[1] * k,
          partner: d.partner,
          r: d.partner ? 2.8 : 1.3 + h * 1.1,
          fill: d.partner ? colors.orange : h < 0.45 ? colors.sand : h < 0.8 ? colors.grey : colors.orangeHot,
          opacity: d.partner ? 1 : 0.35 + h * 0.4,
        };
      });
  }, [pins, k]);
  const partners = pins?.filter((p) => p.partner).length ?? 0;
  return (
    <View style={{ flex: 1 }}>
      <View style={{ height: mapH, alignItems: "center", justifyContent: "center" }}>
        <Glow size={mapH * 1.1} opacity={0.22} />
        <Animated.View entering={fade(0, 700)} style={{ width: mapW, height: mapH }}>
          <Svg width={mapW} height={mapH} viewBox={`0 0 ${mapW} ${mapH}`}>
            <Path d={UK_PATH} scale={k} fill={colors.panel2} stroke={colors.greyDark} strokeWidth={0.8 / k} />
            {dots.map((d, i) =>
              d.partner ? (
                <Circle key={i} cx={d.x} cy={d.y} r={d.r * 2.4} fill={colors.orange} opacity={0.22} />
              ) : null,
            )}
            {dots.map((d, i) => (
              <Circle key={`d${i}`} cx={d.x} cy={d.y} r={d.r} fill={d.fill} opacity={d.opacity} />
            ))}
          </Svg>
        </Animated.View>
      </View>
      <View style={{ flexDirection: "row", justifyContent: "center", gap: 16, marginTop: 6 }}>
        <Legend color={colors.orange} label={partners ? `${partners} partner clubs` : "Partner clubs"} />
        <Legend color={colors.sand} label="Every other club" />
      </View>
      <View style={{ flex: 1, justifyContent: "flex-end", gap: 10 }}>
        <Txt style={{ fontFamily: fonts.display, fontSize: 64, color: colors.orange }} accessibilityLabel={`${target} clubs`}>
          {n}
        </Txt>
        <Txt v="display" style={{ marginTop: -8 }}>padel clubs. How many can you bag?</Txt>
        <Txt v="small">Scan the QR stand at a partner club to bag it. Collect coins, finish hunts, unlock rewards.</Txt>
        <Button label="Show me how" onPress={onNext} style={{ marginTop: 8 }} />
      </View>
    </View>
  );
}

function Legend({ color, label }: { color: string; label: string }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
      <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: color }} />
      <Txt v="mono" style={{ fontSize: 11 }}>{label}</Txt>
    </View>
  );
}

/* ---------- 2. practice scan ---------- */

function Practice({ onNext }: { onNext: () => void }) {
  const reduce = useReducedMotion();
  const [phase, setPhase] = useState<"idle" | "scan" | "won">("idle");
  const laser = useSharedValue(0);
  const scan = () => {
    if (phase !== "idle") return;
    tap("medium");
    setPhase("scan");
    if (!reduce) laser.set(withRepeat(withTiming(1, { duration: 380 }), 4, true));
    setTimeout(() => {
      setPhase("won");
      tap("success");
    }, reduce ? 200 : 1500);
  };
  const beam = useAnimatedStyle(() => ({ transform: [{ translateY: laser.value * 166 }] }));
  return (
    <View style={{ flex: 1 }}>
      <View style={{ flex: 1, alignItems: "center", justifyContent: "center" }}>
        {phase === "won" ? (
          <>
            <Rays size={520} opacity={0.18} />
            <Glow size={320} opacity={0.45} />
            <Settle>
              <QuestCoin slug="first-club" size={170} />
              <Sheen size={170} delay={450} />
            </Settle>
            <Animated.View entering={rise(250)} style={{ alignItems: "center", marginTop: 20, gap: 6 }}>
              <Txt style={{ fontFamily: fonts.display, fontSize: 48, color: colors.orange }}>EASY.</Txt>
              <Txt style={{ color: colors.grey, textAlign: "center" }}>That&apos;s how you bag a club. Every club is a coin.</Txt>
            </Animated.View>
          </>
        ) : (
          <Pressable onPress={scan} accessibilityRole="button" accessibilityLabel="Scan the practice stand" style={s.stand}>
            <View style={s.qr}>
              <PracticeQr size={170} />
              {phase === "scan" ? <Animated.View style={[s.laser, beam]} /> : null}
            </View>
            <Kicker style={{ color: colors.black, marginTop: 12 }}>Scan to bag this club</Kicker>
          </Pressable>
        )}
      </View>
      {phase === "won" ? (
        <Animated.View entering={fade(400)}>
          <Button label="Next" onPress={onNext} />
        </Animated.View>
      ) : (
        <View style={{ gap: 10 }}>
          <Txt v="title" style={{ textAlign: "center" }}>Have a go</Txt>
          <Txt v="small" style={{ textAlign: "center" }}>This is a practice stand. Tap it like you&apos;d point your camera.</Txt>
          <Button label={phase === "scan" ? "Scanning…" : "Scan it"} busy={phase === "scan"} onPress={scan} />
        </View>
      )}
    </View>
  );
}

/* ---------- 3. three cards ---------- */

// One card, not three: the rest is taught in context (Sam, 6 Dec critique).
const CARDS = [
  {
    kicker: "How it works",
    title: "Bag clubs. Finish hunts. Win real things.",
    body: "Your coin turns silver, then gold as you keep coming back. Most visits wins the club's crown. Finished hunts unlock rewards, even a real metal coin.",
  },
];

function Cards({ i, setI, onNext }: { i: number; setI: (i: number) => void; onNext: () => void }) {
  const [ring, setRing] = useState(6);
  useEffect(() => {
    if (i !== 1) return;
    const t = setTimeout(() => setRing(9), 500);
    return () => clearTimeout(t);
  }, [i]);
  const c = CARDS[i]!;
  return (
    <View style={{ flex: 1 }}>
      <Animated.View key={i} entering={rise()} exiting={FadeOut.duration(120)} style={{ flex: 1, alignItems: "center", justifyContent: "center", gap: 20 }}>
        <View style={{ height: 220, alignItems: "center", justifyContent: "center" }}>
          <Glow size={300} opacity={0.3} />
          {i === 0 ? (
            <View style={{ flexDirection: "row", alignItems: "flex-end", gap: 8 }}>
              <Settle delay={100}><MetalCoin size={84} tier="bronze" initials="1" /></Settle>
              <Settle delay={140}><MetalCoin size={110} tier="silver" initials="3" /></Settle>
              <Settle delay={180}><MetalCoin size={84} tier="gold" initials="5" /></Settle>
            </View>
          ) : i === 1 ? (
            <View style={{ alignItems: "center", gap: 12 }}>
              <View style={{ width: 150, height: 150, alignItems: "center", justifyContent: "center" }}>
                <View style={{ position: "absolute" }}>
                  <Ring value={ring / 9} size={150} stroke={12} />
                </View>
                <Txt style={{ fontFamily: fonts.display, fontSize: 36, color: colors.white }}>{ring}/9</Txt>
              </View>
              <Kicker style={{ color: colors.grey }}>Complete Manchester</Kicker>
            </View>
          ) : (
            <Animated.View entering={rise(100)} style={s.ticket}>
              <View style={{ flex: 1, padding: 18, gap: 4 }}>
                <Kicker style={{ color: colors.black }}>Reward</Kicker>
                <Txt numberOfLines={1} style={{ fontFamily: fonts.display, fontSize: 34, color: colors.black }}>20% OFF</Txt>
                <Txt style={{ color: colors.black, fontSize: 13 }}>Padel kit, unlocked by a hunt</Txt>
              </View>
              <View style={s.stub}>
                <Txt style={s.stubText}>KEEP</Txt>
                <View style={s.stubDot} />
                <Txt style={s.stubText}>CODE</Txt>
              </View>
              <View style={[s.notch, { top: -12 }]} />
              <View style={[s.notch, { bottom: -12 }]} />
            </Animated.View>
          )}
        </View>
        <View style={{ gap: 8, alignSelf: "stretch" }}>
          <Kicker>{c.kicker}</Kicker>
          <Txt v="display">{c.title}</Txt>
          <Txt style={{ color: colors.grey }}>{c.body}</Txt>
        </View>
      </Animated.View>
      <View style={{ flexDirection: "row", gap: 10 }}>
        {i > 0 ? <Button kind="secondary" label="Back" onPress={() => setI(i - 1)} /> : null}
        <Button label={i < CARDS.length - 1 ? "Next" : "Got it"} style={{ flex: 1 }} onPress={() => {
          setRing(6);
          if (i < CARDS.length - 1) setI(i + 1);
          else onNext();
        }} />
      </View>
    </View>
  );
}

/* ---------- 4. location ---------- */

function LocationPrimer({ onNext }: { onNext: () => void }) {
  const [busy, setBusy] = useState(false);
  return (
    <View style={{ flex: 1 }}>
      <View style={{ flex: 1, alignItems: "center", justifyContent: "center" }}>
        <View style={{ width: 120, height: 120, alignItems: "center", justifyContent: "center" }}>
          <PulseRing size={120} />
          <PulseRing size={120} delay={600} />
          <PulseRing size={120} delay={1200} />
          <View style={s.pin} />
        </View>
      </View>
      <View style={{ gap: 10 }}>
        <Txt v="display">Find the clubs near you</Txt>
        <Txt style={{ color: colors.grey }}>
          We use your location to show your nearest hunt and to check you&apos;re really at the club when you scan. Only while you use the app.
        </Txt>
        <Button
          label="Turn on location"
          busy={busy}
          onPress={async () => {
            setBusy(true);
            await askLocation();
            setBusy(false);
            onNext();
          }}
        />
        <Button kind="ghost" label="Not now" onPress={onNext} />
      </View>
    </View>
  );
}

/* ---------- 5. keep your first coin ---------- */

function KeepCoin({ onPick }: { onPick: (to: "up" | "in" | "guest") => void }) {
  return (
    <View style={{ flex: 1 }}>
      <View style={{ flex: 1, alignItems: "center", justifyContent: "center" }}>
        <Rays size={480} opacity={0.14} />
        <Settle>
          <QuestCoin slug="first-club" size={150} />
        </Settle>
      </View>
      <Animated.View entering={rise()} style={{ gap: 10 }}>
        <Txt v="display">Keep your first coin</Txt>
        <Txt style={{ color: colors.grey }}>Make an account so every club you bag is saved, and your friends can find you.</Txt>
        <Button label="Create account" onPress={() => onPick("up")} />
        <Button kind="secondary" label="I already have an account" onPress={() => onPick("in")} />
        <Button kind="ghost" label="Look around first" onPress={() => onPick("guest")} />
      </Animated.View>
    </View>
  );
}

const s = StyleSheet.create({
  top: { position: "absolute", top: 0, left: 0, right: 0, zIndex: 2, flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingHorizontal: 20 },
  pip: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.greyDark },
  pipOn: { backgroundColor: colors.orange },
  stand: { backgroundColor: colors.white, borderRadius: radius.xl, padding: 22, alignItems: "center", shadowColor: colors.orange, shadowOpacity: 0.35, shadowRadius: 30 },
  qr: { width: 170, height: 170, overflow: "hidden" },
  laser: { position: "absolute", left: 0, right: 0, top: 0, height: 4, backgroundColor: colors.orange, shadowColor: colors.orange, shadowOpacity: 1, shadowRadius: 12 },
  ticket: { width: 300, flexDirection: "row", backgroundColor: colors.orange, borderRadius: radius.md, overflow: "hidden", transform: [{ rotate: "-4deg" }] },
  stub: { width: 54, borderLeftWidth: 2, borderStyle: "dashed", borderColor: "rgba(0,0,0,0.4)", alignItems: "center", justifyContent: "center", gap: 6 },
  stubText: { fontFamily: fonts.monoMedium, fontSize: 10, letterSpacing: 2, color: colors.black },
  stubDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.black },
  notch: { position: "absolute", right: 41, width: 24, height: 24, borderRadius: 12, backgroundColor: colors.black },
  pin: { width: 30, height: 30, borderRadius: 15, backgroundColor: colors.orange, borderWidth: 3, borderColor: colors.sand },
});
