import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { Image, Pressable, ScrollView, Share, StyleSheet, TextInput, View } from "react-native";
import Animated from "react-native-reanimated";
import { cascade, rise } from "@/ui/motion";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { openHunter } from "@/lib/hunter";
import { useAuth } from "@/lib/auth";
import { env } from "@/lib/env";
import { setRequests } from "@/lib/requests";
import {
  getFeed,
  getFriends,
  getInviteCode,
  getLeaderboard,
  respondFriend,
  sendFriendRequest,
  useLoad,
  type BoardMetric,
  type BoardPeriod,
  type BoardScope,
} from "@/lib/data";
import { BoardList, FeedList, useHeads } from "@/ui/boards";
import { QuestCoin } from "@/ui/coin";
import { BackHeader } from "@/ui/Header";
import { FilterIcon } from "@/ui/icons";
import { Button, Chip, Empty, ErrorNote, Kicker, Loading, Panel, Txt, tap } from "@/ui/kit";
import { Lift, Segments } from "@/ui/Lift";
import { Ember, Glass } from "@/ui/light";
import { colors, fonts, radius } from "@/theme";

type Tab = "feed" | "boards" | "friends";

/** Opened from the friends row on Me and the leaderboard strip on Quests, each on its own part (Sam, 23 Dec). */
export default function FriendsScreen() {
  const { tab: from } = useLocalSearchParams<{ tab?: string }>();
  const insets = useSafeAreaInsets();
  const { session } = useAuth();
  const friends = useLoad(() => (session ? getFriends() : Promise.resolve([])), [session?.user.id]);
  const [handle, setHandle] = useState("");
  const [note, setNote] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [tab, setTab] = useState<Tab>(from === "friends" || from === "feed" ? from : "boards");
  const heads = useHeads((friends.data ?? []).map((f) => f.handle));

  const all = friends.data ?? [];
  const asks = friends.data ? friends.data.filter((f) => f.state === "incoming").length : null;
  useEffect(() => {
    if (asks != null) setRequests(asks);
  }, [asks]);

  if (!session) {
    return (
      <View style={s.fill}>
        <Ember shift={60} />
        <BackHeader title="Friends" clear />
        <View style={{ paddingHorizontal: 16, paddingTop: 10 }}>
        <Panel style={{ gap: 12, alignItems: "center", paddingVertical: 28 }}>
          <QuestCoin slug="ooo-friends" size={88} />
          <Txt v="h2" style={{ textAlign: "center" }}>
            Hunt with your friends
          </Txt>
          <Txt v="small" style={{ textAlign: "center" }}>
            Add friends to see who&apos;s bagged what and race them to new clubs.
          </Txt>
          <Button
            label="Sign in or join"
            style={{ alignSelf: "stretch" }}
            onPress={() => router.push("/sign-in")}
          />
        </Panel>
        </View>
      </View>
    );
  }

  const incoming = all.filter((f) => f.state === "incoming");
  const outgoing = all.filter((f) => f.state === "outgoing");
  const mates = all.filter((f) => f.state === "friend");

  const add = async () => {
    setBusy(true);
    setNote(await sendFriendRequest(handle));
    setBusy(false);
    setHandle("");
    friends.reload();
  };

  const invite = async () => {
    const code = await getInviteCode();
    const url = code ? `${env.siteUrl}/invite/${code}` : env.siteUrl;
    Share.share({ message: `Come hunt padel clubs with me on PadelHunt: ${url}` }).catch(() => {});
  };

  const answer = async (id: string, accept: boolean) => {
    try {
      await respondFriend(id, accept);
    } finally {
      friends.reload();
    }
  };

  return (
    <View style={s.fill}>
    <Ember shift={60} />
    <BackHeader title="Friends" clear />
    <ScrollView
      style={{ flex: 1 }}
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={{
        paddingTop: 6,
        paddingBottom: insets.bottom + 32,
        paddingHorizontal: 16,
        gap: 14,
      }}
    >
      <View style={{ flexDirection: "row", gap: 8, marginBottom: 6 }} accessibilityRole="tablist">
        <Chip label="Leaderboard" active={tab === "boards"} onPress={() => setTab("boards")} />
        <Chip label="Latest" active={tab === "feed"} onPress={() => setTab("feed")} />
        <Chip
          label={incoming.length ? `Friends, ${incoming.length} new` : "Friends"}
          active={tab === "friends"}
          onPress={() => setTab("friends")}
        />
      </View>

      {tab === "feed" ? <FeedTab hasFriends={mates.length > 0} onInvite={invite} /> : null}
      {tab === "boards" ? <BoardsTab /> : null}

      {tab === "friends" ? (
        <>
          <Txt v="display" accessibilityRole="header">
            {mates.length ? `${mates.length} ${mates.length === 1 ? "friend" : "friends"}` : "Your friends"}
          </Txt>
          <Panel style={{ gap: 10 }}>
            <Kicker>Add a friend</Kicker>
            <View style={{ flexDirection: "row", gap: 8 }}>
              <TextInput
                value={handle}
                onChangeText={setHandle}
                placeholder="@handle"
                placeholderTextColor={colors.grey}
                autoCapitalize="none"
                autoCorrect={false}
                style={s.input}
                accessibilityLabel="Friend's handle"
                onSubmitEditing={add}
              />
              <Button label="Add" busy={busy} disabled={handle.trim().length < 3} onPress={add} />
            </View>
            {note ? (
              <Txt v="small" style={{ color: colors.white }}>
                {note}
              </Txt>
            ) : null}
            <Button kind="secondary" label="Share an invite link" onPress={invite} />
          </Panel>

          {friends.error ? <ErrorNote message={friends.error} onRetry={friends.reload} /> : null}
          {friends.loading && !all.length ? <Loading /> : null}

          {incoming.length ? (
            <View style={{ gap: 8 }}>
              <Kicker>
                {incoming.length === 1 ? "1 friend request" : `${incoming.length} friend requests`}
              </Kicker>
              {incoming.map((f) => (
                <Panel key={f.userId} style={s.row}>
                  <Pressable onPress={() => openHunter(f.handle)} accessibilityRole="button" accessibilityLabel={`@${f.handle}'s profile`} style={{ flex: 1, flexDirection: "row", alignItems: "center", gap: 12 }}>
                    <Avatar name={f.handle} head={heads.get(f.handle)} />
                    <View style={{ flex: 1 }}>
                      <Txt v="h2" style={{ fontSize: 16 }}>
                        @{f.handle}
                      </Txt>
                      {f.homeClub ? <Txt v="small">{f.homeClub}</Txt> : null}
                    </View>
                  </Pressable>
                  <Button
                    label="Accept"
                    style={{ height: 44, paddingHorizontal: 14 }}
                    onPress={() => answer(f.userId, true)}
                  />
                  <Button
                    kind="ghost"
                    label="No"
                    style={{ height: 44, paddingHorizontal: 8 }}
                    onPress={() => answer(f.userId, false)}
                  />
                </Panel>
              ))}
            </View>
          ) : null}

          <View style={{ gap: 8 }}>
            {mates.map((f, i) => (
              <Animated.View key={f.userId} entering={rise(cascade(i, 0, 8))}>
                <Pressable onPress={() => openHunter(f.handle)} accessibilityRole="button" accessibilityHint="Opens their profile">
                  <Panel style={s.row}>
                    <Avatar name={f.handle} head={heads.get(f.handle)} />
                    <View style={{ flex: 1 }}>
                      <Txt v="h2" style={{ fontSize: 16 }}>
                        {f.displayName || `@${f.handle}`}
                      </Txt>
                      <Txt v="small">{[f.displayName ? `@${f.handle}` : null, f.homeClub].filter(Boolean).join(", ") || "Friend"}</Txt>
                    </View>
                    <Txt style={{ color: colors.grey, fontSize: 20 }}>›</Txt>
                  </Panel>
                </Pressable>
              </Animated.View>
            ))}
            {!mates.length && !friends.loading ? (
              <Empty
                title="No friends yet"
                body="Add someone by their handle or share your invite link. You both get a head start."
              />
            ) : null}
            {outgoing.length ? (
              <Txt v="small">Waiting on: {outgoing.map((f) => `@${f.handle}`).join(", ")}</Txt>
            ) : null}
          </View>
        </>
      ) : null}
    </ScrollView>
    </View>
  );
}

