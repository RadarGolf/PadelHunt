import { LinearGradient } from "expo-linear-gradient";
import { router, type Href } from "expo-router";
import type { ReactNode } from "react";
import { Pressable, ScrollView, StyleSheet, useWindowDimensions, View, type StyleProp, type ViewStyle } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { BoardRow, Figure, Form, Match } from "@/lib/compete";
import { matchRow, pairName, plural } from "@/lib/compete-words";
import { openTab } from "@/lib/nav";
import type { Player } from "@/lib/people";
import { callOf } from "@/lib/plan-words";
import { colors, fonts, TAB_SPACE } from "@/theme";
import { ChevronRight, Face, GlassButton, PinnedBar } from "./club";
import { FriendsIcon, MeIcon, ShareIcon, ShopIcon } from "./icons";
import { Txt, tap } from "./kit";
import { Glass, Grain, Heat } from "./light";
import { BackGlass, Hot } from "./Page";
import { SAND, SOFT, Tick } from "./plan";
import { ART, Crown, Hunter } from "./podium";
import { noWidow } from "./quest";

/** What sits behind a table's rows. */
export const GROUND = "rgba(14,7,5,0.88)";

/* ---------- pages ---------- */

/** A page lit from the top: tables, head-to-heads and results. Has a title, or a switch in the middle. */
export function HeatPage({ title, mid, home, right, bar, said, tall, tab, lit = 640, at = 0.2, children }: { title?: string; mid?: ReactNode; home: Href; right?: ReactNode; bar?: ReactNode; said?: string | null; /** Two buttons in the bar. */ tall?: boolean; /** Leaves room for the bottom bar. */ tab?: boolean; lit?: number; at?: number; children: ReactNode }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={{ flex: 1, backgroundColor: colors.black }}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingBottom: insets.bottom + (tab ? TAB_SPACE + 24 : bar ? (tall ? 190 : 124) : 36) }}>
        <Heat height={insets.top + lit} at={at} />
        <View style={{ paddingTop: insets.top + 72, paddingHorizontal: 16 }}>{children}</View>
      </ScrollView>
      <View pointerEvents="box-none" style={{ position: "absolute", top: insets.top + 10, left: 16, right: 16, height: 48, flexDirection: "row", alignItems: "center", gap: 14 }}>
        <BackGlass to={home} />
        {mid ? (
          <View style={{ flex: 1, alignItems: "center" }}>{mid}</View>
        ) : (
          <Txt v="display" style={{ flex: 1, fontSize: 28, lineHeight: 33 }} numberOfLines={1} adjustsFontSizeToFit accessibilityRole="header">
            {title}
          </Txt>
        )}
        {right ?? (mid ? <View style={{ width: 48 }} /> : null)}
      </View>
      {bar ? (
        <PinnedBar>
          <View style={{ flex: 1, gap: 10 }}>
            {said ? (
              <Txt accessibilityRole="alert" style={{ textAlign: "center" }}>
                {noWidow(said)}
              </Txt>
            ) : null}
            {bar}
          </View>
        </PinnedBar>
      ) : null}
    </View>
  );
}

/** Two or three choices side by side. `wide` fills the page and sits on a dark track; otherwise it's glass at the top of a table. */
export function Switch<T extends string>({ options, value, onPick, wide }: { options: readonly (readonly [T, string])[]; value: T; onPick: (v: T) => void; wide?: boolean }) {
  return (
    <View style={[s.track, wide ? { backgroundColor: colors.card } : { backgroundColor: "rgba(40,12,5,0.72)" }]} accessibilityRole="tablist">
      {options.map(([key, label]) => {
        const on = key === value;
        return (
          <Pressable
            key={key}
            onPress={() => {
              tap();
              onPick(key);
            }}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            style={[s.seg, wide && { flex: 1 }, on && { backgroundColor: colors.white }]}
          >
            <Txt style={{ fontFamily: fonts.bodySemi, fontSize: 15, color: on ? colors.black : colors.white }}>{label}</Txt>
          </Pressable>
        );
      })}
    </View>
  );
}

