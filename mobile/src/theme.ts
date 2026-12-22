/**
 * PadelHunt brand tokens (design overhaul, Sam 21 Dec 2026).
 * Orange is light, not paint: one lit thing per screen. Three warm darks separate surfaces, so
 * nothing needs an outline. Main buttons are white.
 */
export const colors = {
  black: "#050404",
  orange: "#E85002",
  orangeHot: "#F16001",
  red: "#C10801",
  sand: "#D9C3AB",
  white: "#F9F9F9",
  grey: "#B3ABA6", // secondary text (AA on black)
  greyDim: "#646464", // decoration only, fails AA as body text
  greyDark: "#3A3431",
  panel: "#110E0D",
  panel2: "#1C1817",
  line: "rgba(249,249,249,0.08)",
  bronze: "#C98B5A",
  silver: "#C9CDD2",
  gold: "#F2C14E",
  success: "#5BD38A",
  /** A Club Card, one step warmer than the page behind it. */
  card: "#191413",
  /** What a club's photo fades into, and the page under it. */
  club: "#1B0F0A",
};

export const gradient = [colors.red, colors.orangeHot] as const;
export const brandGradient = [colors.sand, colors.orangeHot, colors.red, colors.black] as const;

/** "Logo match" lettering: Hanken Grotesk everywhere, Michroma (the logo's own shape) for wins and passes only. */
export const fonts = {
  display: "HankenGrotesk_600SemiBold",
  body: "HankenGrotesk_400Regular",
  bodyMedium: "HankenGrotesk_500Medium",
  bodySemi: "HankenGrotesk_600SemiBold",
  bodyBold: "HankenGrotesk_700Bold",
  heavy: "HankenGrotesk_800ExtraBold",
  win: "Michroma_400Regular",
  /** Ticking clocks and codes only, so digits don't jump about. */
  mono: "DMMono_400Regular",
  monoMedium: "DMMono_500Medium",
};

export const radius = { sm: 12, md: 18, lg: 26, xl: 34, pill: 999 };

export const tierColor = (tier: string | null | undefined) =>
  tier === "gold" ? colors.gold : tier === "silver" ? colors.silver : tier === "bronze" ? colors.bronze : colors.greyDim;

/** Room to leave at the bottom of tab screens for the floating tab bar (plus the safe area). */
export const TAB_SPACE = 96;
