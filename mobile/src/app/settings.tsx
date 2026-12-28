import { router } from "expo-router";
import { useEffect, useState, type ReactNode } from "react";
import { Linking, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAuth } from "@/lib/auth";
import { defaultLook, getWardrobe } from "@/lib/character";
import { env } from "@/lib/env";
import { getAlertPrefs, getPro, getProfile, getUsageChoice, setAlertPref, setUsageChoice, useLoad, type AlertPrefs, type ProState } from "@/lib/data";
import { setPrefs, usePrefs } from "@/lib/prefs";
import { disablePush, enablePush, pushStatus } from "@/lib/push";
import { canWatch, setWatching } from "@/lib/watch";
import { supabase } from "@/lib/supabase";
import { CharacterHead } from "@/ui/Character";
import { BackButton, ChevronRight } from "@/ui/club";
import { useTopRoom } from "@/ui/club-page";
import { Button, Txt, tap } from "@/ui/kit";
import { Lift } from "@/ui/Lift";
import { Ember } from "@/ui/light";
import { noWidow } from "@/ui/quest";
import { ToggleRow } from "@/ui/Toggle";
import { colors, fonts } from "@/theme";

/** "Renews 4 March", or what they're missing. */
const proLine = (p: ProState | null) =>
  p?.pro ? (p.expires_at ? `${p.will_renew ? "Renews" : "Ends"} ${new Date(p.expires_at).toLocaleDateString("en-GB", { day: "numeric", month: "long" })}` : "Yours to keep") : "See what you get";