export const ShareGlass = ({ label, onPress }: { label: string; onPress: () => void }) => (
  <GlassButton label={label} onPress={onPress}>
    <ShareIcon color={colors.white} />
  </GlassButton>
);

/** Your Shop Coins. Opens the Shop, which has no button in the bottom bar any more (Sam, 28 Dec). */
export function CoinPill({ coins }: { coins: number | null | undefined }) {
  return (
    <Pressable
      onPress={() => {
        tap();
        openTab("/shop");
      }}
      accessibilityRole="button"
      accessibilityLabel={coins == null ? "Shop" : `Shop. ${plural(coins, "Coin")}`}
      style={({ pressed }) => ({ transform: [{ scale: pressed ? 0.95 : 1 }] })}
    >
      <Glass radius={24} style={{ height: 48, paddingLeft: 14, paddingRight: coins == null ? 14 : 17, flexDirection: "row", alignItems: "center", gap: 8 }}>
        <ShopIcon color={colors.white} size={21} />
        {coins == null ? null : <Txt style={{ fontFamily: fonts.bodySemi, fontVariant: ["tabular-nums"] }}>{coins.toLocaleString("en-GB")}</Txt>}
      </Glass>
    </Pressable>
  );
}

/* ---------- results ---------- */

const MARK = { w: { word: "Won", bg: colors.white, ink: colors.black }, d: { word: "Drew", bg: SAND, ink: colors.black }, l: { word: "Lost", bg: "#3A2A24", ink: colors.white } } as const;

/** W, D or L. Faded when it isn't one of the best six. */
export function Result({ r, size = 18, faded, ring }: { r: "w" | "d" | "l"; size?: number; faded?: boolean; ring?: boolean }) {
  const m = MARK[r];
  return (
    <View
      style={[
        { width: size, height: size, borderRadius: Math.max(6, size * 0.27), alignItems: "center", justifyContent: "center", backgroundColor: m.bg },
        faded && { backgroundColor: "transparent", borderWidth: 1.5, borderColor: "rgba(255,255,255,0.24)" },
        ring && { boxShadow: `0 0 0 2.5px ${colors.orangeHot}` },
      ]}
    >
      <Txt allowFontScaling={false} style={{ fontFamily: fonts.bodyBold, fontSize: size < 22 ? 10.5 : size * 0.46, lineHeight: size < 22 ? 14 : size * 0.6, color: faded ? "rgba(255,255,255,0.66)" : m.ink }}>
        {r.toUpperCase()}
      </Txt>
    </View>
  );
}
export const formSays = (form: { r: "w" | "d" | "l" }[]) => form.map((f) => MARK[f.r].word.toLowerCase()).join(", ");
export function FormRow({ form, size, gap = 3, last, style }: { form: Form | ("w" | "d" | "l")[]; size?: number; gap?: number; /** Rings the newest one. */ last?: boolean; style?: StyleProp<ViewStyle> }) {
  const all = form.map((f) => (typeof f === "string" ? { r: f, counts: true } : f));
  return (
    <View style={[{ flexDirection: "row", gap }, style]} accessible accessibilityLabel={`Oldest first: ${formSays(all)}`}>
      {all.map((f, i) => (
        <Result key={i} r={f.r} size={size} faded={!f.counts} ring={last && i === all.length - 1} />
      ))}
    </View>
  );
}

/* ---------- tables ---------- */

