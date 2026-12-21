import { router } from "expo-router";
import { useEffect, useState } from "react";
import { Alert, Linking, Platform, ScrollView, Switch, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAuth } from "@/lib/auth";
import { env } from "@/lib/env";
import { getCrownPushes, getProfile, setCrownPushes, useLoad } from "@/lib/data";
import { setPrefs } from "@/lib/prefs";
import { disablePush, enablePush, pushStatus } from "@/lib/push";
import { supabase } from "@/lib/supabase";
import { BackHeader } from "@/ui/Header";
import { Button, Kicker, Panel, Txt } from "@/ui/kit";
import { colors } from "@/theme";

const confirm = (title: string, body: string, ok: string) =>
  new Promise<boolean>((resolve) => {
    if (Platform.OS === "web") return resolve(globalThis.confirm?.(`${title}\n\n${body}`) ?? false);
    Alert.alert(title, body, [
      { text: "Cancel", style: "cancel", onPress: () => resolve(false) },
      { text: ok, style: "destructive", onPress: () => resolve(true) },
    ]);
  });

export default function Settings() {
  const insets = useSafeAreaInsets();
  const { session } = useAuth();
  const uid = session?.user.id;
  const profile = useLoad(() => (uid ? getProfile(uid) : Promise.resolve(null)), [uid]);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  const setPublic = async (v: boolean) => {
    if (!uid) return;
    await supabase.from("profiles").update({ is_public: v }).eq("id", uid);
    profile.reload();
  };

  // Push notifications: only shown where the phone can get them.
  const [push, setPush] = useState<"granted" | "denied" | "undetermined" | "unavailable">("unavailable");
  useEffect(() => {
    pushStatus().then(setPush).catch(() => {});
  }, []);
  const togglePush = async (on: boolean) => {
    if (!on) {
      await disablePush(true).catch(() => {});
      return setPush("undetermined");
    }
    if (push === "denied") return Linking.openSettings().catch(() => {});
    setPush((await enablePush(true)) ? "granted" : await pushStatus());
  };

  // Club Crown race alerts (top 10 only, more often in the last week). On by default.
  const [crownPush, setCrownPush] = useState(true);
  useEffect(() => {
    if (uid) getCrownPushes().then(setCrownPush).catch(() => {});
  }, [uid]);
  const toggleCrown = async (on: boolean) => {
    setCrownPush(on);
    await setCrownPushes(on).catch(() => setCrownPush(!on));
  };

  const signOut = async () => {
    await disablePush().catch(() => {});
    await supabase.auth.signOut();
    router.replace("/map");
  };

  const del = async () => {
    const ok = await confirm(
      "Delete your account?",
      "This removes your account, clubs, coins, quests and friends for good. It can't be undone.",
      "Delete for good",
    );
    if (!ok) return;
    setBusy(true);
    const { error } = await supabase.rpc("delete_my_account");
    setBusy(false);
    if (error) return setNote("Couldn't delete your account. Try again, or email us and we'll do it.");
    await supabase.auth.signOut();
    await setPrefs({ introDone: false, tourDone: false, guest: false });
    router.replace("/");
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.black }}>
      <BackHeader title="Settings" />
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: insets.bottom + 30, gap: 14 }}>
        {session ? (
          <Panel style={{ gap: 10 }}>
            <Kicker>Account</Kicker>
            <Txt>{session.user.email}</Txt>
            <Txt v="small">
              {profile.data?.handle ? `@${profile.data.handle}` : "No username yet"}
              {profile.data?.homeArea ? ` · ${profile.data.homeArea.name}` : ""}
            </Txt>
            <Button kind="secondary" label="Change username or home town" onPress={() => router.push("/home-town")} />
            <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: 4 }}>
              <View style={{ flex: 1, paddingRight: 12 }}>
                <Txt>Public profile</Txt>
                <Txt v="small">Let other players see your coins and badges.</Txt>
              </View>
              <Switch
                value={!!profile.data?.isPublic}
                onValueChange={setPublic}
                trackColor={{ true: colors.orange, false: colors.greyDark }}
                accessibilityLabel="Public profile"
              />
            </View>
            {push !== "unavailable" ? (
              <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: 4 }}>
                <View style={{ flex: 1, paddingRight: 12 }}>
                  <Txt>Notifications</Txt>
                  <Txt v="small">
                    {push === "denied" ? "Turned off in your phone's settings. Tap to open them." : "Clubs you want joining, and prizes held for you."}
                  </Txt>
                </View>
                <Switch
                  value={push === "granted"}
                  onValueChange={togglePush}
                  trackColor={{ true: colors.orange, false: colors.greyDark }}
                  accessibilityLabel="Notifications"
                />
              </View>
            ) : null}
            {push === "granted" ? (
              <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: 4 }}>
                <View style={{ flex: 1, paddingRight: 12 }}>
                  <Txt>Club Crown alerts</Txt>
                  <Txt v="small">When you&apos;re in a club&apos;s top 10, a few nudges a month, more in the final week.</Txt>
                </View>
                <Switch
                  value={crownPush}
                  onValueChange={toggleCrown}
                  trackColor={{ true: colors.orange, false: colors.greyDark }}
                  accessibilityLabel="Club Crown alerts"
                />
              </View>
            ) : null}
          </Panel>
        ) : (
          <Panel style={{ gap: 10 }}>
            <Txt>You&apos;re looking around as a guest.</Txt>
            <Button label="Sign in or join" onPress={() => router.push("/sign-in")} />
          </Panel>
        )}

        <Panel style={{ gap: 10 }}>
          <Kicker>App</Kicker>
          <Button
            kind="secondary"
            label="Replay the welcome"
            onPress={async () => {
              await setPrefs({ introDone: false, tourDone: false });
              router.replace("/welcome");
            }}
          />
          <Button kind="ghost" label="Privacy policy" onPress={() => Linking.openURL(`${env.siteUrl}/privacy`).catch(() => {})} />
          <Button kind="ghost" label="Terms" onPress={() => Linking.openURL(`${env.siteUrl}/terms`).catch(() => {})} />
        </Panel>

        {session ? (
          <View style={{ gap: 10 }}>
            <Button kind="secondary" label="Sign out" onPress={signOut} />
            <Button kind="ghost" label="Delete my account" busy={busy} onPress={del} />
            {note ? <Txt style={{ color: "#FF8A65" }}>{note}</Txt> : null}
          </View>
        ) : null}
        <Txt v="small" style={{ textAlign: "center", color: colors.greyDim }}>PadelHunt 0.1.0 preview</Txt>
        <Txt v="small" style={{ textAlign: "center", color: colors.grey }}>Town and city data © GeoNames (CC BY 4.0)</Txt>
      </ScrollView>
    </View>
  );
}