/** Friends' moments, or the home town's when there are no friends yet. */
function FeedTab({ hasFriends, onInvite }: { hasFriends: boolean; onInvite: () => void }) {
  const scope = hasFriends ? "friends" : "town";
  const feed = useLoad(() => getFeed(scope), [scope]);
  const race = useLoad(() => getLeaderboard("town", "clubs", "month"), []);
  const me = race.data?.me;
  return (
    <View style={{ gap: 12 }}>
      <Txt v="display" accessibilityRole="header" style={{ marginBottom: 4 }}>
        {scope === "friends" ? "Latest from your friends" : feed.data?.area ? `Latest around ${feed.data.area}` : "Latest around your town"}
      </Txt>
      {race.data && !race.data.needs_home && me ? (
        <Panel glow style={{ gap: 4 }}>
          <Kicker>{race.data.area ? `${race.data.area} this month` : "This month"}</Kicker>
          <Txt v="h2">
            {me.score > 0
              ? `#${me.rank} of ${race.data.players ?? me.rank} hunters`
              : "Bag a club to get on the board"}
          </Txt>
          {me.to_next && me.next_handle ? (
            <Txt v="small" style={{ color: colors.white }}>
              {me.to_next} {me.to_next === 1 ? "club takes" : "clubs take"} you past @{me.next_handle}.
            </Txt>
          ) : null}
        </Panel>
      ) : null}
      {feed.error ? <ErrorNote message={feed.error} onRetry={feed.reload} /> : null}
      {feed.loading && !feed.data ? <Loading /> : null}
      {feed.data?.needs_home ? (
        <Empty title="Pick your home town" body="Your town's hunters and their latest clubs show here.">
          <Button label="Pick home town" onPress={() => router.push("/home-town")} />
        </Empty>
      ) : feed.data && !feed.data.items.length ? (
        <Empty
          title={scope === "friends" ? "Quiet week" : "Be the first"}
          body={
            scope === "friends"
              ? "None of your friends has bagged a club lately."
              : "Nobody in your town has bagged a club yet. Your first one puts you top of the board."
          }
        />
      ) : feed.data ? (
        <FeedList items={feed.data.items} />
      ) : null}
      {!hasFriends ? (
        <Panel style={{ gap: 8 }}>
          <Txt v="h2">Padel is better with your four</Txt>
          <Txt v="small">
            Invite the people you play with. Race them up the board and see every club they bag.
          </Txt>
          <Button kind="secondary" label="Invite your friends" onPress={onInvite} />
        </Panel>
      ) : null}
    </View>
  );
}

