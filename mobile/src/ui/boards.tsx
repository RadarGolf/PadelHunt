import { router } from "expo-router";
import { useEffect, useState } from "react";
import { Image, Pressable, StyleSheet, View } from "react-native";
import Animated from "react-native-reanimated";
import { cascade, rise } from "@/ui/motion";
import { dayLabel, type Board, type BoardMetric, type CrownBoard, type FeedItem } from "@/lib/data";
import { getHeads } from "@/lib/character";
import { openHunter } from "@/lib/hunter";
import { CrownIcon } from "@/ui/icons";
import { Kicker, Panel, Txt } from "@/ui/kit";
import { colors, fonts, radius } from "@/theme";

const UNIT: Record<BoardMetric, [string, string]> = {
  clubs: ["club", "clubs"],
  visits: ["visit", "visits"],
  crowns: ["crown", "crowns"],
};
export const unit = (metric: BoardMetric, n: number) => (n === 1 ? UNIT[metric][0] : UNIT[metric][1]);

/** One rank row: position, avatar letter, handle, score. The player's own row is outlined. */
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
      style={[s.row, me && s.rowMe]}
      onPress={() => openHunter(handle, me)}
      accessibilityRole="button"
      accessibilityLabel={`${rank}. ${me ? "You" : `@${handle}`}, ${score} ${suffix}${crown ? ", holds the crown" : ""}`}
      accessibilityHint={me ? "Opens Me" : "Opens their profile"}
    >
      <Txt style={[s.rank, rank <= 3 && { color: colors.orange }]}>{rank}</Txt>
      <View style={[s.avatar, me && { backgroundColor: colors.orange }]}>
        {head ? (
          <Image source={{ uri: head }} style={StyleSheet.absoluteFill} accessibilityIgnoresInvertColors />
        ) : (
          <Txt style={{ fontFamily: fonts.display, fontSize: 14, color: me ? colors.black : colors.white }}>
            {handle.slice(0, 1).toUpperCase()}
          </Txt>
        )}
      </View>
      <View style={{ flex: 1 }}>
        <Txt v="h2" style={{ fontSize: 15 }} numberOfLines={1}>
          {me ? "You" : name || `@${handle}`}
        </Txt>
        {!me && name ? (
          <Txt v="small" numberOfLines={1}>
            @{handle}
          </Txt>
        ) : null}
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

export function BoardList({ board }: { board: Board }) {
  const me = board.me;
  const heads = useHeads(board.rows.map((r) => r.handle));
  const meShown = board.rows.some((r) => r.me);
  return (
    <View style={{ gap: 8 }}>
      {me && me.rank > 1 && me.to_next ? (
        <Panel glow style={{ gap: 2 }}>
          <Txt v="h2">
            You&apos;re #{me.rank}
            {board.area && board.scope === "town" ? ` in ${board.area}` : ""}
          </Txt>
          <Txt v="small" style={{ color: colors.white }}>
            {me.to_next} {unit(board.metric, me.to_next)} takes you past @{me.next_handle}.
          </Txt>
        </Panel>
      ) : me && me.rank === 1 && me.score > 0 ? (
        <Panel glow>
          <Txt v="h2">You&apos;re top of this board. Hold on to it.</Txt>
        </Panel>
      ) : null}
      {me && !me.ranked ? (
        <Txt v="small">
          Your profile is private, so only you can see your place. Turn on Public profile in Settings to join
          the race.
        </Txt>
      ) : null}
      {board.rows.map((r, i) => (
        <Animated.View key={`${r.handle}-${r.rank}`} entering={rise(cascade(i, 0, 10))}>
          <RankRow {...r} head={heads.get(r.handle)} suffix={unit(board.metric, r.score)} />
        </Animated.View>
      ))}
      {me && !meShown ? (
        <RankRow
          rank={me.rank}
          handle="you"
          name={null}
          score={me.score}
          me
          suffix={unit(board.metric, me.score)}
        />
      ) : null}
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
                  <Image source={{ uri: heads.get(it.handle) }} style={StyleSheet.absoluteFill} accessibilityIgnoresInvertColors />
                ) : (
                  <Txt style={{ fontFamily: fonts.display, fontSize: 14, color: colors.white }}>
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
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: radius.md,
    backgroundColor: colors.panel,
    borderWidth: 1,
    borderColor: colors.line,
  },
  rowMe: { borderColor: colors.orange },
  rank: { fontFamily: fonts.monoMedium, fontSize: 14, width: 28, color: colors.grey },
  score: { fontFamily: fonts.display, fontSize: 18, color: colors.white, minWidth: 28, textAlign: "right" },
  avatar: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: colors.greyDark,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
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
