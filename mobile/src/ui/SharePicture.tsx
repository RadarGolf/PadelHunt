import { useClubCoins } from "@/lib/club-coins";
import * as Sharing from "expo-sharing";
import { Fragment, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { BackHandler, Image, StyleSheet, useWindowDimensions, View, type HostInstance, type ImageSourcePropType, type TextStyle } from "react-native";
import Animated from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Defs, RadialGradient, Rect, Stop } from "react-native-svg";
import { captureRef } from "react-native-view-shot";
import { useAuth } from "@/lib/auth";
import { avatarUri, defaultLook, getWardrobe } from "@/lib/character";
import { getProfile, useLoad } from "@/lib/data";
import { RAISE, standing } from "@/lib/lineup";
import type { Metal } from "@/lib/questMetal";
import { clubWords, crewWords, crownWords, evenLines, levelWords, placeWords, questWords, sharedResult, type ShareWords } from "@/lib/share-words";
import { tierAt } from "@/lib/visit";
import { colors, fonts } from "@/theme";
import { Character } from "@/ui/Character";
import { MetalCoin, QuestCoin, hasCoinArt, initialsOf } from "@/ui/coin";
import { Button, ErrorNote, Loading, Txt, tap } from "@/ui/kit";
import { Grain } from "@/ui/light";
import { Settle, fade } from "@/ui/motion";
import { Wordmark } from "@/ui/Wordmark";

/** Something worth sharing, with everything the picture says about it. */
export type Moment =
  /** One club's coin. `visits` is which visit this is; `kept` means a coin from the collection, not a scan just now. */
  | { kind: "club"; club: string; slug: string; visits: number | null; clubs?: number | null; kept?: boolean }
  | { kind: "quest"; slug: string; title: string; metal?: Metal; tier?: string | null; with?: string | null; owners?: number | null }
  | { kind: "crew"; crew: string; club: string; slug: string; visits: number | null; others: { handle: string; full_path: string | null }[] }
  | { kind: "crown"; month: string; club: string; visits: number; margin: number }
  | { kind: "level"; level: number; clubs: number }
  /** Where you are in the crew table, or your crew among its rivals. */
  | { kind: "place"; place: string; of: string; line: string; sub: string | null }
  /** Your crew's result against another. */
  | { kind: "fixture"; us: string; them: string; score: [number, number]; people: Someone[] }
  /** Who won three months of crew games. The winner is first. */
  | { kind: "season"; title: string; season: string; crew: string; people: Someone[] };
/** `full` is a full address, ready to show. */
type Someone = { handle: string; me: boolean; full: string | null };

const wordsFor = (m: Moment, handle: string | null): ShareWords =>
  m.kind === "club" ? clubWords({ ...m, handle }) : m.kind === "quest" ? questWords({ ...m, handle }) : m.kind === "crew" ? crewWords(m) : m.kind === "crown" ? crownWords(m) : m.kind === "place" ? placeWords(m) : m.kind === "level" ? levelWords({ ...m, handle }) : groupWords(m);
const groupWords = (m: Extract<Moment, { kind: "fixture" | "season" }>): ShareWords =>
  m.kind === "season" ? { top: m.title, line: m.season, sub: m.crew } : { top: sharedResult(...m.score).join(" "), line: null, sub: null };

/* The pictures are drawn on a 1080 x 1920 page; `u` turns that into whatever size is on screen. */
const PAGE = { w: 1080, h: 1920 };
const RATIO = 1024 / 576;

const ART = {
  ember: [require("../../assets/share/ember-back.webp"), require("../../assets/share/ember-front.webp")],
  gold: [require("../../assets/share/gold-back.webp"), require("../../assets/share/gold-front.webp")],
  level: [require("../../assets/share/level-back.webp"), require("../../assets/share/level-front.webp")],
} as const;
const CROWN = require("../../assets/share/crown.webp");
const DIGITS: ImageSourcePropType[] = [
  require("../../assets/share/digit-0.webp"),
  require("../../assets/share/digit-1.webp"),
  require("../../assets/share/digit-2.webp"),
  require("../../assets/share/digit-3.webp"),
  require("../../assets/share/digit-4.webp"),
  require("../../assets/share/digit-5.webp"),
  require("../../assets/share/digit-6.webp"),
  require("../../assets/share/digit-7.webp"),
  require("../../assets/share/digit-8.webp"),
  require("../../assets/share/digit-9.webp"),
];
/** How wide each digit is for its height. */
const WIDE = [1.052, 0.895, 1.058, 1.059, 1.166, 1.048, 1.059, 1.077, 1.059, 1.045];

