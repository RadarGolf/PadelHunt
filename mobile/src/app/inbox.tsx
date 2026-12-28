import { router } from "expo-router";
import { useEffect, useState, type ReactNode } from "react";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import Animated from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { getFigures, getFriends, getInbox, markNotificationsRead, respondFriend, useLoad, type Friend, type InboxNote } from "@/lib/data";
import { openHunter } from "@/lib/hunter";
import { openLink } from "@/lib/nav";
import { BackButton, Face } from "@/ui/club";
import { useTopRoom } from "@/ui/club-page";
import { BellIcon, GiftIcon } from "@/ui/club-icons";
import { MetalCoin, initialsOf } from "@/ui/coin";
import { BoltIcon, CalendarIcon, CheckIcon, FriendsIcon } from "@/ui/icons";
import { ErrorNote, Loading, Txt, tap } from "@/ui/kit";
import { Ember, Pool } from "@/ui/light";
import { cascade, rise } from "@/ui/motion";
import { Crown } from "@/ui/podium";
import { noWidow } from "@/ui/quest";
import { colors, fonts } from "@/theme";

const TZ = { timeZone: "Europe/London" } as const;
const dayOf = (d: Date) => d.toLocaleDateString("en-GB", TZ);
const GROUPS = ["Today", "This week", "Earlier"] as const;
type Group = (typeof GROUPS)[number];

/** Which part of the inbox something belongs in, and how its time reads there: "9:12", "Sat" or "1 Dec". */
function when(iso: string): { group: Group; time: string } {
  const d = new Date(iso);
  if (dayOf(d) === dayOf(new Date())) return { group: "Today", time: d.toLocaleTimeString("en-GB", { ...TZ, hour: "numeric", minute: "2-digit" }) };
  if (Date.now() - d.getTime() < 6 * 86_400_000) return { group: "This week", time: d.toLocaleDateString("en-GB", { ...TZ, weekday: "short" }) };
  return { group: "Earlier", time: d.toLocaleDateString("en-GB", { ...TZ, day: "numeric", month: "short" }) };
}

const slugOf = (url: string | null) => url?.match(/^\/club\/([^/]+)/)?.[1]?.replace(/-/g, " ") ?? "";

function Sign({ n }: { n: InboxNote }) {
  if (n.kind.startsWith("crown")) return <Crown size={34} />;
  if (n.kind === "club_joined") return <MetalCoin size={50} tier={null} initials={slugOf(n.url) ? initialsOf(slugOf(n.url)) : undefined} />;
  const prize = n.kind.startsWith("prize");
  return (
    <View style={[s.disc, prize && { backgroundColor: colors.orange }]}>
      {prize ? <GiftIcon size={23} color={colors.black} /> : n.kind === "friend_accepted" ? <FriendsIcon size={22} color={colors.white} /> : n.kind === "report_fixed" ? <CheckIcon size={22} color={colors.white} /> : n.kind.startsWith("event_") ? <CalendarIcon size={22} color={colors.white} /> : n.kind.startsWith("court_") ? <BoltIcon size={22} color={colors.white} /> : n.kind.startsWith("crew_") ? <FriendsIcon size={22} color={colors.white} /> : <BellIcon size={21} color={colors.white} />}
    </View>
  );
}

/** Everything the app has told the player, so nothing is lost when push is off. New things are lit from the edge. */
export default function Inbox() {
  const insets = useSafeAreaInsets();
  const top = useTopRoom();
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
          <Row lit={!st || st === "wait" || st === "failed"} time={time} sign={<Face handle={f.handle} head={f.head} size={48} />} onSign={() => openHunter(f.handle)} signLabel={`See ${name}'s profile`}>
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
            <Txt style={[s.title, n.read && { color: "#DDD4CE" }]}>{noWidow(n.title ?? "")}</Txt>
            {n.body ? <Txt style={[s.body, n.read && { color: "#B3ABA6" }]}>{noWidow(n.body)}</Txt> : null}
          </Row>
        </Pressable>
      ),
    })),
  ].sort((a, b) => b.at.localeCompare(a.at));
  const ready = !!notes.data && !asks.loading;

  return (
    <View style={{ flex: 1, backgroundColor: colors.black }}>
      <Ember />
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingTop: top, paddingBottom: insets.bottom + 40, paddingHorizontal: 16 }}>
        <Txt v="display" accessibilityRole="header">
          Inbox
        </Txt>
        {notes.error ? (
          <View style={{ marginTop: 18 }}>
            <ErrorNote message={notes.error} onRetry={notes.reload} />
          </View>
        ) : !notes.data ? (
          <Loading />
        ) : ready && !items.length ? (
          <Txt style={{ fontSize: 17, lineHeight: 24, color: "#EBD9CD", marginTop: 8 }}>{noWidow("All quiet. New clubs, Crown races and prizes land here.")}</Txt>
        ) : null}
        {notes.data
          ? GROUPS.map((g) => {
              const here = items.map((i) => ({ ...i, ...when(i.at) })).filter((i) => i.group === g);
              return here.length ? (
                <View key={g}>
                  <Txt accessibilityRole="header" style={s.group}>
                    {g}
                  </Txt>
                  {here.map((i, k) => (
                    <Animated.View key={i.key} entering={rise(cascade(k))}>
                      {i.node(i.time)}
                    </Animated.View>
                  ))}
                </View>
              ) : null;
            })
          : null}
      </ScrollView>
      <BackButton onPress={() => (router.canGoBack() ? router.back() : router.replace("/me"))} />
    </View>
  );
}

function Row({ lit, time, sign, onSign, signLabel, children }: { lit: boolean; time: string; sign: ReactNode; onSign?: () => void; signLabel?: string; children: ReactNode }) {
  return (
    <View style={s.row}>
      {lit ? (
        <>
          <Pool colour="#F16001" strength={0.5} width={180} height={130} style={{ left: -106, top: "50%", marginTop: -65 }} />
          <View pointerEvents="none" style={{ position: "absolute", left: -16, top: 10, bottom: 10, width: 4, borderTopRightRadius: 4, borderBottomRightRadius: 4, backgroundColor: "#FF7A24" }} />
        </>
      ) : null}
      <Pressable disabled={!onSign} onPress={onSign} accessible={!!onSign} accessibilityRole="button" accessibilityLabel={signLabel} style={s.sign}>
        {sign}
      </Pressable>
      <View style={{ flex: 1 }}>{children}</View>
      <Txt style={{ fontSize: 14, lineHeight: 22, color: "#CBBFB8" }}>{time}</Txt>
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
  group: { fontSize: 15.5, lineHeight: 21, color: "#CBBFB8", marginTop: 24, marginBottom: 4 },
  row: { flexDirection: "row", gap: 14, paddingVertical: 14 },
  sign: { width: 50, minHeight: 48, alignItems: "center", justifyContent: "center", alignSelf: "flex-start" },
  disc: { width: 48, height: 48, borderRadius: 24, alignItems: "center", justifyContent: "center", backgroundColor: colors.panel2 },
  title: { fontFamily: fonts.bodySemi, fontSize: 17, lineHeight: 22, letterSpacing: -0.2 },
  body: { fontSize: 15.5, lineHeight: 21, color: "#E3D8D1", marginTop: 2 },
  small: { height: 44, paddingHorizontal: 20, borderRadius: 22, justifyContent: "center" },
});
