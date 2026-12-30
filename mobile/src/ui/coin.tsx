import { router } from "expo-router";
import { useRef, useState, type ComponentRef } from "react";
import { Image, PixelRatio, Pressable, Text, View } from "react-native";
import { clubCoinUri, useClubCoins } from "@/lib/club-coins";
import { env } from "@/lib/env";
import { type Metal } from "@/lib/questMetal";
import { colors, fonts } from "@/theme";
import { measureOnScreen } from "@/ui/grow";
import { GOLD_ONLY_COINS, PLACE_COINS } from "@/ui/placeCoins";
import { QUEST_COINS, QUEST_COINS_FULL } from "@/ui/questCoins";

export { questMetal } from "@/lib/questMetal";

type Tier = "bronze" | "silver" | "gold" | null | undefined;

/**
 * City quests ("hunt-city-x") have their own coin in bronze, silver and gold. There are hundreds of them,
 * so they live on the website, not in the app, and the phone keeps each one after its first load.
 * Country quests ("hunt-england") work the same way. A place in GOLD_ONLY_COINS shows gold at every step.
 */
const placeOf = (slug: string) => {
  const place = slug.startsWith("hunt-") ? slug.slice(5) : "";
  return PLACE_COINS.has(place) || GOLD_ONLY_COINS.has(place) ? place : null;
};
function placeCoinUri(place: string, metal: Metal, size: number) {
  const need = size * PixelRatio.get();
  const px = need <= 256 ? 256 : need <= 384 ? 384 : 768;
  const m = GOLD_ONLY_COINS.has(place) ? "gold" : metal;
  return `${env.siteUrl}/coins/places/${place}-${m}-${px}.webp?v=2`; // bump v when the renders change: phones keep each coin
}

/* Blender renders from the badges thread (circle set, 128 pt box with @2x/@3x picked automatically). */
const IMG = {
  glassTicks: require("../../assets/coins/coin-circle-glass-blank.webp"),
  glassPlain: require("../../assets/coins/coin-circle-glass-plain.webp"),
  glassLocked: require("../../assets/coins/coin-circle-glass-locked-blank.webp"),
  bronze: require("../../assets/coins/coin-circle-bronze-blank.webp"),
  silver: require("../../assets/coins/coin-circle-silver-blank.webp"),
  gold: require("../../assets/coins/coin-circle-gold-blank.webp"),
  metalLocked: require("../../assets/coins/coin-circle-metal-locked-blank.webp"),
};

/** Engraving colours: dark ink with a light lower edge, so text reads as stamped into the metal. */
const ENGRAVE: Record<string, [string, string]> = {
  bronze: ["#4A2108", "#F3C49A"],
  silver: ["#2C2F33", "#FFFFFF"],
  gold: ["#4A3003", "#FFF0B8"],
  none: ["#1E1E1E", "#6A6A6A"],
};

const box = (size: number) => ({
  width: size,
  height: size,
  alignItems: "center" as const,
  justifyContent: "center" as const,
});

/**
 * Quest coin: smoky glass with an orange neon rim; the centre holds a number or short label.
 * Sam's rule: the tick ring is faint and used sparingly (ticks off by default).
 */
export function GlassCoin({
  size = 96,
  label,
  locked,
  ticks = false,
}: {
  size?: number;
  label?: string;
  locked?: boolean;
  ticks?: boolean;
  glow?: boolean;
}) {
  return (
    <View style={box(size)} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Image
        alt=""
        source={locked ? IMG.glassLocked : ticks ? IMG.glassTicks : IMG.glassPlain}
        style={{ position: "absolute", width: size, height: size }}
        resizeMode="contain"
      />
      {label ? (
        <Text
          numberOfLines={1}
          adjustsFontSizeToFit
          style={{
            fontFamily: fonts.heavy,
            fontSize: size * (label.length > 2 ? 0.2 : 0.3),
            color: locked ? colors.grey : colors.orangeHot,
            maxWidth: size * 0.56,
            textShadowColor: locked ? "transparent" : colors.orange,
            textShadowRadius: size / 10,
          }}
        >
          {label}
        </Text>
      ) : null}
    </View>
  );
}