export default function Settings() {
  const insets = useSafeAreaInsets();
  const top = useTopRoom();
  const { session } = useAuth();
  const uid = session?.user.id;
  const profile = useLoad(() => (uid ? getProfile(uid) : Promise.resolve(null)), [uid]);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [ask, setAsk] = useState<"delete" | "leave" | null>(null);
  const [sorry, setSorry] = useState(false);

  const pro = useLoad(() => (uid ? getPro().catch(() => null) : Promise.resolve(null)), [uid]);
  const wardrobe = useLoad(() => (uid ? getWardrobe(uid).catch(() => null) : Promise.resolve(null)), [uid]);

  // Moves as soon as it's tapped, and moves back if it couldn't be saved.
  const [shown, setShown] = useState<boolean | null>(null);
  const setPublic = async (v: boolean) => {
    if (!uid) return;
    setShown(v);
    const { error } = await supabase.from("profiles").update({ is_public: v }).eq("id", uid);
    if (error) {
      setShown(!v);
      setNote("Couldn't save that. Check your signal and try again.");
    } else setNote(null);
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

  // Which alerts they want. All on by default.
  const [alerts, setAlerts] = useState<AlertPrefs>({ crown: true, crew: true, games: true, friends: true, events: true });
  useEffect(() => {
    if (uid) getAlertPrefs().then(setAlerts).catch(() => {});
  }, [uid]);
  const toggleAlert = (topic: keyof AlertPrefs) => async (on: boolean) => {
    setAlerts((a) => ({ ...a, [topic]: on }));
    await setAlertPref(topic, on).catch(() => setAlerts((a) => ({ ...a, [topic]: !on })));
  };

  // What the app may count. Following a suggestion to a visit is off until they say yes.
  const [prefs, savePrefs] = usePrefs();
  const [follow, setFollow] = useState(false);
  useEffect(() => {
    if (uid) getUsageChoice().then((v) => setFollow(!!v)).catch(() => {});
  }, [uid]);
  const toggleFollow = async (on: boolean) => {
    setFollow(on);
    savePrefs({ followAsked: true });
    await setUsageChoice(on).catch(() => setFollow(!on));
  };

  const signOut = async () => {
    await disablePush().catch(() => {});
    await supabase.auth.signOut();
    await setPrefs({ introDone: false });
    router.replace("/");
  };

  const del = async () => {
    setBusy(true);
    const { error } = await supabase.rpc("delete_my_account");
    setBusy(false);
    if (error) return setSorry(true);
    await supabase.auth.signOut();
    await setPrefs({ introDone: false, tourDone: false, guest: false });
    router.replace("/");
  };

  const p = profile.data;
  const w = wardrobe.data;
  const look = w ? defaultLook(w) : null;
  return (
    <View style={{ flex: 1, backgroundColor: colors.black }}>
      <Ember />
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingTop: top, paddingHorizontal: 16, paddingBottom: insets.bottom + 30 }}>
        {session ? (
          <View style={{ flexDirection: "row", alignItems: "center", gap: 16, marginBottom: 24 }}>
            <View style={s.face}>{w && look ? <CharacterHead wardrobe={w} look={look} width={76} /> : null}</View>
            <View style={{ flex: 1 }}>
              <Txt v="title" accessibilityRole="header" numberOfLines={1} adjustsFontSizeToFit>
                {p?.handle ? `@${p.handle}` : p ? "No username yet" : " "}
              </Txt>
              <Txt style={{ color: "#EBD9CD" }} numberOfLines={1}>
                {session.user.email}
              </Txt>
            </View>
          </View>
        ) : (
          <View style={{ marginBottom: 24 }}>
            <Txt v="display" accessibilityRole="header">
              Settings
            </Txt>
            <Txt style={{ fontSize: 17, lineHeight: 24, color: "#EBD9CD", marginTop: 6, marginBottom: 18 }}>{noWidow("You're looking around as a guest. Join to keep the coins you win.")}</Txt>
            <Button label="Sign in or join" onPress={() => router.push("/sign-in")} />
          </View>
        )}

        {note ? (
          <Txt accessibilityRole="alert" style={{ marginBottom: 14, marginHorizontal: 4 }}>
            {noWidow(note)}
          </Txt>
        ) : null}

        {session ? (
          <>
            <Group>
              <Row label="Username" value={p?.handle ? `@${p.handle}` : "Pick one"} onPress={() => router.push("/home-town")} />
              <Row label="Home town" value={p?.homeArea?.name ?? "Pick one"} onPress={() => router.push("/home-town")} />
              <Row label="Home club" value={p?.homeClub?.name ?? "Pick one"} onPress={() => router.push("/home-club")} />
              <Row label="Hunter Pro" value={pro.data || !pro.loading ? proLine(pro.data) : ""} onPress={() => router.push("/pro")} />
            </Group>
            <Group>
              <ToggleRow title="Public profile" sub="Other hunters can see your coins" value={shown ?? !!p?.isPublic} onChange={setPublic} />
              {push !== "unavailable" ? (
                <ToggleRow title="Notifications" sub={push === "denied" ? "Off in your phone's settings. Tap to open them" : "New clubs and prizes held for you"} value={push === "granted"} onChange={togglePush} />
              ) : null}
              {push === "granted" ? (
                <>
                  <ToggleRow title="Game alerts" sub="Invites, answers and reminders" value={alerts.games} onChange={toggleAlert("games")} />
                  <ToggleRow title="Friend alerts" sub="Requests, and when someone says yes" value={alerts.friends} onChange={toggleAlert("friends")} />
                  <ToggleRow title="Crew alerts" sub="Invites, scores and Crew Quests" value={alerts.crew} onChange={toggleAlert("crew")} />
                  <ToggleRow title="Event alerts" sub="Your places, and clubs you follow" value={alerts.events} onChange={toggleAlert("events")} />
                  <ToggleRow title="Club Crown alerts" sub="When you're in a club's top ten" value={alerts.crown} onChange={toggleAlert("crown")} />
                </>
              ) : null}
              <Row label="Blocked hunters" onPress={() => router.push("/blocked")} />
            </Group>
            <Group>
              <ToggleRow title="Count my taps" sub="Daily totals, never your name" value={prefs?.count ?? true} onChange={(v) => savePrefs({ count: v })} />
              <ToggleRow title="Learn from my visits" sub="When you play at a club we suggested" value={follow} onChange={toggleFollow} />
              {canWatch ? <ToggleRow title="Crash reports" sub="Tells us what broke, never who you are" value={!!prefs?.crashes} onChange={(v) => setWatching(v)} /> : null}
            </Group>
          </>
        ) : null}

        <Group>
          <Row label="Replay the welcome" onPress={() => router.push("/welcome")} />
          <Row label="Privacy" onPress={() => Linking.openURL(`${env.siteUrl}/privacy`).catch(() => {})} />
          <Row label="Terms" onPress={() => Linking.openURL(`${env.siteUrl}/terms`).catch(() => {})} />
          {session ? <Row label="Sign out" onPress={() => setAsk("leave")} /> : null}
        </Group>

        {session ? (
          <Pressable accessibilityRole="button" onPress={() => setAsk("delete")} style={({ pressed }) => ({ height: 52, alignItems: "center", justifyContent: "center", marginTop: 10, opacity: pressed ? 0.7 : 1 })}>
            <Txt style={{ fontFamily: fonts.bodyMedium, color: "#D5C9C2" }}>Delete my account</Txt>
          </Pressable>
        ) : null}
        <Txt style={s.small}>{"PadelHunt 0.1.0 preview\nTown and city data © GeoNames (CC BY 4.0)"}</Txt>
      </ScrollView>
      <BackButton onPress={() => (router.canGoBack() ? router.back() : router.replace("/me"))} />

      <Lift open={ask === "leave"} onClose={() => setAsk(null)} title="Sign out?" done="Stay signed in" quiet>
        <Txt style={s.lead}>{noWidow("Your clubs and coins will be here when you come back.")}</Txt>
        <Button
          label="Sign out"
          onPress={() => {
            setAsk(null);
            signOut();
          }}
        />
      </Lift>
      <Lift
        open={ask === "delete"}
        onClose={() => {
          setAsk(null);
          setSorry(false);
        }}
        title="Delete your account?"
        done="Keep my account"
      >
        <Txt style={s.lead}>{noWidow("Your clubs, coins, prizes and friends go with it. We can't bring them back.")}</Txt>
        {pro.data?.pro && pro.data.will_renew ? <Txt style={s.lead}>{noWidow("This doesn't stop your Hunter Pro payments. Cancel those in your phone's app store first.")}</Txt> : null}
        {sorry ? (
          <Txt accessibilityRole="alert" style={s.lead}>
            {noWidow("That didn't work, so your account is still here. Try again, or email us and we'll do it.")}
          </Txt>
        ) : null}
        <Pressable accessibilityRole="button" accessibilityState={{ busy }} disabled={busy} onPress={del} style={({ pressed }) => [s.del, { opacity: busy || pressed ? 0.6 : 1 }]}>
          <Txt style={{ fontFamily: fonts.bodySemi, fontSize: 17, color: "#FF9A80" }}>{busy ? "Deleting" : "Delete everything"}</Txt>
        </Pressable>
      </Lift>
    </View>
  );
}

