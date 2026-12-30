import { useEffect, useState, type ReactNode } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import Animated from "react-native-reanimated";
import { getFigures, getFriends, getInbox, markNotificationsRead, respondFriend, useLoad, type Friend, type InboxNote } from "@/lib/data";
import { openHunter } from "@/lib/hunter";
import { openLink } from "@/lib/nav";
import { useNow } from "@/lib/now";
import { agoShort } from "@/lib/when-words";
import { Face } from "@/ui/club";
import { BellIcon, ClockIcon, GiftIcon, ScanFrameIcon } from "@/ui/club-icons";
import { MetalCoin, initialsOf } from "@/ui/coin";
import { BoltIcon, CalendarIcon, CheckIcon, FriendsIcon, TrophyIcon } from "@/ui/icons";
import { ErrorNote, Loading, Txt, tap } from "@/ui/kit";
import { cascade, rise } from "@/ui/motion";
import { Hot, Page } from "@/ui/Page";
import { SAND, SOFT } from "@/ui/plan";
import { Crown } from "@/ui/podium";
import { noWidow } from "@/ui/quest";
import { colors, fonts } from "@/theme";

/** Which icon each kind of news gets, by how its name starts. The first match wins. */
const SIGNS: [string, (p: { size: number; color: string }) => ReactNode][] = [
  ["crew_match_score", TrophyIcon],
  ["crew_match_time", CalendarIcon],
  ["crew_match_booked", CalendarIcon],
  ["crew_match_unscanned", ScanFrameIcon],
  ["crew_match_soon", ScanFrameIcon],
  ["crew_match_unplayed", ClockIcon],
  ["crew_match_off", CalendarIcon],
  ["crew_match", TrophyIcon],
  ["crew_level", TrophyIcon],
  ["crew_season", TrophyIcon],
  ["league", TrophyIcon],
  ["season", TrophyIcon],
  ["game_score", ClockIcon],
  ["game_soon", ScanFrameIcon],
  ["game_on", ScanFrameIcon],
  ["event_soon", ScanFrameIcon],
  ["event_last_call", ScanFrameIcon],
  ["game", CalendarIcon],
  ["event", CalendarIcon],
  ["court", BoltIcon],
  ["crew", FriendsIcon],
  ["friend", FriendsIcon],
  ["prize", GiftIcon],
  ["report", CheckIcon],
];
const slugOf = (url: string | null) => url?.match(/^\/club\/([^/]+)/)?.[1]?.replace(/-/g, " ") ?? "";

