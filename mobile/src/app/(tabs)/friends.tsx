import { router } from "expo-router";
import { useState } from "react";
import { Image, Pressable, ScrollView, Share, StyleSheet, TextInput, View } from "react-native";
import Animated from "react-native-reanimated";
import { cascade, rise } from "@/ui/motion";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { openHunter } from "@/lib/hunter";
import { useAuth } from "@/lib/auth";
import { env } from "@/lib/env";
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
import { Button, Chip, Empty, ErrorNote, Kicker, Loading, Panel, Txt } from "@/ui/kit";
import { Ember } from "@/ui/light";
import { colors, fonts, radius, TAB_SPACE } from "@/theme";

export default function FriendsScreen() {
  const insets = useSafeAreaInsets();
  const { session } = useAuth();
  const friends = useLoad(() => (session ? getFriends() : Promise.resolve([])), [session?.user.id]);
  const [handle, setHandle] = useState("");
  const [note, setNote] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [tab, setTab] = useState<"feed" | "boards" | "crew">("feed");
  const heads = useHeads((friends.data ?? []).map((f) => f.handle));

  if (!session) {
    return (
      <View style={[s.fill, { paddingTop: insets.top + 12, paddingHorizontal: 16, gap: 16 }]}>
        <Ember shift={60} />
        <Txt v="display">Friends</Txt>
        <Panel style={{ gap: 12, alignItems: "center", paddingVertical: 28 }}>
          <QuestCoin slug="ooo-friends" size={88} />
          <Txt v="h2" style={{ textAlign: "center" }}>
            Hunt with your padel crew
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
    );
  }

  const all = friends.data ?? [];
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
    <ScrollView
      style={{ flex: 1 }}
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={{
        paddingTop: insets.top + 12,
        paddingBottom: TAB_SPACE + insets.bottom + 24,
        paddingHorizontal: 16,
        gap: 14,
      }}
    >
      <Txt v="display">Friends</Txt>

      <View style={{ flexDirection: "row", gap: 8 }} accessibilityRole="tablist">
        <Chip label="Feed" active={tab === "feed"} onPress={() => setTab("feed")} />
        <Chip label="Leaderboards" active={tab === "boards"} onPress={() => setTab("boards")} />
        <Chip
          label={incoming.length ? `Crew · ${incoming.length} new` : "Crew"}
          active={tab === "crew"}
          onPress={() => setTab("crew")}
        />
      </View>

      {tab === "feed" ? <FeedTab hasFriends={mates.length > 0} onInvite={invite} /> : null}
      {tab === "boards" ? <BoardsTab /> : null}

      {tab === "crew" ? (
        <>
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
            <Kicker>{mates.length ? `Your crew · ${mates.length}` : "Your crew"}</Kicker>
            {mates.map((f, i) => (
              <Animated.View key={f.userId} entering={rise(cascade(i, 0, 8))}>
                <Pressable onPress={() => openHunter(f.handle)} accessibilityRole="button" accessibilityHint="Opens their profile">
                  <Panel style={s.row}>
                    <Avatar name={f.handle} head={heads.get(f.handle)} />
                    <View style={{ flex: 1 }}>
                      <Txt v="h2" style={{ fontSize: 16 }}>
                        {f.displayName || `@${f.handle}`}
                      </Txt>
                      <Txt v="small">{[`@${f.handle}`, f.homeClub].filter(Boolean).join(" · ")}</Txt>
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
              {me.to_next} {me.to_next === 1 ? "club" : "clubs"} takes you past @{me.next_handle}.
            </Txt>
          ) : null}
        </Panel>
      ) : null}
      <Kicker>
        {scope === "friends"
          ? "Your crew"
          : feed.data?.area
            ? `Around ${feed.data.area}`
            : "Around your town"}
      </Kicker>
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
              ? "Nobody in your crew has bagged a club lately."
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
          <Button kind="secondary" label="Invite your crew" onPress={onInvite} />
        </Panel>
      ) : null}
    </View>
  );
}

const SCOPES: [BoardScope, string][] = [
  ["town", "Town"],
  ["friends", "Friends"],
  ["uk", "UK"],
];
const METRICS: [BoardMetric, string][] = [
  ["clubs", "Clubs"],
  ["visits", "Visits"],
  ["crowns", "Crowns"],
];

function BoardsTab() {
  const [scope, setScope] = useState<BoardScope>("town");
  const [metric, setMetric] = useState<BoardMetric>("clubs");
  const [period, setPeriod] = useState<BoardPeriod>("month");
  const board = useLoad(
    () => getLeaderboard(scope, metric, metric === "crowns" ? "all" : period),
    [scope, metric, period],
  );
  const hint =
    metric === "clubs"
      ? "New clubs bagged. Rewards travel."
      : metric === "visits"
        ? "Every visit counts. Rewards regulars."
        : "Club crowns held right now: most visits at a club in 90 days.";
  return (
    <View style={{ gap: 12 }}>
      <View style={{ flexDirection: "row", gap: 8, flexWrap: "wrap" }}>
        {SCOPES.map(([k, l]) => (
          <Chip key={k} label={l} active={scope === k} onPress={() => setScope(k)} />
        ))}
      </View>
      <View style={{ flexDirection: "row", gap: 8, flexWrap: "wrap" }}>
        {METRICS.map(([k, l]) => (
          <Chip key={k} label={l} active={metric === k} onPress={() => setMetric(k)} />
        ))}
        {metric !== "crowns" ? (
          <Chip
            label={period === "month" ? "This month" : "All time"}
            onPress={() => setPeriod(period === "month" ? "all" : "month")}
          />
        ) : null}
      </View>
      <Txt v="small">{hint}</Txt>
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
    </View>
  );
}

function Avatar({ name, head }: { name: string; head?: string }) {
  return (
    <View style={[s.avatar, { overflow: "hidden" }]}>
      {head ? (
        <Image source={{ uri: head }} style={StyleSheet.absoluteFill} accessibilityIgnoresInvertColors />
      ) : (
        <Txt style={{ fontFamily: fonts.display, fontSize: 16, color: colors.black }}>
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
    borderWidth: 1,
    borderColor: "rgba(249,249,249,0.14)",
    color: colors.white,
    paddingHorizontal: 14,
    fontFamily: fonts.body,
    fontSize: 16,
  },
  row: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 12 },
  avatar: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: colors.orange,
    alignItems: "center",
    justifyContent: "center",
  },
});
