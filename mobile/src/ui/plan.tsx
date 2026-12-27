import { LinearGradient } from "expo-linear-gradient";
import type { ReactNode } from "react";
import { Image, Pressable, StyleSheet, TextInput, useWindowDimensions, View, type StyleProp, type ViewStyle } from "react-native";
import Animated from "react-native-reanimated";
import type { CoinStyle, CrewMember, Player } from "@/lib/plan";
import { addDays, callOf, forecastLine, weekday, type Forecast } from "@/lib/plan-words";
import { openHunter } from "@/lib/hunter";
import { colors, fonts } from "@/theme";
import { ChevronRight, Face } from "./club";
import { GlassCoin, initialsOf, MetalCoin, QuestCoin } from "./coin";
import { CheckIcon, Close, Search } from "./icons";
import { Txt, tap } from "./kit";
import { Ribbed } from "./light";
import { rise } from "./motion";
import { ART, Hunter } from "./podium";
import { LitCard, noWidow } from "./quest";

/** Second lines on a dark card, and on the warmest ones. */
export const SAND = colors.sand;
export const SOFT = "#EBD9CD";

/** Faces in a row, each tucked behind the last. `ring` is the colour of what they sit on. */
export function Faces({ people, size = 36, ring, max = 4, tuck = size * 0.3 }: { people: Player[]; size?: number; ring: string; max?: number; tuck?: number }) {
  return (
    <View style={{ flexDirection: "row" }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {people.slice(0, max).map((p, i) => (
        <View key={p.handle} style={{ marginLeft: i ? -tuck : 0, borderRadius: size, padding: 2, backgroundColor: ring }}>
          <Face handle={p.handle} head={p.head} size={size} ground="#7A3216" />
        </View>
      ))}
    </View>
  );
}

/** The lit progress line. */
export function HotBar({ value }: { value: number }) {
  return (
    <View style={s.track}>
      <LinearGradient
        colors={[colors.red, colors.orangeHot, "#FFC08A"]}
        locations={[0, 0.7, 1]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 0 }}
        style={{ width: `${Math.max(value > 0 ? 4 : 0, Math.min(100, value * 100))}%`, height: 8, borderRadius: 4 }}
      />
    </View>
  );
}

/** A Crew Quest's coin. Glass unless the quest says metal; the number is what the crew needs. */
export function CrewCoin({ slug, coinStyle, goal, size }: { slug: string; coinStyle: CoinStyle; goal: number | null; size: number }) {
  const label = goal ? String(goal) : undefined;
  return coinStyle === "metal" ? <QuestCoin slug={slug} size={size} label={label} /> : <GlassCoin size={size} label={label} />;
}

/** This week, Monday to Sunday: today in white, your games lit. Opens the calendar. */
export function WeekStrip({ today, booked, bagged, onPress }: { today: string; booked: Set<string>; bagged: Set<string>; onPress: () => void }) {
  const monday = addDays(today, -((new Date(`${today}T12:00:00Z`).getUTCDay() + 6) % 7));
  const days = Array.from({ length: 7 }, (_, i) => addDays(monday, i));
  const games = days.filter((d) => booked.has(d));
  return (
    <Pressable
      onPress={() => {
        tap();
        onPress();
      }}
      accessibilityRole="button"
      accessibilityLabel={`Your week. ${games.length ? `Playing on ${games.map((d) => weekday(d)).join(" and ")}` : "No games booked"}`}
      accessibilityHint="Opens the calendar"
      style={({ pressed }) => [s.week, { transform: [{ scale: pressed ? 0.985 : 1 }] }]}
    >
      {days.map((d) => {
        const on = d === today;
        const game = booked.has(d);
        return (
          <View key={d} style={[s.day, on && { backgroundColor: colors.white }]}>
            {game && !on ? <LinearGradient colors={["#C10801", "#D94A00"]} style={StyleSheet.absoluteFill} /> : null}
            <Txt style={{ fontFamily: fonts.bodyMedium, fontSize: 12.5, lineHeight: 16, color: on ? "#333" : game ? colors.white : "#CFC5BF" }}>{weekday(d, "short").slice(0, 1)}</Txt>
            <Txt style={{ fontFamily: fonts.bodySemi, fontSize: 18, lineHeight: 23, color: on ? colors.black : colors.white }}>{Number(d.slice(8))}</Txt>
            {(on && game) || bagged.has(d) ? <View style={s.mark} /> : null}
          </View>
        );
      })}
    </Pressable>
  );
}