/** A crew on the page: everyone's height, how far apart they stand, the front row's middle, and the coin beside you. */
const CREW: Record<number, { h: number; step: number; mid: number; coin: [number, number]; lift?: number }> = {
  2: { h: 1500, step: 330, mid: 400, coin: [890, 300] },
  3: { h: 1300, step: 262, mid: 428, coin: [940, 236] },
  4: { h: 1090, step: 198, mid: 446, coin: [962, 196] },
  5: { h: 1120, step: 250, mid: 440, coin: [936, 236] },
  6: { h: 1090, step: 226, mid: 490, coin: [944, 214] },
  7: { h: 1020, step: 198, mid: 442, coin: [956, 200] },
  8: { h: 950, step: 180, mid: 512, coin: [976, 176] },
};

type Other = { handle: string; full_path: string | null; uri?: string; me?: boolean };

/** Michroma is very wide: about a letter's height for each letter. */
const winSize = (text: string, most: number) => Math.min(most, 940 / (Math.max(1, text.length) * 0.975));

type Me = { wardrobe: Awaited<ReturnType<typeof getWardrobe>>; handle: string | null };

/**
 * The 9:16 picture. It's the same on every phone: nothing in it follows the screen or the phone's text size.
 * `onReady` fires once every hunter and picture in it has loaded, so nobody shares a half-drawn one.
 */
