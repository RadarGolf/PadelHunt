import { router } from "expo-router";
import { useEffect, useState } from "react";
import { Image, Pressable, StyleSheet, View } from "react-native";
import Animated from "react-native-reanimated";
import { cascade, rise } from "@/ui/motion";
import { LinearGradient } from "expo-linear-gradient";
import { dayLabel, getFigures, useLoad, type Board, type BoardMetric, type BoardRow, type CrownBoard, type FeedItem, type Figure, type Friend } from "@/lib/data";
import { getHeads } from "@/lib/character";
import { iconPath } from "@/lib/pictures";
import { stripWords } from "@/lib/board-words";
import { openHunter } from "@/lib/hunter";
import { CrownIcon, FriendsIcon } from "@/ui/icons";
import { Kicker, Panel, Txt, tap } from "@/ui/kit";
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

/** Your place in your town, at the top of Quests. Opens the leaderboard (Sam, 23 Dec). */
export function BoardStrip({ board }: { board: Board }) {
  const mine = board.rows.find((r) => r.me)?.handle;
  const heads = useHeads(mine ? [mine] : []);
  const head = mine ? heads.get(mine) : undefined;
  const [title, line] = stripWords(board);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${title}. ${line}`}
      accessibilityHint={board.needs_home ? "Opens the town list" : "Opens the leaderboard"}
      onPress={() => {
        tap();
        router.push(board.needs_home ? "/home-town" : "/friends");
      }}
      style={({ pressed }) => [s.strip, { transform: [{ scale: pressed ? 0.98 : 1 }] }]}
    >
      <LinearGradient colors={["#C10801", "#CC4400"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={StyleSheet.absoluteFill} />
      {head ? (
        <View style={s.avatar}>
          <Image source={{ uri: iconPath(head) }} style={StyleSheet.absoluteFill} accessibilityIgnoresInvertColors />
        </View>
      ) : null}
      <View style={{ flex: 1 }}>
        <Txt v="h2" numberOfLines={1}>
          {title}
        </Txt>
        <Txt style={{ fontSize: 15 }} numberOfLines={1}>
          {line}
        </Txt>
      </View>
      <View style={s.pill}>
        <Txt style={{ fontFamily: fonts.bodySemi, fontSize: 15, color: colors.black }}>{board.needs_home ? "Pick" : "See board"}</Txt>
      </View>
    </Pressable>
  );
}

/** Your friends, on Me. Opens the Friends page on your list, or on Latest when there's news. */
export function FriendsRow({ mates, waiting, latest }: { mates: Friend[]; waiting: number; latest: FeedItem | null }) {
  const faces = mates.slice(0, 3).map((f) => f.handle);
  const heads = useHeads(faces);
  const line = waiting
    ? `${waiting} friend ${waiting === 1 ? "request" : "requests"}`
    : latest
    ? `${latest.handle} ${latest.kind === "bagged" ? "got a new coin" : "finished a quest"}`
    : mates.length
      ? `${mates.length} ${mates.length === 1 ? "friend" : "friends"} hunting with you`
      : "Add the people you play with";
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Friends. ${line}`}
      accessibilityHint="Opens your friends"
      onPress={() => {
        tap();
        router.push({ pathname: "/friends", params: { tab: !waiting && latest ? "feed" : "friends" } });
      }}
      style={({ pressed }) => [s.strip, { backgroundColor: colors.card, transform: [{ scale: pressed ? 0.98 : 1 }] }]}
    >
      {faces.length ? (
        <View style={{ flexDirection: "row" }}>
          {faces.map((h, i) => (
            <View key={h} style={[s.avatar, s.face, i > 0 && { marginLeft: -16 }]}>
              {heads.get(h) ? (
                <Image source={{ uri: iconPath(heads.get(h)!) }} style={StyleSheet.absoluteFill} accessibilityIgnoresInvertColors />
              ) : (
                <Txt style={{ fontFamily: fonts.display, fontSize: 16 }}>{h.slice(0, 1).toUpperCase()}</Txt>
              )}
            </View>
          ))}
        </View>
      ) : (
        <FriendsIcon color={colors.sand} size={26} />
      )}
      <View style={{ flex: 1 }}>
        <Txt v="h2" numberOfLines={1}>
          Friends
        </Txt>
        <Txt style={{ fontSize: 15, color: colors.sand }} numberOfLines={1}>
          {line}
        </Txt>
      </View>
      {waiting ? (
        <View style={[s.pill, { backgroundColor: colors.orangeHot }]}>
          <Txt style={{ fontFamily: fonts.bodySemi, fontSize: 15, color: colors.black }}>Answer</Txt>
        </View>
      ) : null}
    </Pressable>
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
  strip: { flexDirection: "row", alignItems: "center", gap: 14, minHeight: 74, paddingVertical: 12, paddingLeft: 18, paddingRight: 14, borderRadius: 26, overflow: "hidden" },
  pill: { height: 38, borderRadius: 19, paddingHorizontal: 14, justifyContent: "center", backgroundColor: colors.white },
  face: { borderWidth: 2, borderColor: colors.card },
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