/** A club's photo as a big card, with words over the dark end of it. */
export function PhotoCard({ photo, height, label, hint, onPress, children }: { photo: string | null; height: number; label: string; hint?: string; onPress: () => void; children: ReactNode }) {
  return (
    <Pressable
      onPress={() => {
        tap();
        onPress();
      }}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={hint}
      style={({ pressed }) => [s.photo, { minHeight: height, transform: [{ scale: pressed ? 0.985 : 1 }] }]}
    >
      {photo ? <Image source={{ uri: photo }} style={StyleSheet.absoluteFill} resizeMode="cover" alt="" /> : <Ribbed />}
      <LinearGradient colors={["rgba(5,4,4,0.12)", "rgba(5,4,4,0.3)", "rgba(12,4,2,0.93)"]} locations={[0, 0.4, 0.82]} style={StyleSheet.absoluteFill} />
      {children}
    </Pressable>
  );
}

/** A quest as one lit row: coin, name, count, one line and how far along it is. */
export function QuestRow({ coin, title, count, line, share, onPress, label }: { coin: ReactNode; title: string; count: string; line: string | null; share: number; onPress?: () => void; label?: string }) {
  const card = (
    <LitCard share={share} style={s.quest}>
      {coin}
      <View style={{ flex: 1 }}>
        <View style={{ flexDirection: "row", alignItems: "baseline", gap: 10 }}>
          <Txt style={s.questTitle} numberOfLines={1}>
            {title}
          </Txt>
          <Txt style={{ fontFamily: fonts.bodySemi, fontSize: 14.5 }}>{count}</Txt>
        </View>
        {line ? (
          <Txt style={{ fontSize: 14.5, lineHeight: 19, color: SOFT, marginTop: 3 }} numberOfLines={2}>
            {noWidow(line)}
          </Txt>
        ) : null}
        <View style={{ marginTop: 9 }}>
          <HotBar value={share} />
        </View>
      </View>
    </LitCard>
  );
  if (!onPress) return card;
  return (
    <Pressable
      onPress={() => {
        tap();
        onPress();
      }}
      accessibilityRole="button"
      accessibilityLabel={label ?? [title, count, line].filter(Boolean).join(". ")}
      style={({ pressed }) => ({ transform: [{ scale: pressed ? 0.985 : 1 }] })}
    >
      {card}
    </Pressable>
  );
}

/** A plain row that opens something, with faces or an icon at the front. */
export function OpenRow({ front, title, line, onPress, hint }: { front?: ReactNode; title: string; line: string; onPress: () => void; hint?: string }) {
  return (
    <Pressable
      onPress={() => {
        tap();
        onPress();
      }}
      accessibilityRole="button"
      accessibilityLabel={`${title}. ${line}`}
      accessibilityHint={hint}
      style={({ pressed }) => [s.open, { transform: [{ scale: pressed ? 0.985 : 1 }] }]}
    >
      {front}
      <View style={{ flex: 1 }}>
        <Txt style={{ fontFamily: fonts.bodySemi, fontSize: 16.5 }} numberOfLines={1}>
          {title}
        </Txt>
        <Txt style={{ fontSize: 14.5, color: SAND }} numberOfLines={1}>
          {line}
        </Txt>
      </View>
      <ChevronRight color={SAND} />
    </Pressable>
  );
}

/**
 * The crew standing together, you in the middle and in front. Up to eight fit: the more there are,
 * the closer they stand.
 */
export function LineUp({ people, height, width, tappable = true, onPick = openHunter }: { people: Pick<CrewMember, "handle" | "me" | "full">[]; height: number; width?: number; tappable?: boolean; /** What tapping someone does. Opens their profile unless told otherwise. */ onPick?: (handle: string, me: boolean) => void }) {
  const screen = useWindowDimensions().width;
  const w = width ?? screen;
  const others = people.filter((p) => !p.me);
  const left = others.filter((_, i) => i % 2 === 1).reverse();
  const right = others.filter((_, i) => i % 2 === 0);
  const me = people.filter((p) => p.me);
  const order = [...left, ...me, ...right];
  const mid = left.length + (me.length ? 0 : -0.5);
  // The racket makes each picture lean left, so people can stand a good deal closer than their pictures are wide.
  const step = order.length > 1 ? Math.min(height * 0.36, (w - height * ART * 0.94) / (order.length - 1)) : 0;
  const nudge = ((order.length - 1) / 2 - mid) * step;
  return (
    <View style={{ height, width: w }}>
      {order.map((p, i) => {
        const away = Math.abs(i - mid);
        const h = Math.round(height * (1 - Math.min(0.2, away * 0.07)));
        const x = w / 2 + (i - mid) * step - nudge - (h * ART) / 2;
        return (
          <Animated.View key={p.handle} entering={rise(away * 70, 700)} style={{ position: "absolute", left: x, bottom: Math.round(height * 0.02 * -away), zIndex: 10 - Math.round(away) }}>
            <Pressable disabled={!tappable} onPress={() => onPick(p.handle, p.me)} accessibilityRole={tappable ? "button" : undefined} accessibilityLabel={p.me ? "You" : `@${p.handle}`}>
              {p.full ? (
                <Hunter handle={p.handle} full={p.full} height={h} />
              ) : (
                <View style={{ width: h * ART, height: h, alignItems: "center", justifyContent: "center" }}>
                  <Face handle={p.handle} size={h * 0.42} ground="#5A2410" />
                </View>
              )}
            </Pressable>
          </Animated.View>
        );
      })}
    </View>
  );
}