const SCOPES = [
  ["town", "My town"],
  ["friends", "My friends"],
  ["uk", "The UK"],
] as const satisfies readonly (readonly [BoardScope, string])[];
const METRICS = [
  ["clubs", "Clubs"],
  ["visits", "Visits"],
  ["crowns", "Crowns"],
] as const satisfies readonly (readonly [BoardMetric, string])[];
const PERIODS = [
  ["month", "This month"],
  ["all", "All time"],
] as const satisfies readonly (readonly [BoardPeriod, string])[];
const COUNTED: Record<BoardMetric, string> = { clubs: "clubs bagged", visits: "visits made", crowns: "Crowns held" };

/** One plain sentence says what the board shows. The round button changes it. */
function BoardsTab() {
  const [scope, setScope] = useState<BoardScope>("town");
  const [metric, setMetric] = useState<BoardMetric>("clubs");
  const [period, setPeriod] = useState<BoardPeriod>("month");
  const [lift, setLift] = useState(false);
  const board = useLoad(() => getLeaderboard(scope, metric, metric === "crowns" ? "all" : period), [scope, metric, period]);
  const where = scope === "uk" ? "the UK" : scope === "friends" ? "my friends" : (board.data?.area ?? "my town");
  const when = metric === "crowns" ? "right now" : period === "month" ? "this month" : "of all time";
  return (
    <View style={{ gap: 12 }}>
      <View style={{ flexDirection: "row", gap: 12, alignItems: "flex-start" }}>
        <Txt v="display" style={{ flex: 1, fontSize: 31, lineHeight: 36 }} accessibilityRole="header">
          Most {COUNTED[metric]} in {where} {when}
        </Txt>
        <Pressable
          onPress={() => {
            tap();
            setLift(true);
          }}
          accessibilityRole="button"
          accessibilityLabel="Change the leaderboard"
          style={({ pressed }) => ({ transform: [{ scale: pressed ? 0.94 : 1 }] })}
        >
          <Glass radius={26} style={s.filter}>
            <View>
              <FilterIcon color={colors.white} />
            </View>
          </Glass>
        </Pressable>
      </View>
      {board.error ? <ErrorNote message={board.error} onRetry={board.reload} /> : null}
      {board.loading && !board.data ? <Loading /> : null}
      {board.data?.needs_home ? (
        <Empty title="Pick your home town" body="Town boards show the hunters who call your town home.">
          <Button label="Pick home town" onPress={() => router.push("/home-town")} />
        </Empty>
      ) : board.data && !board.data.rows.length ? (
        <Empty
          title="Nobody on this board yet"
          body={metric === "crowns" ? "Top a club's Crown board at the end of a month and you're on it." : "Bag a club and you're on it."}
        />
      ) : board.data ? (
        <BoardList board={board.data} />
      ) : null}

      <Lift open={lift} onClose={() => setLift(false)} title="Show me" done="Show the leaderboard">
        <Segments label="Counting" options={METRICS} value={metric} onChange={setMetric} />
        <Segments label="Where" options={SCOPES} value={scope} onChange={setScope} />
        {metric === "crowns" ? null : <Segments label="When" options={PERIODS} value={period} onChange={setPeriod} />}
      </Lift>
    </View>
  );
}

function Avatar({ name, head }: { name: string; head?: string }) {
  return (
    <View style={[s.avatar, { overflow: "hidden" }]}>
      {head ? (
        <Image source={{ uri: head }} style={StyleSheet.absoluteFill} accessibilityIgnoresInvertColors />
      ) : (
        <Txt style={{ fontFamily: fonts.display, fontSize: 16 }}>
          {name.slice(0, 1).toUpperCase()}
        </Txt>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  fill: { flex: 1, backgroundColor: colors.black },
  input: {
    flex: 1,
    height: 56,
    borderRadius: radius.md,
    backgroundColor: colors.panel2,
    color: colors.white,
    paddingHorizontal: 14,
    fontFamily: fonts.body,
    fontSize: 16,
  },
  filter: { width: 52, height: 52, alignItems: "center", justifyContent: "center" },
  row: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 12 },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: "#2C1A13",
    alignItems: "center",
    justifyContent: "center",
  },
});
