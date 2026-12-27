import { router } from "expo-router";
import { useState } from "react";
import { ScrollView, Share, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useUserId } from "@/lib/auth";
import { getInviteCode, useLoad } from "@/lib/data";
import { env } from "@/lib/env";
import { cancelCrewInvite, getCrew, getFriendPicks, inviteToCrew, type FriendPick } from "@/lib/plan";
import { callOf, cap, crewInviteProblem, daysBetween } from "@/lib/plan-words";
import { londonToday } from "@/lib/streak";
import { inWords } from "@/lib/visit";
import { openTab } from "@/lib/nav";
import { colors, fonts } from "@/theme";
import { GlassButton } from "@/ui/club";
import { ShareIcon } from "@/ui/club-icons";
import { ChevronLeft } from "@/ui/icons";
import { Button, ErrorNote, Loading, Txt, tap } from "@/ui/kit";
import { Ember } from "@/ui/light";
import { PersonRow, RowButton, SearchBox, SOFT } from "@/ui/plan";
import { noWidow } from "@/ui/quest";

/** Ask friends into your crew, take an ask back, or send a link to someone who isn't here yet. */
export default function CrewAdd() {
  const insets = useSafeAreaInsets();
  const uid = useUserId();
  const today = londonToday();
  const data = useLoad(async () => {
    if (!uid) return null;
    const [crew, friends] = await Promise.all([getCrew(), getFriendPicks()]);
    return { crew, friends };
  }, [uid]);
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [wrong, setWrong] = useState<string | null>(null);
  const crew = data.data?.crew ?? null;
  const waiting = new Map((crew?.invited ?? []).map((p) => [p.handle, p]));
  const away = new Map((crew?.away ?? []).map((p) => [p.handle, p.backOn]));
  const t = q.trim().toLowerCase().replace(/^@/, "");
  const friends = (data.data?.friends ?? []).filter((p) => !p.mate && (!t || p.handle.toLowerCase().includes(t) || (p.name ?? "").toLowerCase().includes(t)));
  // Someone a crew mate asked, who isn't a friend of yours, still shows as asked.
  const others = (crew?.invited ?? []).filter((p) => !(data.data?.friends ?? []).some((f) => f.handle === p.handle));
  const room = crew ? crew.max - crew.members.length : 0;

  const act = async (handle: string, run: (h: string) => Promise<string>) => {
    setBusy(handle);
    setWrong(null);
    const r = await run(handle).catch(() => "failed");
    setBusy(null);
    const problem = crewInviteProblem(r);
    if (problem) setWrong(problem);
    else tap("success");
    data.reload();
  };
  const invite = async () => {
    const code = await getInviteCode();
    Share.share({ message: `Come hunt padel clubs with me on PadelHunt: ${code ? `${env.siteUrl}/invite/${code}` : env.siteUrl}` }).catch(() => {});
  };
  const line = (p: FriendPick) => {
    if (waiting.has(p.handle)) return "Invited";
    const back = away.get(p.handle);
    if (back) {
      const n = Math.max(1, daysBetween(today, back));
      return `Left lately, back in ${n} ${n === 1 ? "day" : "days"}`;
    }
    return p.otherCrew ? "In another crew" : `Level ${p.level}, ${p.clubs} ${p.clubs === 1 ? "club" : "clubs"}`;
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.black }}>
      <Ember shift={110} />
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingTop: insets.top + 10, paddingHorizontal: 16, paddingBottom: insets.bottom + 30 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
          <GlassButton label="Back" onPress={() => (router.canGoBack() ? router.back() : openTab("/crew"))}>
            <ChevronLeft color={colors.white} size={23} />
          </GlassButton>
          <Txt v="display" style={{ flex: 1, fontSize: 28, lineHeight: 33 }} numberOfLines={1} adjustsFontSizeToFit accessibilityRole="header">
            Add to your crew
          </Txt>
        </View>
        {data.error ? <ErrorNote message={data.error} onRetry={data.reload} /> : null}
        {!data.data && data.loading ? <Loading /> : null}
        {data.data && !crew ? <Txt style={{ color: SOFT, marginTop: 20 }}>Start a crew first, then add your friends.</Txt> : null}
        {crew ? (
          <>
            <Txt style={{ color: SOFT, marginTop: 12, marginBottom: 16 }}>{room > 0 ? `${cap(inWords(crew.members.length))} in, room for ${inWords(room)} more.` : `${cap(inWords(crew.members.length))} in, and that’s a full crew.`}</Txt>
            <SearchBox value={q} onChange={setQ} label="Search your friends" />
            {wrong ? (
              <Txt accessibilityRole="alert" style={{ marginTop: 14, marginHorizontal: 4 }}>
                {noWidow(wrong)}
              </Txt>
            ) : null}
            <View style={[s.card, { marginTop: 20, paddingVertical: 6 }]}>
              {friends.map((p) => (
                <PersonRow key={p.handle} handle={p.handle} head={p.head} name={p.name} line={line(p)}>
                  {waiting.has(p.handle) ? (
                    waiting.get(p.handle)!.canCancel ? (
                      <RowButton label="Cancel" says={`Cancel ${callOf(p)}’s invite`} busy={busy === p.handle} onPress={() => act(p.handle, cancelCrewInvite)} />
                    ) : null
                  ) : away.has(p.handle) || room <= 0 ? null : (
                    <RowButton label="Invite" says={`Invite ${callOf(p)}`} lit busy={busy === p.handle} onPress={() => act(p.handle, inviteToCrew)} />
                  )}
                </PersonRow>
              ))}
              {t
                ? null
                : others.map((p) => (
                    <PersonRow key={p.handle} handle={p.handle} head={p.head} name={p.name} line="Invited">
                      {p.canCancel ? <RowButton label="Cancel" says={`Cancel ${callOf(p)}’s invite`} busy={busy === p.handle} onPress={() => act(p.handle, cancelCrewInvite)} /> : null}
                    </PersonRow>
                  ))}
              {friends.length || (!t && others.length) ? null : <Txt style={{ color: SOFT, textAlign: "center", paddingVertical: 20 }}>{t ? "No friends by that name" : noWidow("All your friends here are in the crew already.")}</Txt>}
            </View>
            <View style={[s.card, { marginTop: 14, paddingVertical: 18 }]}>
              <Txt style={{ fontFamily: fonts.bodySemi, fontSize: 16.5 }}>Not on PadelHunt yet?</Txt>
              <Txt style={{ fontSize: 15, lineHeight: 21, color: SOFT, marginTop: 4, marginBottom: 14 }}>{noWidow("Send them a link. Once you’re friends you can add them here.")}</Txt>
              <Button kind="secondary" label="Share an invite" icon={<ShareIcon color={colors.white} />} onPress={invite} style={{ borderRadius: 26, height: 52 }} />
            </View>
          </>
        ) : null}
      </ScrollView>
    </View>
  );
}

const s = StyleSheet.create({ card: { borderRadius: 26, backgroundColor: colors.card, paddingHorizontal: 16 } });