/** Three short facts side by side. */
export function Facts({ items, style }: { items: [string, string][]; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[{ flexDirection: "row" }, style]}>
      {items.map(([n, l]) => (
        <View key={l} style={{ flex: l.length > 14 ? 1.5 : 1, alignItems: "center" }} accessible accessibilityLabel={`${n} ${l}`}>
          <Txt style={{ fontFamily: fonts.display, fontSize: 23, lineHeight: 27, letterSpacing: -0.7 }}>{n}</Txt>
          <Txt style={{ fontSize: 14, lineHeight: 19, color: SAND, marginTop: 2 }}>{l}</Txt>
        </View>
      ))}
    </View>
  );
}

/** The coin a visit moves: the best quest it helps, or a new club's own. */
export function ForecastCoin({ f, size }: { f: Forecast | null | undefined; size: number }) {
  const x = forecastLine(f);
  if (!x) return null;
  const q = x.quest;
  if (!q) return <QuestCoin slug="first-club" size={size} />;
  if (q.audience === "crew") return <CrewCoin slug={q.slug} coinStyle={q.coin_style} goal={q.goal} size={size} />;
  return <QuestCoin slug={q.slug} size={size} metal={q.step ?? "gold"} label={q.goal ? String(q.goal) : undefined} />;
}

/** A search box that's always open. */
export function SearchBox({ value, onChange, label }: { value: string; onChange: (t: string) => void; label: string }) {
  return (
    <View style={s.search}>
      <Search color={SOFT} size={21} />
      <TextInput
        value={value}
        onChangeText={onChange}
        placeholder={label}
        placeholderTextColor={SOFT}
        selectionColor={colors.orangeHot}
        autoCorrect={false}
        returnKeyType="search"
        accessibilityLabel={label}
        style={s.searchText}
      />
      {value ? (
        <Pressable onPress={() => onChange("")} accessibilityRole="button" accessibilityLabel="Clear the search" hitSlop={8} style={{ width: 36, height: 44, alignItems: "center", justifyContent: "center" }}>
          <Close color={SAND} size={19} />
        </Pressable>
      ) : null}
    </View>
  );
}

/** A club with its photo, one line about where it is, and maybe why it's worth going to. */
export function ClubRow({ name, photo, line, why, right, picked, onPress, hint }: { name: string; photo: string | null; line: string; why?: string | null; right?: ReactNode; picked?: boolean; onPress: () => void; hint?: string }) {
  return (
    <Pressable
      onPress={() => {
        tap();
        onPress();
      }}
      accessibilityRole={picked == null ? "button" : "radio"}
      accessibilityState={picked == null ? undefined : { checked: picked }}
      accessibilityLabel={[name, line, why].filter(Boolean).join(". ")}
      accessibilityHint={hint}
      style={({ pressed }) => [s.club, picked && { borderColor: colors.white }, { transform: [{ scale: pressed ? 0.985 : 1 }] }]}
    >
      <View style={[s.clubPhoto, why ? { width: 86, height: 86 } : null]}>
        {photo ? (
          <Image source={{ uri: photo }} style={StyleSheet.absoluteFill} resizeMode="cover" alt="" />
        ) : (
          <>
            <Ribbed />
            <MetalCoin size={48} tier={null} initials={initialsOf(name)} />
          </>
        )}
      </View>
      <View style={{ flex: 1, gap: 1 }}>
        <Txt style={{ fontFamily: fonts.bodySemi, fontSize: 17.5, lineHeight: 22 }} numberOfLines={2}>
          {name}
        </Txt>
        <Txt style={{ fontSize: 14.5, color: SAND }} numberOfLines={1}>
          {line}
        </Txt>
        {why ? (
          <Txt style={{ fontFamily: fonts.bodySemi, fontSize: 14.5, marginTop: 4 }} numberOfLines={1}>
            {why}
          </Txt>
        ) : null}
      </View>
      {right}
      {picked ? <Tick size={28} /> : null}
    </Pressable>
  );
}

