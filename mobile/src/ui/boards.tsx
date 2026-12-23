import { router } from "expo-router";
import { useEffect, useState } from "react";
import { Image, Pressable, StyleSheet, View } from "react-native";
import Animated from "react-native-reanimated";
import { cascade, rise } from "@/ui/motion";
import { LinearGradient } from "expo-linear-gradient";
import { dayLabel, getFigures, useLoad, type Board, type BoardMetric, type BoardRow, type CrownBoard, type FeedItem, type Figure } from "@/lib/data";
import { getHeads } from "@/lib/character";
import { iconPath } from "@/lib/pictures";
import { openHunter } from "@/lib/hunter";
import { CrownIcon } from "@/ui/icons";
import { Kicker, Panel, Txt } from "@/ui/kit";
import { colors, fonts } from "@/theme";

const UNIT: Record<BoardMetric, [string, string]> = {
  clubs: ["club", "clubs"],
  visits: ["visit", "visits"],
  crowns: ["crown", "crowns"],
};
export const unit = (metric: BoardMetric, n: number) => (n === 1 ? UNIT[metric][0] : UNIT[metric][1]);

/** One rank row: position, picture, name, score. The player's own row is lit. */
export function RankRow({
  rank,
  handle,
  name,
  score,
  me,
  crown,
  suffix,
  head,
}: {
  rank: number;
  handle: string;
  /** The player's saved hunter head, when they've made one. */
  head?: string;
  name: string | null;
  score: number;
  me: boolean;
  crown?: boolean;
  suffix: string;
}) {
  return (
    <Pressable
      style={s.row}
      onPress={() => openHunter(handle, me)}
      accessibilityRole="button"
      accessibilityLabel={`${rank}. ${me ? "You" : `@${handle}`}, ${score} ${suffix}${crown ? ", holds the crown" : ""}`}
      accessibilityHint={me ? "Opens Me" : "Opens their profile"}
    >
      {me ? <LinearGradient colors={["#C10801", "#CC4400"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={StyleSheet.absoluteFill} /> : null}
      <Txt style={[s.rank, me && { color: colors.white }]}>{rank}</Txt>
      <View style={s.avatar}>
        {head ? (
          <Image source={{ uri: iconPath(head) }} style={StyleSheet.absoluteFill} accessibilityIgnoresInvertColors />
        ) : (
          <Txt style={{ fontFamily: fonts.display, fontSize: 16 }}>
            {handle.slice(0, 1).toUpperCase()}
          </Txt>
        )}
      </View>
      <View style={{ flex: 1 }}>
        <Txt style={{ fontSize: 17 }} numberOfLines={1}>
          {me ? "You" : name || handle}
        </Txt>
      </View>
      {crown ? <CrownIcon size={18} color={colors.gold} /> : null}
      <Txt style={s.score}>{score}</Txt>
    </Pressable>
  );
}

/** A full leaderboard with the "how far to the next place" line on top. */
/** Hunter heads for a list of handles (friends and public players), loaded after the list shows. */
export function useHeads(handles: string[]) {
  const [heads, setHeads] = useState<Map<string, string>>(new Map());
  const key = handles.join(",");
  useEffect(() => {
    let live = true;
    getHeads(key ? key.split(",") : [])
      .then((m) => live && setHeads(m))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [key]);
  return heads;
}

/** The shape of a hunter's picture. */
const ART = 1530 / 2720;
const STEPS = [
  { at: 1, step: 78, tall: 172 },
  { at: 0, step: 118, tall: 206 },
  { at: 2, step: 62, tall: 162 },
];

/** The top three as their hunters, standing on lit steps. Only first place is fully lit. */
function TopThree({ rows, metric }: { rows: BoardRow[]; metric: BoardMetric }) {
  const key = rows
    .slice(0, 3)
    .map((r) => r.handle)
    .join(",");
  const figures = useLoad(() => getFigures(key.split(",")), [key]);
  return (
    <View style={{ flexDirection: "row", alignItems: "flex-end", gap: 4, marginTop: 4, marginBottom: 6 }}>
      {STEPS.map(({ at, step, tall }, i) => {
        const r = rows[at]!;
        const art = (figures.data ?? new Map<string, Figure>()).get(r.handle)?.full;
        return (
          <Animated.View key={r.handle} entering={rise(cascade(i, 60))} style={{ flex: 1 }}>
            <Pressable
              onPress={() => openHunter(r.handle, r.me)}
              accessibilityRole="button"
              accessibilityLabel={`${r.rank}. ${r.me ? "You" : r.handle}, ${r.score} ${unit(metric, r.score)}`}
              style={{ alignItems: "center" }}
            >
              {art ? (
                <Image source={{ uri: art }} style={{ height: tall, width: tall * ART, marginBottom: -8 }} resizeMode="contain" accessibilityIgnoresInvertColors />
              ) : (
                <View style={s.initial}>
                  <Txt v="title">{r.handle.slice(0, 1).toUpperCase()}</Txt>
                </View>
              )}
              <LinearGradient colors={at === 0 ? ["#D94600", "#7D0E02"] : ["#4B1A0A", "#170C08"]} style={[s.step, { height: step }]}>
                <Txt style={{ fontFamily: fonts.display, fontSize: 24, lineHeight: 27 }}>{r.score}</Txt>
                <Txt style={{ fontFamily: fonts.bodyMedium, fontSize: 14 }} numberOfLines={1}>
                  {r.me ? "You" : r.handle}
                </Txt>
              </LinearGradient>
            </Pressable>
          </Animated.View>
        );
      })}
    </View>
  );
}

/** The leaderboard: three hunters on steps, how far you are from the next place, then everyone else. */
export function BoardList({ board }: { board: Board }) {
  const me = board.me;
  const top = board.rows.length >= 3;
  const rest = top ? board.rows.slice(3) : board.rows;
  const heads = useHeads(rest.map((r) => r.handle));
  const meShown = board.rows.some((r) => r.me);
  const chase =
    me && !me.ranked
      ? "Only you can see your place. Turn on Public profile in Settings to join the race."
      : me && me.rank === 1 && me.score > 0
        ? "You're top of this board. Hold on to it."
        : me && me.to_next && me.next_handle
          ? `${me.to_next} more ${unit(board.metric, me.to_next)} ${me.to_next === 1 ? "takes" : "take"} you past ${me.next_handle}.`
          : null;
  return (
    <View style={{ gap: 6 }}>
      {top ? <TopThree rows={board.rows} metric={board.metric} /> : null}
      {chase ? <Txt style={{ color: "#EBD9CD", marginVertical: 8 }}>{chase}</Txt> : null}
      {rest.map((r, i) => (
        <Animated.View key={`${r.handle}-${r.rank}`} entering={rise(cascade(i, top ? 160 : 0, 10))}>
          <RankRow {...r} head={heads.get(r.handle)} suffix={unit(board.metric, r.score)} />
        </Animated.View>
      ))}
      {me && !meShown ? <RankRow rank={me.rank} handle="you" name={null} score={me.score} me suffix={unit(board.metric, me.score)} /> : null}
    </View>
  );
}

/** A club's crown race: who holds it, and how many visits the player needs. */
export function CrownCard({ board, compact }: { board: CrownBoard; compact?: boolean }) {
  const me = board.me;
  const holder = board.holder;
  const headline = me?.holds
    ? "You hold the crown"
    : holder
      ? `@${holder.handle} holds the crown`
      : "Nobody holds the crown yet";
  const span = board.monthly ? "this month" : `in ${board.window_days} days`;
  const sub = me?.holds
    ? `${me.visits} ${me.visits === 1 ? "visit" : "visits"} ${span}. Keep coming back to hold it.`
    : me && me.to_crown > 0
      ? `${me.to_crown} more ${me.to_crown === 1 ? "visit" : "visits"} ${span} ${holder ? "takes it" : "claims it"}.`
      : holder
        ? `${holder.visits} visits ${board.monthly ? "this month" : `in the last ${board.window_days} days`}.`
        : `Most visits ${span} wins it (${board.min_visits} minimum).`;
  return (
    <Panel glow={!!me?.holds} style={{ gap: 10 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
        <View style={s.crownBadge}>
          <CrownIcon size={22} color={me?.holds ? colors.black : colors.gold} />
        </View>
        <View style={{ flex: 1 }}>
          <Kicker>Club crown</Kicker>
          <Txt v="h2">{headline}</Txt>
          <Txt v="small" style={{ color: colors.white }}>
            {sub}
          </Txt>
        </View>
      </View>
      {!compact && board.rows.length ? (
        <View style={{ gap: 6 }}>
          {board.rows.slice(0, 5).map((r) => (
            <RankRow key={r.handle} {...r} score={r.visits} suffix={r.visits === 1 ? "visit" : "visits"} />
          ))}
        </View>
      ) : null}
    </Panel>
  );
}

/** Friend or home-town activity. Days only, never times. */
export function FeedList({ items }: { items: FeedItem[] }) {
  const heads = useHeads(items.map((it) => it.handle));
  return (
    <View style={{ gap: 8 }}>
      {items.map((it, i) => (
        <Animated.View
          key={`${it.handle}-${it.kind}-${it.title}-${i}`}
          entering={rise(cascade(i, 0, 10))}
        >
          <Pressable
            disabled={!it.club_slug}
            onPress={() => it.club_slug && router.push(`/club/${it.club_slug}`)}
            accessibilityRole={it.club_slug ? "link" : undefined}
          >
            <Panel style={s.feedRow}>
              <Pressable style={s.avatar} onPress={() => openHunter(it.handle)} accessibilityRole="button" accessibilityLabel={`@${it.handle}'s profile`} hitSlop={6}>
                {heads.get(it.handle) ? (
                  <Image source={{ uri: iconPath(heads.get(it.handle)!) }} style={StyleSheet.absoluteFill} accessibilityIgnoresInvertColors />
                ) : (
                  <Txt style={{ fontFamily: fonts.display, fontSize: 16 }}>
                    {it.handle.slice(0, 1).toUpperCase()}
                  </Txt>
                )}
              </Pressable>
              <View style={{ flex: 1 }}>
                <Txt style={{ fontSize: 15 }}>
                  <Txt style={{ fontFamily: fonts.bodyBold, fontSize: 15 }} onPress={() => openHunter(it.handle)} suppressHighlighting>@{it.handle}</Txt>
                  {it.kind === "bagged" ? " bagged " : " finished "}
                  <Txt style={{ fontFamily: fonts.bodyBold, fontSize: 15 }}>{it.title}</Txt>
                  {it.kind === "bagged" && it.n ? `. Club ${it.n}.` : "."}
                </Txt>
                <Txt v="small">{dayLabel(it.day)}</Txt>
              </View>
            </Panel>
          </Pressable>
        </Animated.View>
      ))}
    </View>
  );
}

const s = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 62, paddingVertical: 9, paddingHorizontal: 16, borderRadius: 22, overflow: "hidden" },
  rank: { fontSize: 17, width: 28, color: colors.grey },
  score: { fontFamily: fonts.display, fontSize: 20, minWidth: 28, textAlign: "right" },
  step: { alignSelf: "stretch", borderTopLeftRadius: 20, borderTopRightRadius: 20, borderBottomLeftRadius: 8, borderBottomRightRadius: 8, paddingTop: 9, paddingHorizontal: 6, alignItems: "center" },
  initial: { width: 72, height: 72, borderRadius: 36, marginBottom: 10, backgroundColor: "#2C1A13", alignItems: "center", justifyContent: "center" },
  avatar: { width: 44, height: 44, borderRadius: 22, backgroundColor: "#2C1A13", alignItems: "center", justifyContent: "center", overflow: "hidden" },
  crownBadge: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: colors.panel2,
    alignItems: "center",
    justifyContent: "center",
  },
  feedRow: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 12 },
});