const Group = ({ children }: { children: ReactNode }) => <View style={s.group}>{children}</View>;

function Row({ label, value, onPress }: { label: string; value?: string; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={value ? `${label}, ${value}` : label}
      onPress={() => {
        tap();
        onPress();
      }}
      style={({ pressed }) => [s.row, pressed && { backgroundColor: "rgba(255,255,255,0.05)" }]}
    >
      <Txt style={{ fontFamily: fonts.bodyMedium, fontSize: 17 }}>{label}</Txt>
      <Txt numberOfLines={1} style={{ flex: 1, textAlign: "right", color: "#CBBFB8" }}>
        {value}
      </Txt>
      <ChevronRight color="#CBBFB8" />
    </Pressable>
  );
}

const s = StyleSheet.create({
  face: { width: 76, height: 76, borderRadius: 38, overflow: "hidden", backgroundColor: "#8F3A0C" },
  group: { borderRadius: 30, backgroundColor: colors.panel, paddingVertical: 6, marginBottom: 12, overflow: "hidden" },
  row: { flexDirection: "row", alignItems: "center", gap: 10, minHeight: 60, paddingHorizontal: 20 },
  small: { fontSize: 14, lineHeight: 20, textAlign: "center", color: colors.grey, marginTop: 14 },
  lead: { fontSize: 17, lineHeight: 24, color: "#E3D8D1", marginTop: -6, marginBottom: 18 },
  del: { height: 56, borderRadius: 28, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(255,255,255,0.07)", marginBottom: 6 },
});