function Picture({ m, me, w, onReady }: { m: Moment; me: Me; w: number; onReady: () => void }) {
  const u = w / PAGE.w;
  const words = wordsFor(m, me.handle);
  const look = useMemo(() => {
    const mine = defaultLook(me.wardrobe);
    return mine && { ...mine, expression: "neutral" as const };
  }, [me.wardrobe]);
  const [back, front] = ART[m.kind === "crown" ? "gold" : m.kind === "level" ? "level" : "ember"];
  const digits = m.kind === "level" ? String(m.level).split("").map(Number) : [];
  const others: Other[] = m.kind === "crew" ? m.others.slice(0, 7) : m.kind === "fixture" || m.kind === "season" ? m.people.slice(0, 4).map((p) => ({ handle: p.handle, full_path: p.full, uri: p.full ?? undefined, me: p.me })) : [];
  const group = m.kind === "fixture" || m.kind === "season";

  const own = useClubCoins(m.kind === "club" || m.kind === "crew" ? m.slug : null);
  const [loaded, setLoaded] = useState<string[]>([]);
  // In a group you're drawn from your saved picture like everyone else, so the row matches.
  const need = 2 + (look && !group ? 1 : 0) + others.filter((o) => o.full_path).length + digits.length + (m.kind === "crown" || (m.kind === "quest" && hasCoinArt(m.slug)) || own ? 1 : 0);
  const [gone, setGone] = useState<string[]>([]);
  const done = (key: string) => setLoaded((l) => (l.includes(key) ? l : [...l, key]));
  const all = loaded.length >= need;
  useEffect(() => {
    if (all) onReady();
  }, [all, onReady]);
  const watch = (key: string) => ({ onLoad: () => done(key), onError: () => done(key), fadeDuration: 0, alt: "" });

  const box = (left: number, top: number, width: number, height: number, zIndex = 0) => ({ position: "absolute" as const, left: left * u, top: top * u, width: width * u, height: height * u, zIndex });
  /** A hunter whose picture is `h` tall, standing with their middle at `cx`. */
  const hunter = (cx: number, top: number, h: number, z: number, who: Other | null) => {
    const at = box(cx - h / RATIO / 2, top, h / RATIO, h, z);
    if (!who && look)
      return (
        <View key="me" style={at}>
          <Character wardrobe={me.wardrobe} look={look} width={(h / RATIO) * u} still onReady={() => done("me")} />
        </View>
      );
    if (who?.full_path && !gone.includes(who.handle))
      return (
        <Image
          key={who.handle}
          source={{ uri: who.uri ?? avatarUri(who.full_path) }}
          style={at}
          resizeMode="contain"
          fadeDuration={0}
          alt=""
          onLoad={() => done(who.handle)}
          onError={() => {
            setGone((g) => [...g, who.handle]);
            done(who.handle);
          }}
        />
      );
    // No character yet: their initial, where their face would be.
    const face = h * 0.18;
    return (
      <View key={who?.handle ?? "me"} style={[box(cx - face / 2, top + h * 0.1, face, face, z), { borderRadius: face * u, backgroundColor: "#5A2410", alignItems: "center", justifyContent: "center" }]}>
        <Txt allowFontScaling={false} style={{ fontFamily: fonts.display, fontSize: face * 0.48 * u, lineHeight: face * 0.62 * u }}>{(who?.handle ?? me.handle ?? "?").slice(0, 1).toUpperCase()}</Txt>
      </View>
    );
  };

  let people: ReactNode;
  let coin: { x: number; y: number; w: number } | null = null;
  let topAt = 285;
  if (m.kind === "crew" && others.length) {
    const c = CREW[others.length + 1]!;
    const spots = standing(others.length + 1);
    const two = spots.some((s) => s.back);
    topAt = two ? 262 : 300;
    // The front row's faces start just under the title; a back row takes that place and the front moves down.
    const base = (two ? 455 : 500) - c.h * 0.085;
    const row = spots.filter((s) => !s.back).length;
    // You're at the front, on the right, beside the coin. Friends fill the rest in the order they arrived.
    people = spots.map((s, i) => {
      const who = i === row - 1 ? null : others[i < row ? i : i - 1]!;
      return hunter(c.mid + s.at * c.step, base + (two && !s.back ? c.h * RAISE : 0), c.h, (s.back ? 2 : 4) + (who ? 0 : 1), who);
    });
    coin = { x: c.coin[0], y: base + (two ? c.h * RAISE : 0) + c.h * 0.17, w: c.coin[1] };
  } else if (m.kind === "fixture" || m.kind === "season") {
    // Side by side and all one size. The winner of a season stands in the middle.
    const n = Math.max(1, others.length);
    const h = [0, 1040, 1000, 960, 860][n]!;
    const step = Math.min(h * 0.31, 700 / Math.max(1, n - 1));
    const row = m.kind === "season" && n > 2 ? [others[1]!, others[0]!, ...others.slice(2)] : others;
    people = row.map((o, i) => hunter(556 + (i - (n - 1) / 2) * step, m.kind === "fixture" ? 440 : 420, h, 3 + (o.me ? 1 : 0), o));
  } else if (m.kind === "crown" || m.kind === "place") people = m.kind === "place" ? hunter(540, 470, 1500, 5, null) : hunter(540, 503, 1557, 5, null);
  else if (m.kind === "level") people = hunter(digits.length > 1 ? 540 : 596, 501, 1580, 5, null);
  else {
    people = hunter(400, 320, 1708, 5, null);
    coin = { x: 820, y: 672, w: 350 };
  }

  const long = words.name ? evenLines(words.name) : [];
  const widest = Math.max(1, ...long.map((l) => l.length));
  const nameSize = long.length > 1 ? Math.min(84, 960 / (widest * 0.5)) : Math.min(124, 960 / (widest * 0.52));
  const wide = digits.reduce((n, d) => n + WIDE[d]!, 0) + (digits.length - 1) * 0.06;
  const numberH = Math.min(590, 900 / Math.max(wide, 1));

  const win = (text: string, top: number, most: number, zIndex: number, colour = "#FFF6EC") => {
    const size = winSize(text, most);
    // The last letter's spacing would push the word off centre.
    const style: TextStyle = { fontSize: size * u, lineHeight: size * 1.3 * u, letterSpacing: -0.068 * size * u, color: colour, textAlign: "center" };
    return (
      <View style={[box(0, top - size * 0.15, PAGE.w - size * 0.068, size * 1.3, zIndex)]}>
        <Txt v="win" allowFontScaling={false} numberOfLines={1} style={style}>
          {text}
        </Txt>
      </View>
    );
  };

  return (
    <View style={{ width: w, height: (w * PAGE.h) / PAGE.w, overflow: "hidden", backgroundColor: colors.black }}>
      <Image source={back} style={box(0, 0, PAGE.w, PAGE.h)} {...watch("back")} />
      {m.kind === "crown" ? null : m.kind === "fixture" ? sharedResult(...m.score).map((l, i) => <Fragment key={l}>{win(l, 226 + i * 132, 118, 1)}</Fragment>) : words.top ? win(words.top, topAt, m.kind === "place" ? 230 : 162, 1) : null}
      {digits.length ? (
        <View style={[box(0, 300, PAGE.w, numberH, 1), { flexDirection: "row", justifyContent: "center", gap: numberH * 0.06 * u }]}>
          {digits.map((d, i) => (
            <Image key={i} source={DIGITS[d]!} style={{ width: numberH * WIDE[d]! * u, height: numberH * u }} {...watch(`digit${i}`)} />
          ))}
        </View>
      ) : null}
      {coin ? <Glow u={u} {...coin} /> : null}
      {people}
      {m.kind === "crown" ? <Image source={CROWN} style={box(280, 250, 520, 386, 6)} {...watch("crown")} /> : null}
      <Image source={front} style={box(0, 0, PAGE.w, PAGE.h, 7)} {...watch("front")} />
      {coin ? (
        <View style={[box(coin.x - coin.w / 2, coin.y - coin.w / 2, coin.w, coin.w, 8), { transform: [{ rotate: "-7deg" }] }]}>
          {m.kind === "quest" ? (
            // Drawn at double size, so it uses the sharpest version of the coin.
            <View style={{ position: "absolute", left: (-coin.w / 2) * u, top: (-coin.w / 2) * u, transform: [{ scale: 0.5 }] }}>
              <QuestCoin slug={m.slug} metal={m.metal} size={coin.w * 2 * u} label="✓" onReady={() => done("coin")} />
            </View>
          ) : m.kind === "club" || m.kind === "crew" ? (
            <MetalCoin size={coin.w * u} tier={tierAt(m.visits ?? 1)} initials={initialsOf(m.club)} club={m.slug} onReady={() => done("coin")} />
          ) : null}
        </View>
      ) : null}
      {m.kind === "crown" ? win(words.top, 1180, 120, 9) : null}
      {words.under ? win(words.under, m.kind === "crown" ? 1304 : 1298, m.kind === "crown" ? 120 : 130, 9, colors.white) : null}
      {long.length ? (
        <View style={[box(50, 1130, PAGE.w - 100, 312, 9), { justifyContent: "flex-end" }]}>
          {long.map((l) => (
            <Txt key={l} allowFontScaling={false} numberOfLines={1} style={{ fontFamily: fonts.bodyBold, fontSize: nameSize * u, lineHeight: nameSize * 1.14 * u, letterSpacing: -0.042 * nameSize * u, textAlign: "center" }}>
              {l}
            </Txt>
          ))}
        </View>
      ) : null}
      {m.kind === "fixture" ? (
        <View style={[box(70, 1290, PAGE.w - 140, 320, 9), { flexDirection: "row", alignItems: "flex-start" }]}>
          {([[m.score[0], m.us, colors.white], null, [m.score[1], m.them, colors.sand]] as const).map((side, i) =>
            side ? (
              <View key={i} style={{ flex: 1, alignItems: "center" }}>
                <Txt allowFontScaling={false} style={{ fontFamily: fonts.display, fontSize: 210 * u, lineHeight: 220 * u, letterSpacing: -8 * u, color: side[2] }}>
                  {side[0]}
                </Txt>
                <Txt allowFontScaling={false} numberOfLines={2} style={{ fontFamily: fonts.bodySemi, fontSize: 42 * u, lineHeight: 50 * u, textAlign: "center" }}>
                  {side[1]}
                </Txt>
              </View>
            ) : (
              <Txt key={i} allowFontScaling={false} style={{ width: 90 * u, textAlign: "center", fontSize: 48 * u, lineHeight: 60 * u, marginTop: 88 * u, color: colors.sand }}>
                to
              </Txt>
            ),
          )}
        </View>
      ) : null}
      <View style={[box(60, 1468, PAGE.w - 120, 150, 9), { alignItems: "center" }]}>
        {words.line ? (
          <Txt allowFontScaling={false} numberOfLines={1} adjustsFontSizeToFit style={{ fontFamily: fonts.bodySemi, fontSize: Math.min(54, 1800 / words.line.length) * u, lineHeight: 72 * u, letterSpacing: -u }}>
            {words.line}
          </Txt>
        ) : null}
        {words.sub ? (
          <Txt allowFontScaling={false} numberOfLines={1} adjustsFontSizeToFit style={{ fontFamily: fonts.bodyMedium, fontSize: Math.min(42, 1800 / words.sub.length) * u, lineHeight: 58 * u, color: m.kind === "crown" ? "#FCE7B8" : "#FBDCC4" }}>
            {words.sub}
          </Txt>
        ) : null}
      </View>
      <View style={[box(0, 1662, PAGE.w, 32, 9), { alignItems: "center" }]}>
        <Wordmark width={384 * u} />
      </View>
      <Grain opacity={0.05} style={{ zIndex: 10 }} />
    </View>
  );
}

