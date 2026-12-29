/** The colours behind a Crew: its page and its cards. Unlocked by Crew Level. */
export const BANNERS: Record<string, [string, string, string]> = {
  ember: ["#F16001", "#B01C02", "#3A0A03"],
  ocean: ["#1AA6D6", "#0B4F8C", "#04182E"],
  forest: ["#3DB26B", "#0F5C3A", "#04200F"],
  berry: ["#E0457F", "#8A1450", "#2C0418"],
  sand: ["#E8CDAA", "#97704A", "#2E1F12"],
  night: ["#6F7BFF", "#2A2C86", "#0B0B2C"],
  gold: ["#FFE6A6", "#C98B25", "#4A2C06"],
};
export const bannerOf = (b: string | null | undefined) => BANNERS[b ?? "ember"] ?? BANNERS.ember!;
