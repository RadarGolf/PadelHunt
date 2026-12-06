/** PadelHunt brand tokens (brand direction v0.4). Black-first, orange accent, black text on orange. */
export const colors = {
  black: "#000000",
  orange: "#E85002",
  orangeHot: "#F16001",
  red: "#C10801",
  sand: "#D9C3AB",
  white: "#F9F9F9",
  grey: "#A7A7A7", // secondary text (AA on black)
  greyDim: "#646464", // decoration only, fails AA as body text
  greyDark: "#333333",
  panel: "#0E0E0E",
  panel2: "#161616",
  line: "rgba(249,249,249,0.08)",
  bronze: "#C98B5A",
  silver: "#C9CDD2",
  gold: "#F2C14E",
  success: "#5BD38A",
};

export const gradient = [colors.red, colors.orangeHot] as const;
export const brandGradient = [colors.sand, colors.orangeHot, colors.red, colors.black] as const;

export const fonts = {
  display: "BowlbyOne_400Regular",
  body: "FamiljenGrotesk_400Regular",
  bodyMedium: "FamiljenGrotesk_500Medium",
  bodySemi: "FamiljenGrotesk_600SemiBold",
  bodyBold: "FamiljenGrotesk_700Bold",
  mono: "DMMono_400Regular",
  monoMedium: "DMMono_500Medium",
};

export const radius = { sm: 10, md: 16, lg: 22, xl: 28, pill: 999 };

export const tierColor = (tier: string | null | undefined) =>
  tier === "gold" ? colors.gold : tier === "silver" ? colors.silver : tier === "bronze" ? colors.bronze : colors.greyDim;

/** Room to leave at the bottom of tab screens for the floating tab bar (plus the safe area). */
export const TAB_SPACE = 96;