/** What the full-screen coin viewer shows under the coin. */
export type CoinView = { title: string; sub?: string | null; status?: string | null };

/** Opens the full-screen coin viewer for a quest coin. It grows from `from`, where the coin sits on screen. */
export function openCoin(
  slug: string,
  view: CoinView,
  locked?: boolean,
  from?: { x: number; y: number; w: number } | null,
  metal?: Metal,
) {
  router.push({
    pathname: "/coin",
    params: {
      slug,
      title: view.title,
      sub: view.sub ?? "",
      status: view.status ?? "",
      locked: locked ? "1" : "",
      from: from ? [from.x, from.y, from.w].map(Math.round).join() : "",
      metal: metal ?? "",
    },
  });
}

/** Big views use the 768 px renders so the coin stays sharp on 3x screens; small ones use the 128 pt set. */
export const BIG_COIN = 120;
export const hasCoinArt = (slug: string | null | undefined) =>
  !!slug && (!!QUEST_COINS[slug] || !!placeOf(slug));

/**
 * A quest's own metal coin (by quest slug), dimmed until the player has started it.
 * Quests without their own coin fall back to the glass coin with a number or label in the centre.
 * Pass `view` to make the coin tappable: it opens full screen.
 */
export function QuestCoin({
  slug,
  size = 56,
  locked,
  label,
  view,
  metal,
  onReady,
}: {
  slug: string;
  size?: number;
  locked?: boolean;
  label?: string;
  view?: CoinView;
  /** For city quests: which metal to show (see questMetal). Bronze when left out. */
  metal?: Metal;
  /** The coin's picture has arrived, or can't. Coins without one never call it. */
  onReady?: () => void;
}) {
  const spot = useRef<ComponentRef<typeof View>>(null);
  const place = placeOf(slug);
  const art = (size >= BIG_COIN ? QUEST_COINS_FULL[slug] : undefined) ?? QUEST_COINS[slug];
  if (!art && !place) return <GlassCoin size={size} locked={locked} label={label} />;
  const img = place ? (
    <View style={{ width: size, height: size, opacity: locked ? 0.35 : 1 }}>
      {/* The medium size loads first for big views, so a coin growing out of a list is never blank. */}
      {size * PixelRatio.get() > 384 ? (
        <Image
          alt=""
          source={{ uri: placeCoinUri(place, metal ?? "bronze", 128), cache: "force-cache" }}
          style={{ position: "absolute", width: size, height: size }}
          resizeMode="contain"
          fadeDuration={0}
        />
      ) : null}
      <Image
        alt=""
        source={{ uri: placeCoinUri(place, metal ?? "bronze", size), cache: "force-cache" }}
        onLoad={onReady}
        onError={onReady}
        style={{ width: size, height: size }}
        resizeMode="contain"
        fadeDuration={0}
      />
    </View>
  ) : (
    <View style={{ width: size, height: size, opacity: locked ? 0.35 : 1 }}>
      {/* The small render is already in memory, so a coin growing out of a shelf is never blank while the big one loads. */}
      {art !== QUEST_COINS[slug] ? (
        <Image
          alt=""
          source={QUEST_COINS[slug]}
          style={{ position: "absolute", width: size, height: size }}
          resizeMode="contain"
          fadeDuration={0}
        />
      ) : null}
      <Image
        alt=""
        source={art}
        onLoad={onReady}
        onError={onReady}
        style={{ width: size, height: size }}
        resizeMode="contain"
        fadeDuration={0}
      />
    </View>
  );
  if (view) {
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`View the ${view.title} Coin`}
        hitSlop={6}
        onPress={() => measureOnScreen(spot, (at) => openCoin(slug, view, locked, at, metal))}
        style={({ pressed }) => [box(size), { transform: [{ scale: pressed ? 0.96 : 1 }] }]}
      >
        <View ref={spot} collapsable={false}>
          {img}
        </View>
      </Pressable>
    );
  }
  return (
    <View style={box(size)} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {img}
    </View>
  );
}

