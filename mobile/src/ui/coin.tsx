import { Image, Text, View } from "react-native";
import { colors, fonts } from "@/theme";
import { QUEST_COINS } from "@/ui/questCoins";

type Tier = "bronze" | "silver" | "gold" | null | undefined;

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
  bronze: ["#5A2E10", "#F3C49A"],
  silver: ["#4A4F55", "#FFFFFF"],
  gold: ["#6E4A00", "#FFF0B8"],
  none: ["#1E1E1E", "#6A6A6A"],
};

const box = (size: number) => ({ width: size, height: size, alignItems: "center" as const, justifyContent: "center" as const });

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
            fontFamily: fonts.display,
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

/**
 * A quest's own metal coin (by quest slug), dimmed until the player has started it.
 * Quests without their own coin fall back to the glass coin with a number or label in the centre.
 */
export function QuestCoin({
  slug,
  size = 56,
  locked,
  label,
}: {
  slug: string;
  size?: number;
  locked?: boolean;
  label?: string;
}) {
  const art = QUEST_COINS[slug];
  if (!art) return <GlassCoin size={size} locked={locked} label={label} />;
  return (
    <View style={box(size)} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Image alt="" source={art} style={{ width: size, height: size, opacity: locked ? 0.35 : 1 }} resizeMode="contain" />
    </View>
  );
}

/** Club coin: bronze, silver or gold metal with the club's initials stamped in (grey when not bagged). */
export function MetalCoin({ size = 72, tier, initials, blur }: { size?: number; tier: Tier; initials?: string; blur?: number }) {
  const [ink, light] = ENGRAVE[tier ?? "none"]!;
  return (
    <View style={box(size)} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Image alt="" source={tier ? IMG[tier] : IMG.metalLocked} style={{ position: "absolute", width: size, height: size }} resizeMode="contain" blurRadius={blur} />
      {initials && !blur ? (
        <Text
          style={{
            fontFamily: fonts.display,
            fontSize: size * 0.24,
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

export const initialsOf = (name: string) =>
  name
    .replace(/\b(padel|club|the|centre|center|and|&)\b/gi, "")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join("") || name.slice(0, 2).toUpperCase();