function Sign({ n }: { n: InboxNote }) {
  if (n.head) return <Face handle="?" head={n.head} size={44} ground="#7A3216" />;
  if (n.kind.startsWith("crown")) return <Crown size={34} />;
  if (n.kind === "club_joined") return <MetalCoin size={46} tier={null} initials={slugOf(n.url) ? initialsOf(slugOf(n.url)) : undefined} club={n.url?.match(/^\/club\/([^/?]+)/)?.[1]} />;
  const Icon = SIGNS.find(([k]) => n.kind.startsWith(k))?.[1] ?? BellIcon;
  return (
    <Hot style={{ width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center" }}>
      <Icon size={20} color={colors.white} />
    </Hot>
  );
}

/** Everything the app has told the player, so nothing is lost when push is off. New things sit on a warmer card. */
export default function Inbox() {
  const now = useNow();
  const notes = useLoad(getInbox);
  const asks = useLoad(async () => {
    const list = (await getFriends().catch(() => [] as Friend[])).filter((f) => f.state === "incoming");
    const heads = await getFigures(list.map((f) => f.handle));
    return list.map((f) => ({ ...f, head: heads.get(f.handle)?.head ?? null }));
  });
  const [said, setSaid] = useState<Record<string, "yes" | "no" | "wait" | "failed">>({});
  // Requests waiting for an answer have their own rows, with the buttons on them.
  const all = notes.data ?? [];
  const list = all.filter((n) => n.kind !== "friend_request");

  // Opening the inbox reads everything in it.
  const unread = all.some((n) => !n.read);
  useEffect(() => {
    if (unread) markNotificationsRead(null).catch(() => {});
  }, [unread]);

  const answer = async (f: Friend, yes: boolean) => {
    tap(yes ? "success" : "light");
    setSaid((x) => ({ ...x, [f.userId]: "wait" }));
    try {
      await respondFriend(f.userId, yes);
      setSaid((x) => ({ ...x, [f.userId]: yes ? "yes" : "no" }));
    } catch {
      setSaid((x) => ({ ...x, [f.userId]: "failed" }));
    }
  };

  const items: { at: string; key: string; node: (time: string) => ReactNode }[] = [
    ...(asks.data ?? []).map((f) => {
      const name = f.displayName || `@${f.handle}`;
      const st = said[f.userId];
      return {
        at: f.since,
        key: `f${f.userId}`,
        node: (time: string) => (
          <Row lit={!st || st === "wait" || st === "failed"} time={time} sign={<Face handle={f.handle} head={f.head} size={44} />} onSign={() => openHunter(f.handle)} signLabel={`See ${name}'s profile`}>
            <Txt style={s.title}>{st === "yes" ? `You and ${name} are friends` : st === "no" ? `You said not now to ${name}` : `${name} wants to be friends`}</Txt>
            {st === "failed" ? <Txt style={s.body}>That didn&apos;t send. Try again.</Txt> : null}
            {st === "yes" || st === "no" ? null : (
              <View style={{ flexDirection: "row", gap: 8, marginTop: 10, opacity: st === "wait" ? 0.5 : 1 }}>
                <Small label="Accept" main off={st === "wait"} onPress={() => answer(f, true)} />
                <Small label="Not now" off={st === "wait"} onPress={() => answer(f, false)} />
              </View>
            )}
          </Row>
        ),
      };
    }),
    ...list.map((n) => ({
      at: n.created_at,
      key: `n${n.id}`,
      node: (time: string) => (
        <Pressable
          disabled={!n.url}
          accessibilityRole={n.url ? "button" : "text"}
          accessibilityLabel={`${n.read ? "" : "New. "}${n.title ?? ""}. ${n.body ?? ""} ${time}`}
          onPress={() => {
            tap();
            if (n.url) openLink(n.url);
          }}
          style={({ pressed }) => ({ opacity: pressed ? 0.75 : 1 })}
        >
          <Row lit={!n.read} time={time} sign={<Sign n={n} />}>
            <Txt style={s.title}>{noWidow(n.title ?? "")}</Txt>
            {n.body ? <Txt style={s.body}>{noWidow(n.body)}</Txt> : null}
          </Row>
        </Pressable>
      ),
    })),
  ].sort((a, b) => b.at.localeCompare(a.at));
  const ready = !!notes.data && !asks.loading;

  return (
    <Page title="Notifications" home="/me">
      {notes.error ? <ErrorNote message={notes.error} onRetry={notes.reload} /> : !notes.data ? <Loading /> : null}
      {ready && !items.length ? <Txt style={{ textAlign: "center", color: SOFT, marginTop: 40 }}>All quiet for now</Txt> : null}
      {notes.data ? (
        <View style={{ gap: 8, marginTop: 4 }}>
          {items.map((i, k) => (
            <Animated.View key={i.key} entering={rise(cascade(k, 0, 8))}>
              {i.node(agoShort(i.at, now))}
            </Animated.View>
          ))}
        </View>
      ) : null}
    </Page>
  );
}

function Row({ lit, time, sign, onSign, signLabel, children }: { lit: boolean; time: string; sign: ReactNode; onSign?: () => void; signLabel?: string; children: ReactNode }) {
  return (
    <View style={[s.row, lit && { backgroundColor: "#2F1B13" }]}>
      <Pressable disabled={!onSign} onPress={onSign} accessible={!!onSign} accessibilityRole="button" accessibilityLabel={signLabel} style={s.sign}>
        {sign}
      </Pressable>
      <View style={{ flex: 1 }}>{children}</View>
      <Txt style={{ fontSize: 14, color: "#CBBFB8" }}>{time}</Txt>
    </View>
  );
}

function Small({ label, main, off, onPress }: { label: string; main?: boolean; off?: boolean; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={off}
      onPress={onPress}
      style={({ pressed }) => [s.small, { backgroundColor: main ? colors.white : "rgba(255,255,255,0.14)", transform: [{ scale: pressed ? 0.96 : 1 }] }]}
    >
      <Txt style={{ fontFamily: fonts.bodySemi, color: main ? colors.black : colors.white }}>{label}</Txt>
    </Pressable>
  );
}

const s = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 13, minHeight: 70, paddingVertical: 11, paddingLeft: 12, paddingRight: 16, borderRadius: 26, backgroundColor: colors.card },
  sign: { width: 46, alignItems: "center", justifyContent: "center" },
  title: { fontFamily: fonts.bodySemi, fontSize: 16.5, lineHeight: 21 },
  body: { fontSize: 14.5, lineHeight: 19, color: SAND, marginTop: 1 },
  small: { height: 44, paddingHorizontal: 20, borderRadius: 22, justifyContent: "center" },
});
