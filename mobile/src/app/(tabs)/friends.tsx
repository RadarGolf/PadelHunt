import { router } from "expo-router";
import { useState } from "react";
import { ScrollView, Share, StyleSheet, TextInput, View } from "react-native";
import Animated, { FadeInDown } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAuth } from "@/lib/auth";
import { env } from "@/lib/env";
import { getFriends, getInviteCode, respondFriend, sendFriendRequest, useLoad } from "@/lib/data";
import { GlassCoin } from "@/ui/coin";
import { Button, Empty, ErrorNote, Kicker, Loading, Panel, Txt } from "@/ui/kit";
import { colors, fonts, radius, TAB_SPACE } from "@/theme";

export default function FriendsScreen() {
  const insets = useSafeAreaInsets();
  const { session } = useAuth();
  const friends = useLoad(() => (session ? getFriends() : Promise.resolve([])), [session?.user.id]);
  const [handle, setHandle] = useState("");
  const [note, setNote] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (!session) {
    return (
      <View style={[s.fill, { paddingTop: insets.top + 12, paddingHorizontal: 16, gap: 16 }]}>
        <Txt v="display">Friends</Txt>
        <Panel style={{ gap: 12, alignItems: "center", paddingVertical: 28 }}>
          <GlassCoin size={88} label="2" />
          <Txt v="h2" style={{ textAlign: "center" }}>
            Hunt with your padel crew
          </Txt>
          <Txt v="small" style={{ textAlign: "center" }}>
            Add friends to see who&apos;s bagged what and race them to new clubs.
          </Txt>
          <Button label="Sign in or join" style={{ alignSelf: "stretch" }} onPress={() => router.push("/sign-in")} />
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
    <ScrollView
      style={s.fill}
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={{ paddingTop: insets.top + 12, paddingBottom: TAB_SPACE + insets.bottom + 24, paddingHorizontal: 16, gap: 14 }}
    >
      <Txt v="display">Friends</Txt>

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
        {note ? <Txt v="small" style={{ color: colors.white }}>{note}</Txt> : null}
        <Button kind="secondary" label="Share an invite link" onPress={invite} />
      </Panel>

      {friends.error ? <ErrorNote message={friends.error} onRetry={friends.reload} /> : null}
      {friends.loading && !all.length ? <Loading /> : null}

      {incoming.length ? (
        <View style={{ gap: 8 }}>
          <Kicker>{incoming.length === 1 ? "1 friend request" : `${incoming.length} friend requests`}</Kicker>
          {incoming.map((f) => (
            <Panel key={f.userId} style={s.row}>
              <Avatar name={f.handle} />
              <View style={{ flex: 1 }}>
                <Txt v="h2" style={{ fontSize: 16 }}>@{f.handle}</Txt>
                {f.homeClub ? <Txt v="small">{f.homeClub}</Txt> : null}
              </View>
              <Button label="Accept" style={{ height: 44, paddingHorizontal: 14 }} onPress={() => answer(f.userId, true)} />
              <Button kind="ghost" label="No" style={{ height: 44, paddingHorizontal: 8 }} onPress={() => answer(f.userId, false)} />
            </Panel>
          ))}
        </View>
      ) : null}

      <View style={{ gap: 8 }}>
        <Kicker>{mates.length ? `Your crew · ${mates.length}` : "Your crew"}</Kicker>
        {mates.map((f, i) => (
          <Animated.View key={f.userId} entering={FadeInDown.delay(Math.min(i, 8) * 40)}>
            <Panel style={s.row}>
              <Avatar name={f.handle} />
              <View style={{ flex: 1 }}>
                <Txt v="h2" style={{ fontSize: 16 }}>{f.displayName || `@${f.handle}`}</Txt>
                <Txt v="small">{[`@${f.handle}`, f.homeClub].filter(Boolean).join(" · ")}</Txt>
              </View>
            </Panel>
          </Animated.View>
        ))}
        {!mates.length && !friends.loading ? (
          <Empty title="No friends yet" body="Add someone by their handle or share your invite link. You both get a head start." />
        ) : null}
        {outgoing.length ? <Txt v="small">Waiting on: {outgoing.map((f) => `@${f.handle}`).join(", ")}</Txt> : null}
      </View>
    </ScrollView>
  );
}

function Avatar({ name }: { name: string }) {
  return (
    <View style={s.avatar}>
      <Txt style={{ fontFamily: fonts.display, fontSize: 16, color: colors.black }}>{name.slice(0, 1).toUpperCase()}</Txt>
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
  avatar: { width: 40, height: 40, borderRadius: 12, backgroundColor: colors.orange, alignItems: "center", justifyContent: "center" },
});
