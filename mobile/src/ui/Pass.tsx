import { StyleSheet, useWindowDimensions, View } from "react-native";
import { colors, fonts, radius } from "@/theme";
import { Txt } from "./kit";
import { Grain } from "./light";
import { Sweep, useClock } from "./PerkPass";
import { LockIcon } from "./icons";
import { noWidow } from "./quest";

export const PASS_H = 430;
/** How much of a pass shows above the one in front of it: its club and its note. */
export const PASS_TOP = 76;

/** Perks take turns in orange and sand; a Crown prize is always gold. */
export const passColour = (kind: "perk" | "crown", i: number) => (kind === "crown" ? colors.gold : i % 2 ? colors.sand : colors.orangeHot);

/** Michroma is very wide, so the size follows the longest word, then steps down for long titles. */
export function passSize(title: string, width: number) {
  const longest = Math.max(...title.trim().split(/\s+/).map((w) => w.length), 4);
  const cap = title.length > 48 ? 22 : title.length > 28 ? 30 : 44;
  return Math.floor(Math.min(cap, width / (longest * 0.88)));
}

function Clock() {
  return <Txt style={{ fontFamily: fonts.monoMedium, fontSize: 20, color: colors.black }}>{useClock()}</Txt>;
}

/**
 * One pass, as big as a hand of cards: what you get in the logo's lettering, whose it is, and a ticking
 * clock with a moving light so staff can tell it's live. Not live yet: the same shape, dark, saying how
 * to switch it on.
 */
export function Pass({
  title,
  details,
  club,
  note,
  colour,
  locked,
  moving,
}: {
  title: string;
  details?: string | null;
  club: string;
  note: string;
  colour: string;
  /** Why it isn't live. Leave out for a live pass. */
  locked?: string;
  /** Runs the light across it. Only the pass being shown should move. */
  moving?: boolean;
}) {
  const { width } = useWindowDimensions();
  const inner = Math.min(width, 520) - 32 - 44;
  const ink = locked ? colors.white : colors.black;
  const size = passSize(title, inner);
  return (
    <View style={[s.pass, { backgroundColor: locked ? colors.card : colour }]}>
      {moving && !locked ? <Sweep width={width} /> : null}
      <Grain opacity={locked ? 0.06 : 0.12} />
      <View style={s.top}>
        <Txt style={{ flex: 1, fontFamily: fonts.bodySemi, fontSize: 17, color: ink }} numberOfLines={1}>
          {club}
        </Txt>
        <Txt style={{ fontFamily: fonts.bodySemi, fontSize: 15, color: locked ? colors.grey : ink }}>{note}</Txt>
      </View>
      <View style={{ flex: 1, justifyContent: "center", gap: 14 }}>
        <Txt v="win" style={{ fontSize: size, lineHeight: Math.ceil(size * 1.12), letterSpacing: -size * 0.06, color: ink }}>
          {title}
        </Txt>
        {details ? (
          <Txt style={{ fontFamily: fonts.bodySemi, fontSize: 20, lineHeight: 25, letterSpacing: -0.3, color: ink }} numberOfLines={3}>
            {noWidow(details)}
          </Txt>
        ) : null}
      </View>
      <View style={s.foot}>
        {locked ? (
          <>
            <LockIcon size={18} color={colors.sand} />
            <Txt style={{ flex: 1, fontFamily: fonts.bodyMedium, color: colors.sand }}>{noWidow(locked)}</Txt>
          </>
        ) : (
          <>
            <View style={s.dot} />
            <Txt style={{ flex: 1, fontFamily: fonts.bodySemi, fontSize: 17, color: colors.black }}>Live now</Txt>
            <Clock />
          </>
        )}
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  pass: { height: PASS_H, borderRadius: radius.xl, paddingHorizontal: 22, overflow: "hidden" },
  top: { height: PASS_TOP, flexDirection: "row", alignItems: "center", gap: 12 },
  foot: { minHeight: 70, paddingBottom: 6, flexDirection: "row", alignItems: "center", gap: 10 },
  dot: { width: 12, height: 12, borderRadius: 6, backgroundColor: colors.black },
});