export const Sheet = ({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) => <View style={[{ borderRadius: 28, padding: 8, backgroundColor: GROUND }, style]}>{children}</View>;

/** One line of any table: place, face, name with something after it, something under it, and a number. */
export function RankRow({ rank, face, name, after, under, end, hot, label, onPress, height = 68 }: { rank: string | number | null; face: { handle: string; head: string | null }; name: string; after?: string; under?: ReactNode; end: ReactNode; hot?: boolean; label: string; onPress?: () => void; height?: number }) {
  const inside = (
    <>
      <Txt style={{ minWidth: 18, fontFamily: fonts.bodySemi, fontSize: 15 }}>{rank ?? ""}</Txt>
      <Face handle={face.handle || name} head={face.head} size={42} ground="#7A3216" />
      <View style={{ flex: 1, gap: 3 }}>
        <View style={{ flexDirection: "row", alignItems: "baseline", gap: 8 }}>
          <Txt style={{ flexShrink: 1, fontFamily: fonts.bodySemi, fontSize: 16.5 }} numberOfLines={1}>
            {name}
          </Txt>
          {after ? (
            <Txt style={{ flexShrink: 2, fontSize: 13.5, color: hot ? "#FFE3D2" : SAND }} numberOfLines={1}>
              {after}
            </Txt>
          ) : null}
        </View>
        {typeof under === "string" ? <Txt style={{ fontSize: 14, color: hot ? "#FFE3D2" : SAND }}>{under}</Txt> : under}
      </View>
      {typeof end === "number" || typeof end === "string" ? <Txt style={{ fontFamily: fonts.bodySemi, fontSize: 21 }}>{end}</Txt> : end}
    </>
  );
  const box = { flexDirection: "row", alignItems: "center", gap: 10, minHeight: height, paddingHorizontal: 14, paddingVertical: 6 } as const;
  const row = hot ? <Hot style={[box, { borderRadius: 22 }]}>{inside}</Hot> : <View style={box}>{inside}</View>;
  if (!onPress)
    return (
      <View accessible accessibilityLabel={label}>
        {row}
      </View>
    );
  return (
    <Pressable
      onPress={() => {
        tap();
        onPress();
      }}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => ({ opacity: pressed ? 0.8 : 1 })}
    >
      {row}
    </Pressable>
  );
}

/** The Crew table and a Rival table: everyone's last ten under their name. */
export function Board({ rows, after, onPick, style }: { rows: BoardRow[]; after: (r: BoardRow) => string; onPick: (r: BoardRow) => void; style?: StyleProp<ViewStyle> }) {
  return (
    <Sheet style={style}>
      {rows.map((r, i) => (
        <RankRow
          key={r.handle || i}
          rank={r.rank}
          face={r}
          name={callOf(r)}
          after={after(r)}
          under={r.form.length ? <FormRow form={r.form} /> : undefined}
          end={r.pts}
          hot={r.me}
          label={`${r.rank}. ${callOf(r)}, ${after(r)}. ${plural(r.pts, "point")}. ${r.form.length ? `Oldest first: ${formSays(r.form)}` : ""}`}
          onPress={r.handle ? () => onPick(r) : undefined}
        />
      ))}
    </Sheet>
  );
}