/** Club coin pictures this phone has already shown, so they appear at once next time. */
const shown = new Set<string>();

/**
 * Club coin: bronze, silver or gold metal (dark when not bagged). A club that has uploaded its logo has it
 * struck into its own coins: pass its slug as `club`. The rest have their initials stamped in, and so does
 * every club until its picture has loaded.
 */
export function MetalCoin({
  size = 72,
  tier,
  initials,
  blur,
  club,
  onReady,
}: {
  size?: number;
  tier: Tier;
  initials?: string;
  blur?: number;
  club?: string | null;
  /** The club's own coin has arrived, or can't. Clubs without one never call it. */
  onReady?: () => void;
}) {
  const folder = useClubCoins(club);
  const [, setSeen] = useState(0);
  if (folder && !blur) {
    const need = size * PixelRatio.get();
    const metal = tier ?? "locked";
    const uri = clubCoinUri(folder, metal, need <= 256 ? 256 : need <= 384 ? 384 : 768);
    // While the sharp one loads, a smaller one from the last screen beats going back to initials.
    const under = shown.has(uri) ? null : ([384, 256] as const).map((px) => clubCoinUri(folder, metal, px)).find((u) => shown.has(u));
    return (
      <View style={box(size)} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        {under ? (
          <Image alt="" source={{ uri: under, cache: "force-cache" }} style={{ position: "absolute", width: size, height: size }} resizeMode="contain" fadeDuration={0} />
        ) : shown.has(uri) ? null : (
          <View style={{ position: "absolute" }}>
            <StampedCoin size={size} tier={tier} initials={initials} />
          </View>
        )}
        <Image
          key={uri}
          alt=""
          source={{ uri, cache: "force-cache" }}
          style={{ width: size, height: size }}
          resizeMode="contain"
          fadeDuration={0}
          onLoad={() => {
            if (!shown.has(uri)) {
              shown.add(uri);
              setSeen((n) => n + 1);
            }
            onReady?.();
          }}
          onError={onReady}
        />
      </View>
    );
  }
  return <StampedCoin size={size} tier={tier} initials={initials} blur={blur} />;
}

function StampedCoin({ size, tier, initials, blur }: { size: number; tier: Tier; initials?: string; blur?: number }) {
  const [ink, light] = ENGRAVE[tier ?? "none"]!;
  return (
    <View style={box(size)} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Image
        alt=""
        source={tier ? IMG[tier] : IMG.metalLocked}
        style={{ position: "absolute", width: size, height: size }}
        resizeMode="contain"
        blurRadius={blur}
      />
      {initials && !blur ? (
        <Text
          allowFontScaling={false}
          style={{
            fontFamily: fonts.win,
            fontSize: size * (initials.length > 2 ? 0.17 : 0.26),
            letterSpacing: -size * 0.016,
            color: ink,
            opacity: 0.85,
            textShadowColor: light,
            textShadowOffset: { width: 0, height: Math.max(1, size / 90) },
            textShadowRadius: 0.5,
          }}
        >
          {initials}
        </Text>
      ) : null}
    </View>
  );
}

/** Two letters for a coin: "Canal Street Padel" is CS, and a one-word club takes the P of Padel, so Ironworks Padel is IP. */
export const initialsOf = (name: string) => {
  const own = name
    .replace(/\b(padel|club|the|centre|center|and|&)\b/gi, "")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join("");
  return own.length > 1 ? own : own && /padel/i.test(name) ? `${own}P` : name.slice(0, 2).toUpperCase();
};