/** Chosen. */
export const Tick = ({ size }: { size: number }) => (
  <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: colors.white, alignItems: "center", justifyContent: "center" }}>
    <CheckIcon color={colors.black} size={size * 0.62} />
  </View>
);

/** Someone in a list: face, name, one line about them, and maybe a button. */
export function PersonRow({ handle, head, name, me, line, onPress, hint, children }: { handle: string; head?: string | null; name?: string | null; me?: boolean; line: string; onPress?: () => void; hint?: string; children?: ReactNode }) {
  const title = callOf({ handle, name, me });
  const who = (
    <>
      <Face handle={title} head={head} size={46} ground={head ? "#7A3216" : "#2A211E"} />
      <View style={{ flex: 1 }}>
        <Txt style={{ fontFamily: fonts.bodySemi, fontSize: 16.5 }} numberOfLines={1}>
          {title}
        </Txt>
        <Txt style={{ fontSize: 14.5, color: SAND }} numberOfLines={1}>
          {line}
        </Txt>
      </View>
    </>
  );
  return (
    <View style={s.person}>
      {onPress ? (
        <Pressable
          onPress={() => {
            tap();
            onPress();
          }}
          accessibilityRole="button"
          accessibilityLabel={`${title}. ${line}`}
          accessibilityHint={hint}
          style={({ pressed }) => [s.personWho, { opacity: pressed ? 0.75 : 1 }]}
        >
          {who}
        </Pressable>
      ) : (
        <View style={s.personWho} accessible accessibilityLabel={`${title}. ${line}`}>
          {who}
        </View>
      )}
      {children}
    </View>
  );
}

/** A small button at the end of a row. White when it's the thing to do. */
export function RowButton({ label, says, lit, busy, onPress }: { label: string; /** What a screen reader hears, with the name in it. */ says?: string; lit?: boolean; busy?: boolean; onPress: () => void }) {
  return (
    <Pressable
      disabled={busy}
      onPress={() => {
        tap(lit ? "medium" : "light");
        onPress();
      }}
      accessibilityRole="button"
      accessibilityLabel={says ?? label}
      accessibilityState={{ busy: !!busy }}
      style={({ pressed }) => [s.small, lit && { backgroundColor: colors.white }, { opacity: busy ? 0.5 : 1, transform: [{ scale: pressed ? 0.96 : 1 }] }]}
    >
      <Txt style={{ fontFamily: fonts.bodySemi, fontSize: 15, color: lit ? colors.black : colors.white }}>{label}</Txt>
    </Pressable>
  );
}

const s = StyleSheet.create({
  search: { flexDirection: "row", alignItems: "center", gap: 12, height: 54, paddingLeft: 18, paddingRight: 8, borderRadius: 27, backgroundColor: "#1A1311" },
  searchText: { flex: 1, minWidth: 0, height: 54, color: colors.white, fontFamily: fonts.body, fontSize: 16, outlineWidth: 0 },
  club: { flexDirection: "row", alignItems: "center", gap: 14, minHeight: 90, padding: 8, paddingRight: 16, borderRadius: 26, borderWidth: 2, borderColor: "transparent", backgroundColor: colors.card },
  clubPhoto: { width: 70, height: 70, borderRadius: 18, overflow: "hidden", alignItems: "center", justifyContent: "center", backgroundColor: colors.panel2 },
  person: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 64 },
  personWho: { flex: 1, flexDirection: "row", alignItems: "center", gap: 13, minHeight: 60 },
  small: { height: 44, paddingHorizontal: 17, borderRadius: 22, alignItems: "center", justifyContent: "center", backgroundColor: "#2A211E" },
  track: { height: 8, borderRadius: 4, backgroundColor: "rgba(255,255,255,0.14)", overflow: "hidden" },
  week: { flexDirection: "row", gap: 4, padding: 6, borderRadius: 26, backgroundColor: "rgba(26,19,17,0.92)" },
  day: { flex: 1, height: 62, borderRadius: 20, alignItems: "center", justifyContent: "center", overflow: "hidden" },
  mark: { position: "absolute", bottom: 5, width: 5, height: 5, borderRadius: 3, backgroundColor: colors.orangeHot },
  photo: { borderRadius: 30, overflow: "hidden", justifyContent: "flex-end", padding: 18, paddingBottom: 16, backgroundColor: colors.card },
  quest: { flexDirection: "row", alignItems: "center", gap: 14, minHeight: 104, paddingLeft: 14, paddingRight: 18, paddingVertical: 12, borderRadius: 26 },
  questTitle: { flex: 1, fontFamily: fonts.display, fontSize: 18, lineHeight: 22, letterSpacing: -0.5 },
  open: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 72, paddingHorizontal: 16, paddingVertical: 12, borderRadius: 26, backgroundColor: colors.card },
});