/** Ours and theirs as one split line, with the numbers over it. */
export function Split({ us, them, label, bare }: { us: number; them: number; label?: string; bare?: boolean }) {
  const all = us + them;
  const line = (
    <View style={{ flexDirection: "row", gap: 4, height: 8 }}>
      <LinearGradient colors={["#C10801", "#F16001"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={{ flex: all ? Math.max(0.03, us / all) : 0.5, borderRadius: 4 }} />
      <View style={{ flex: all ? Math.max(0.03, them / all) : 0.5, borderRadius: 4, backgroundColor: SAND }} />
    </View>
  );
  if (bare) return line;
  return (
    <View style={{ paddingTop: 11, gap: 6 }} accessible accessibilityLabel={`${label}: ${us} to ${them}`}>
      <View style={{ flexDirection: "row", alignItems: "baseline" }}>
        <Txt style={[s.num, { textAlign: "left" }]}>{us}</Txt>
        <Txt style={{ flex: 1, textAlign: "center", fontSize: 14.5, color: SAND }}>{label}</Txt>
        <Txt style={[s.num, { textAlign: "right" }]}>{them}</Txt>
      </View>
      {line}
    </View>
  );
}

/** "16 to 11", as big as it fits. */
export function Versus({ us, them, size = 56, style }: { us: number; them: number; size?: number; style?: StyleProp<ViewStyle> }) {
  const big = { fontFamily: fonts.display, fontSize: size, lineHeight: size * 1.08, letterSpacing: -size * 0.04 };
  return (
    <View style={[{ flexDirection: "row", alignItems: "center", justifyContent: "center", gap: size * 0.16 }, style]} accessible accessibilityLabel={`${us} to ${them}`}>
      <Txt style={big}>{us}</Txt>
      <Txt style={{ fontFamily: fonts.bodyMedium, fontSize: Math.max(15, size * 0.36) }}>to</Txt>
      <Txt style={big}>{them}</Txt>
    </View>
  );
}

/* ---------- people ---------- */

type Seat = Pick<Player, "handle" | "head" | "name" | "me"> | null;

/** Two faces, the second tucked behind the first. An empty seat is a dashed ring. */
export function PairFaces({ people, size = 52, ring = colors.card }: { people: Seat[]; size?: number; ring?: string }) {
  return (
    <View style={{ flexDirection: "row" }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {people.map((p, i) => (
        <View key={i} style={{ marginLeft: i ? -size * 0.28 : 0, borderRadius: size, padding: 2, backgroundColor: ring, zIndex: 2 - i }}>
          {p ? (
            <Face handle={p.handle || p.name || "?"} head={p.head} size={size} ground="#7A3216" />
          ) : (
            <View style={{ width: size, height: size, borderRadius: size / 2, borderWidth: 1.5, borderStyle: "dashed", borderColor: "rgba(255,255,255,0.4)", alignItems: "center", justifyContent: "center" }}>
              <MeIcon color={SOFT} size={size * 0.42} />
            </View>
          )}
        </View>
      ))}
    </View>
  );
}

/** Both pairs, facing each other across one card. */
export function PairsCard({ us, them, under, unpicked, picking }: { us: Seat[]; them: Seat[]; under?: string; /** Their pair is being chosen, so an empty place is nobody yet, not a guest. */ picking?: boolean; /** What an empty pair says. */ unpicked?: string }) {
  const side = (people: Seat[]) => (
    <View style={{ flex: 1, alignItems: "center", gap: 8 }}>
      <PairFaces people={people} />
      <Txt style={{ fontFamily: fonts.bodySemi, textAlign: "center" }} numberOfLines={2}>
        {people.some(Boolean) ? pairName(picking && people === them ? people.filter(Boolean) : people) : (unpicked ?? "To be picked")}
      </Txt>
    </View>
  );
  return (
    <View style={{ borderRadius: 26, backgroundColor: colors.card, paddingTop: 18, paddingBottom: 16, paddingHorizontal: 14 }}>
      <View style={{ flexDirection: "row", alignItems: "center" }}>
        {side(us)}
        <Txt v="win" style={{ width: 34, textAlign: "center", fontSize: 14, lineHeight: 20, letterSpacing: 0, color: "#FFB074" }}>
          vs
        </Txt>
        {side(them)}
      </View>
      {under ? <Txt style={{ fontFamily: fonts.bodySemi, fontSize: 14.5, color: SAND, textAlign: "center", marginTop: 14 }}>{under}</Txt> : null}
    </View>
  );
}

/** One side of a match as you put it together: the pair standing in the light, or an empty place. */
export function PairCard({ crew, people, empty, name }: { crew: string; people: (Pick<Figure, "handle" | "full" | "name" | "me"> | null)[]; /** Nobody's in this side yet. */ empty?: boolean; name: string }) {
  const { width } = useWindowDimensions();
  const w = (width - 42) / 2;
  const h = w * 1.6;
  if (empty)
    return (
      <View style={[s.side, { borderWidth: 1.5, borderStyle: "dashed", borderColor: "rgba(255,255,255,0.45)", backgroundColor: "rgba(10,5,4,0.5)" }]}>
        <View style={s.emptyIcon}>
          <FriendsIcon color={colors.white} size={26} />
        </View>
        <Txt style={s.sideCrew} numberOfLines={1}>
          {crew}
        </Txt>
        <Txt style={s.sideName}>{name}</Txt>
      </View>
    );
  return (
    <View style={[s.side, { backgroundColor: "#A81A02" }]}>
      <LinearGradient colors={["#F16001", "#C22A01", "#5A1404"]} locations={[0, 0.5, 1]} style={StyleSheet.absoluteFill} />
      <Grain opacity={0.05} />
      {[...people].reverse().map((p, k) => {
        const i = people.length - 1 - k;
        const one = people.length === 1;
        return (
          <View key={i} style={{ position: "absolute", top: 18, left: w / 2 - (h * ART) / 2 + (one ? 0 : i ? w * 0.18 : -w * 0.15) }}>
            {p ? <Hunter handle={p.handle || p.name || "?"} full={p.full} height={h} /> : <Hunter handle="?" full={null} height={h * 0.72} />}
          </View>
        );
      })}
      <LinearGradient colors={["rgba(26,8,4,0)", "#1A0804"]} locations={[0, 0.6]} style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: 130 }} />
      <Txt style={s.sideCrew} numberOfLines={1}>
        {crew}
      </Txt>
      <Txt style={s.sideName} numberOfLines={1} adjustsFontSizeToFit>
        {name}
      </Txt>
    </View>
  );
}

/** Someone, or something, you can choose. The chosen one has a white ring and a tick. */
export function PickRow({ front, title, line, on, onPress, right, role = "radio" }: { front: ReactNode; title: string; line?: string | null; on?: boolean; onPress: () => void; right?: ReactNode; role?: "radio" | "checkbox" | "button" }) {
  return (
    <Pressable
      onPress={() => {
        tap();
        onPress();
      }}
      accessibilityRole={role}
      accessibilityState={role === "button" ? undefined : { checked: !!on }}
      accessibilityLabel={[title, line].filter(Boolean).join(". ")}
      style={({ pressed }) => [s.pick, on && { borderColor: colors.white }, { opacity: pressed ? 0.8 : 1 }]}
    >
      {front}
      <View style={{ flex: 1 }}>
        <Txt style={{ fontFamily: fonts.bodySemi, fontSize: 16.5 }} numberOfLines={1}>
          {title}
        </Txt>
        {line ? (
          <Txt style={{ fontSize: 14.5, color: SAND }} numberOfLines={2}>
            {line}
          </Txt>
        ) : null}
      </View>
      {right ?? (on ? <Tick size={28} /> : role === "button" ? <ChevronRight color={SAND} /> : null)}
    </Pressable>
  );
}
export const FaceFront = ({ p, size = 44 }: { p: { handle: string; head: string | null; name?: string | null }; size?: number }) => <Face handle={p.handle || p.name || "?"} head={p.head} size={size} ground="#7A3216" />;

/** The Michroma line over a win, one or two rows that always fit. */
export function WinTitle({ lines, most = 26 }: { lines: string[]; most?: number }) {
  const { width } = useWindowDimensions();
  const size = Math.min(most, ...lines.map((l) => (width - 36) / (Math.max(1, l.length) * 0.96)));
  return (
    <View accessible accessibilityRole="header" accessibilityLabel={lines.join(" ")}>
      {lines.map((l) => (
        <Txt key={l} v="win" allowFontScaling={false} style={{ fontSize: size, lineHeight: size * 1.36, textAlign: "center" }}>
          {l}
        </Txt>
      ))}
    </View>
  );
}

const s = StyleSheet.create({
  track: { flexDirection: "row", gap: 4, padding: 4, borderRadius: 26 },
  seg: { height: 44, borderRadius: 22, paddingHorizontal: 20, alignItems: "center", justifyContent: "center" },
  num: { width: 64, fontFamily: fonts.bodySemi, fontSize: 21 },
  side: { flex: 1, height: 222, borderRadius: 28, overflow: "hidden", alignItems: "center", justifyContent: "flex-end", paddingBottom: 13, paddingHorizontal: 8 },
  sideCrew: { fontFamily: fonts.bodySemi, fontSize: 14.5, color: SAND },
  sideName: { fontFamily: fonts.bodySemi, fontSize: 18, textAlign: "center" },
  emptyIcon: { width: 64, height: 64, borderRadius: 32, backgroundColor: "#2A211E", alignItems: "center", justifyContent: "center", marginBottom: 34 },
  match: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 72, paddingVertical: 10, paddingLeft: 18, paddingRight: 15 },
  pick: { flexDirection: "row", alignItems: "center", gap: 13, minHeight: 70, paddingVertical: 8, paddingHorizontal: 13, borderRadius: 26, borderWidth: 2, borderColor: "transparent", backgroundColor: "#241A17" },
});