/** Warm light behind the coin. */
function Glow({ x, y, w, u }: { x: number; y: number; w: number; u: number }) {
  const r = w * 1.05;
  return (
    <Svg width={r * 2 * u} height={r * 2 * u} viewBox="0 0 100 100" style={{ position: "absolute", left: (x - r) * u, top: (y - r) * u, zIndex: 1 }}>
      <Defs>
        <RadialGradient id="share-glow" cx="50%" cy="50%" r="50%">
          <Stop offset="0" stopColor="#FFE3B0" stopOpacity={0.8} />
          <Stop offset="0.52" stopColor="#FF9A3A" stopOpacity={0.46} />
          <Stop offset="1" stopColor="#FF9A3A" stopOpacity={0} />
        </RadialGradient>
      </Defs>
      <Rect width={100} height={100} fill="url(#share-glow)" />
    </Svg>
  );
}

/** Long enough for a slow signal. After this the picture can be shared as it stands. */
const WAIT = 9000;

/** The picture, full screen, with one button that opens the phone's share menu. Put it last on the screen it covers. */
export function SharePreview({ moment, onClose }: { moment: Moment; onClose: () => void }) {
  const insets = useSafeAreaInsets();
  const { width: W, height: H } = useWindowDimensions();
  const { session } = useAuth();
  const uid = session?.user.id;
  const me = useLoad(async () => {
    if (!uid) throw new Error("Sign in to share this.");
    const [wardrobe, profile] = await Promise.all([getWardrobe(uid), getProfile(uid).catch(() => null)]);
    return { wardrobe, handle: profile?.handle ?? null };
  }, [uid]);
  const shot = useRef<HostInstance>(null);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const onReady = useCallback(() => setReady(true), []);
  const has = !!me.data;
  useEffect(() => {
    if (!has) return;
    const t = setTimeout(() => setReady(true), WAIT);
    return () => clearTimeout(t);
  }, [has]);
  useEffect(() => {
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      onClose();
      return true;
    });
    return () => sub.remove();
  }, [onClose]);

  const foot = insets.bottom + 24 + 56 * 2 + 10;
  const room = H - insets.top - 20 - foot - 24;
  const h = Math.min(room, ((W - 56) * 16) / 9);
  const w = Math.floor((h * 9) / 16);

  const send = async () => {
    setBusy(true);
    setNote(null);
    try {
      const uri = await captureRef(shot, { format: "png", width: PAGE.w, height: PAGE.h });
      if (!(await Sharing.isAvailableAsync())) throw new Error("Sharing isn't available on this phone.");
      await Sharing.shareAsync(uri, { mimeType: "image/png", dialogTitle: "Share your picture", UTI: "public.png" });
      tap("success");
    } catch (e) {
      setNote(e instanceof Error ? e.message : "Couldn't make the picture. Try again.");
    } finally {
      setBusy(false);
    }
  };

  const words = wordsFor(moment, me.data?.handle ?? null);
  const says = [moment.kind === "level" ? `Level ${moment.level}` : null, words.top, words.under, words.name, words.line, words.sub].filter(Boolean).join(", ");
  return (
    <Animated.View entering={fade(0, 260)} style={[StyleSheet.absoluteFill, { backgroundColor: colors.black, zIndex: 50 }]} accessibilityViewIsModal>
      <View style={{ position: "absolute", left: 0, right: 0, top: insets.top + 20, height: room, alignItems: "center", justifyContent: "center" }}>
        {me.data ? (
          <Settle>
            <View style={{ borderRadius: 30, overflow: "hidden" }} accessible accessibilityRole="image" accessibilityLabel={`Your picture. ${says}`}>
              <View ref={shot} collapsable={false}>
                <Picture m={moment} me={me.data} w={w} onReady={onReady} />
              </View>
            </View>
          </Settle>
        ) : me.error ? (
          <ErrorNote message={me.error} onRetry={me.reload} />
        ) : (
          <Loading />
        )}
      </View>
      <View style={{ position: "absolute", left: 18, right: 18, bottom: insets.bottom + 24, gap: 10 }}>
        {note ? (
          <Txt accessibilityRole="alert" style={{ textAlign: "center" }}>
            {note}
          </Txt>
        ) : null}
        <Button label="Share picture" busy={busy || (has && !ready)} disabled={!has} onPress={send} accessibilityHint="Opens your phone's share menu, with Instagram Stories in it" />
        <Button kind="secondary" label="Back" onPress={onClose} />
      </View>
    </Animated.View>
  );
}