const openMatch = (id: string) => router.push({ pathname: "/match/[id]", params: { id } });
/** A match in a list. Glows when it's waiting on you. */
export function MatchRow({ m, today, style }: { m: Match; today: string; style?: StyleProp<ViewStyle> }) {
  const r = matchRow(m, today);
  const inside = (
    <>
      <View style={{ flex: 1 }}>
        <Txt style={{ fontFamily: fonts.bodySemi, fontSize: 16.5 }} numberOfLines={1}>
          {r.title}
        </Txt>
        <Txt style={{ fontSize: 14.5, color: r.mine ? "#FFE3D2" : SAND }} numberOfLines={1}>
          {r.line}
        </Txt>
      </View>
      <ChevronRight color={r.mine ? colors.white : SAND} />
    </>
  );
  return (
    <Pressable
      onPress={() => {
        tap();
        openMatch(m.id);
      }}
      accessibilityRole="button"
      accessibilityLabel={`${r.title}. ${r.line}`}
      accessibilityHint="Opens the match"
      style={({ pressed }) => [{ transform: [{ scale: pressed ? 0.985 : 1 }] }, style]}
    >
      {r.mine ? <Hot style={[s.match, { borderRadius: 26 }]}>{inside}</Hot> : <View style={[s.match, { borderRadius: 26, backgroundColor: colors.card }]}>{inside}</View>}
    </Pressable>
  );
}

const METAL = { bronze: ["#F0B07A", "#9A5220"], silver: ["#FFFFFF", "#8E959C"], gold: ["#FFE6A6", "#C98B25"] } as const;
/** A Crew's Level on its badge: bronze from Level 2, silver, gold, then a glow and a crown. */
export function CrewBadge({ level, size = 24 }: { level: number; size?: number }) {
  if (level < 2) return null;
  const metal = level < 3 ? "bronze" : level < 4 ? "silver" : "gold";
  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {level >= 8 ? (
        <View style={{ position: "absolute", top: -size * 0.42, alignSelf: "center", zIndex: 2 }}>
          <Crown size={size * 0.62} />
        </View>
      ) : null}
      <LinearGradient colors={METAL[metal]} style={[{ width: size, height: size, borderRadius: size / 2, alignItems: "center", justifyContent: "center" }, level >= 7 && { boxShadow: "0 0 12px 2px rgba(255,190,90,0.75)" }]}>
        <Txt allowFontScaling={false} style={{ fontFamily: fonts.bodyBold, fontSize: size * 0.5, lineHeight: size * 0.66, color: "#241304" }}>
          {level}
        </Txt>
      </LinearGradient>
    </View>
  );
}
