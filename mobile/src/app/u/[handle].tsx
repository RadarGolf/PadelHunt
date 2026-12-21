import { router, useLocalSearchParams } from "expo-router";
import { type ReactNode, useState } from "react";
import { Alert, Image, Pressable, ScrollView, Share, StyleSheet, View } from "react-native";
import Animated from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAuth } from "@/lib/auth";
import { getHeads } from "@/lib/character";
import { env } from "@/lib/env";
import { dayLabel, getPlayerPage, getProfile, reportProfile, sendFriendRequest, useLoad, type PlayerPage } from "@/lib/data";
import { MetalCoin, QuestCoin, initialsOf } from "@/ui/coin";
import { Glow } from "@/ui/fx";
import { ChevronLeft, CrownIcon, LockIcon } from "@/ui/icons";
import { Button, ErrorNote, Kicker, Loading, Panel, Txt, tap } from "@/ui/kit";
import { cascade, rise } from "@/ui/motion";
import { colors, fonts, radius } from "@/theme";

/**
 * A hunter's profile, opened by tapping them in Friends, the feed, a leaderboard or a Club Crown (Sam, 21 Dec).
 * Friends see everything plus head to head; strangers see stats and the showcase; a private profile shows
 * only its icon and name. Your own head opens Me instead.
 */
export default function HunterProfile() {
  const { handle } = useLocalSearchParams<{ handle: string }>();
  const insets = useSafeAreaInsets();
  const { session } = useAuth();
  const uid = session?.user.id ?? null;
  const page = useLoad(() => (uid && handle ? getPlayerPage(handle) : Promise.resolve(null)), [uid, handle]);
  const mine = useLoad(async () => {
    if (!uid) return null;
    const me = await getProfile(uid);
    return me?.handle ? ((await getHeads([me.handle])).get(me.handle) ?? null) : null;
  }, [uid]);
  const p = page.data;

  const back = () => (router.canGoBack() ? router.back() : router.replace("/friends"));
  const menu = () => p && openMenu(p);

  return (
    <View style={{ flex: 1, backgroundColor: colors.black }}>
      <View style={[s.top, { paddingTop: insets.top + 6 }]}>
        <RoundButton label="Back" onPress={back}>
          <ChevronLeft color={colors.white} size={24} />
        </RoundButton>
        {p && p.rel !== "me" ? (
          <RoundButton label="More: share or report" onPress={menu}>
            <Txt style={{ fontFamily: fonts.bodyBold, fontSize: 18, lineHeight: 20, color: colors.white }}>···</Txt>
          </RoundButton>
        ) : null}
      </View>
      {!uid ? (
        <View style={{ paddingTop: insets.top + 70, paddingHorizontal: 16 }}>
          <Panel style={{ gap: 12 }}>
            <Txt v="h2">Sign in to see hunters</Txt>
            <Button label="Sign in or join" onPress={() => router.push("/sign-in")} />
          </Panel>
        </View>
      ) : page.error ? (
        <View style={{ paddingTop: insets.top + 70 }}>
          <ErrorNote message={page.error} onRetry={page.reload} />
        </View>
      ) : page.loading && !p ? (
        <View style={{ paddingTop: insets.top + 70 }}>
          <Loading />
        </View>
      ) : !p ? (
        <View style={{ paddingTop: insets.top + 70, paddingHorizontal: 16 }}>
          <Panel style={{ gap: 6 }}>
            <Txt v="h2">Hunter not found</Txt>
            <Txt v="small">They may have changed their username or left PadelHunt.</Txt>
          </Panel>
        </View>
      ) : p.private ? (
        <Private p={p} top={insets.top} onChange={page.reload} />
      ) : (
        <Full p={p} myHead={mine.data ?? null} top={insets.top} bottom={insets.bottom} onChange={page.reload} />
      )}
    </View>
  );
}

const nameOf = (p: PlayerPage) => p.name?.trim() || `@${p.handle}`;
const firstName = (p: PlayerPage) => (p.name?.trim() || p.handle).split(/\s+/)[0]!;

function openMenu(p: PlayerPage) {
  Alert.alert(nameOf(p), undefined, [
    { text: "Share profile", onPress: () => shareProfile(p) },
    ...(!p.private
      ? [
          {
            text: "Report",
            style: "destructive" as const,
            onPress: () =>
              Alert.alert(`Report ${nameOf(p)}?`, "Tell us what's wrong. They won't know it was you.", [
                ...(
                  [
                    ["offensive", "Offensive name or picture"],
                    ["fake", "Fake account"],
                    ["spam", "Spam"],
                    ["other", "Something else"],
                  ] as const
                ).map(([reason, text]) => ({
                  text,
                  onPress: async () => Alert.alert(await reportProfile(p.handle, reason)),
                })),
                { text: "Cancel", style: "cancel" as const },
              ]),
          },
        ]
      : []),
    { text: "Cancel", style: "cancel" },
  ]);
}

function shareProfile(p: PlayerPage) {
  tap();
  Share.share({ message: `${nameOf(p)} is hunting padel clubs on PadelHunt: ${env.siteUrl}/u/${p.handle}` }).catch(() => {});
}

function RoundButton({ label, onPress, children }: { label: string; onPress: () => void; children: ReactNode }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} hitSlop={8} style={s.round}>
      {children}
    </Pressable>
  );
}

/** Add friend / Accept / Request sent / Friends, following where the two of you stand. */
function FriendButton({ p, onChange, wide }: { p: PlayerPage; onChange: () => void; wide?: boolean }) {
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const add = async () => {
    setBusy(true);
    const msg = await sendFriendRequest(p.handle);
    setBusy(false);
    setNote(msg);
    tap("success");
    onChange();
  };
  if (p.rel === "friend") return <Button kind="secondary" label="✓ Friends" style={wide ? { flex: 1 } : undefined} />;
  if (p.rel === "outgoing") return <Button kind="secondary" label="Request sent" disabled style={wide ? { flex: 1 } : undefined} />;
  return (
    <View style={wide ? { flex: 1, gap: 6 } : { gap: 6 }}>
      <Button
        label={p.rel === "incoming" ? "Accept friend request" : p.private ? "Send friend request" : "Add friend"}
        busy={busy}
        onPress={add}
      />
      {note ? <Txt v="small" style={{ textAlign: "center" }}>{note}</Txt> : null}
    </View>
  );
}

/* ---------- private: icon and name only ---------- */

function Private({ p, top, onChange }: { p: PlayerPage; top: number; onChange: () => void }) {
  return (
    <ScrollView contentContainerStyle={{ paddingTop: top + 70, paddingHorizontal: 16, gap: 22, alignItems: "stretch" }}>
      <Animated.View entering={rise(0)} style={{ alignItems: "center", gap: 8 }}>
        <Glow size={260} opacity={0.3} style={{ top: -50 }} />
        <Head uri={p.head} size={112} name={nameOf(p)} />
        <Txt v="display" style={{ textAlign: "center", marginTop: 8 }}>{nameOf(p)}</Txt>
        <Txt v="small">@{p.handle}{p.area ? ` · ${p.area}` : ""}</Txt>
      </Animated.View>
      <Animated.View entering={rise(120)}>
        <Panel style={{ alignItems: "center", gap: 10, paddingVertical: 20 }}>
          <View style={s.lock}>
            <LockIcon size={18} color={colors.grey} />
          </View>
          <Txt v="h2" style={{ textAlign: "center" }}>{firstName(p)} keeps this hunt private</Txt>
          <Txt v="small" style={{ textAlign: "center" }}>
            Friends see {firstName(p)}&apos;s hunter, coins and clubs. Private hunters never appear on public leaderboards or Crowns.
          </Txt>
          <View style={{ alignSelf: "stretch", marginTop: 6 }}>
            <FriendButton p={p} onChange={onChange} />
          </View>
        </Panel>
      </Animated.View>
    </ScrollView>
  );
}

/* ---------- friend or public profile ---------- */

function Full({ p, myHead, top, bottom, onChange }: { p: PlayerPage; myHead: string | null; top: number; bottom: number; onChange: () => void }) {
  const accent = p.pro ? colors.gold : colors.orange;
  const st = p.stats!;
  const friend = p.rel === "friend";
  const sub = [`@${p.handle}`, p.area, p.homeClub].filter(Boolean).join(" · ");
  return (
    <ScrollView contentContainerStyle={{ paddingBottom: bottom + 40, gap: 18 }}>
      <View style={{ height: top + 300, alignItems: "center", justifyContent: "flex-end", overflow: "hidden" }}>
        <Glow size={420} opacity={p.pro ? 0.35 : 0.3} style={{ top: top + 10 }} />
        {p.pro ? <View style={[StyleSheet.absoluteFill, { backgroundColor: "rgba(242,193,78,0.06)" }]} /> : null}
        {p.full ? (
          <Animated.View entering={rise(0)}>
            <Image source={{ uri: p.full }} style={{ width: 150, height: 267 }} resizeMode="contain" accessibilityLabel={`${nameOf(p)}'s hunter`} />
          </Animated.View>
        ) : (
          <View style={{ marginBottom: 60 }}>
            <Head uri={p.head} size={140} name={nameOf(p)} />
          </View>
        )}
        <View style={[s.levelRing, { borderColor: accent, top: top + 56 }]} accessibilityLabel={`Level ${p.level ?? 1}`}>
          <Txt style={{ fontFamily: fonts.monoMedium, fontSize: 9, letterSpacing: 1, color: colors.grey }}>LVL</Txt>
          <Txt style={{ fontFamily: fonts.display, fontSize: 20, lineHeight: 22, color: colors.white }}>{p.level ?? 1}</Txt>
        </View>
      </View>

      <Animated.View entering={rise(60)} style={{ alignItems: "center", gap: 4, paddingHorizontal: 16 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <Txt v="display" style={{ textAlign: "center" }}>{nameOf(p)}</Txt>
          {p.pro ? (
            <View style={s.proTag}>
              <Txt style={{ fontFamily: fonts.monoMedium, fontSize: 10, letterSpacing: 1.5, color: colors.black }}>PRO</Txt>
            </View>
          ) : null}
        </View>
        <Txt v="small" style={{ textAlign: "center" }}>{sub}</Txt>
      </Animated.View>

      <Animated.View entering={rise(100)} style={{ flexDirection: "row", gap: 10, paddingHorizontal: 16 }}>
        {p.rel === "me" ? (
          <Button kind="secondary" label="Edit in Me" style={{ flex: 1 }} onPress={() => router.replace("/me")} />
        ) : (
          <FriendButton p={p} onChange={onChange} wide />
        )}
        <Button kind="secondary" label="Share" onPress={() => shareProfile(p)} style={friend || p.rel === "me" ? { flex: 1 } : { width: 100 }} />
      </Animated.View>

      <Animated.View entering={rise(140)} style={{ paddingHorizontal: 16, gap: 10 }}>
        <View style={{ flexDirection: "row", gap: 10 }}>
          <Stat value={st.clubs} label="Clubs bagged" />
          <Stat value={st.quest_coins} label="Quest coins" />
          <Stat value={`${st.streak} wk`} label="Streak" />
        </View>
        <View style={{ flexDirection: "row", gap: 10 }}>
          <Stat value={st.visits} label="Visits" />
          <Stat value={st.town_rank ? `#${st.town_rank}` : "–"} label={p.area ? `In ${p.area}` : "Town rank"} />
          <Stat value={st.crowns} label="Crowns" />
        </View>
      </Animated.View>

      {p.rel === "none" || p.rel === "outgoing" || p.rel === "incoming" ? (
        <Txt v="small" style={{ textAlign: "center", paddingHorizontal: 32 }}>
          {p.common
            ? `You've both bagged ${p.common} ${p.common === 1 ? "club" : "clubs"}. Add ${firstName(p)} to see head to head.`
            : `Add ${firstName(p)} to see head to head.`}
        </Txt>
      ) : null}

      {friend && p.headToHead ? <HeadToHead p={p} myHead={myHead} /> : null}

      {p.showcase?.length ? (
        <Animated.View entering={rise(220)} style={{ paddingHorizontal: 16, gap: 12 }}>
          <Kicker>Showcase</Kicker>
          <View style={{ flexDirection: "row", flexWrap: "wrap", rowGap: 14 }}>
            {p.showcase.map((b) => (
              <View key={b.slug} style={{ width: "33.33%", alignItems: "center", gap: 6 }}>
                <QuestCoin slug={b.slug} size={72} label={initialsOf(b.name)} view={{ title: b.name, status: `In ${firstName(p)}'s showcase` }} />
                <Txt v="small" numberOfLines={2} style={{ textAlign: "center", fontSize: 12 }}>{b.name}</Txt>
              </View>
            ))}
          </View>
        </Animated.View>
      ) : null}

      {p.recent?.length ? (
        <View style={{ paddingHorizontal: 16, gap: 4 }}>
          <Kicker>Recent</Kicker>
          {p.recent.map((e, i) => (
            <Animated.View key={`${e.kind}-${e.slug}-${e.at}`} entering={rise(cascade(i, 260))}>
              <Pressable
                accessibilityRole="button"
                onPress={() => (e.kind === "quest" ? router.push("/quests") : router.push(`/club/${e.slug}` as never))}
                style={s.event}
              >
                {e.kind === "quest" ? (
                  <QuestCoin slug={e.slug} size={30} />
                ) : e.kind === "crown" ? (
                  <View style={s.crown}><CrownIcon size={16} color={colors.gold} /></View>
                ) : (
                  <MetalCoin size={30} tier="bronze" />
                )}
                <View style={{ flex: 1 }}>
                  <Txt style={{ fontFamily: fonts.bodySemi, fontSize: 14 }} numberOfLines={2}>{e.title}</Txt>
                  <Txt v="small" style={{ fontSize: 12 }}>{whenLabel(e.at)}</Txt>
                </View>
              </Pressable>
            </Animated.View>
          ))}
        </View>
      ) : null}

      {p.clubs?.length ? (
        <View style={{ paddingHorizontal: 16, gap: 10 }}>
          <Kicker>Clubs bagged</Kicker>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6, alignItems: "center" }}>
            {p.clubs.slice(0, 6).map((c) => (
              <Pressable key={c.slug} accessibilityRole="button" accessibilityLabel={c.name} onPress={() => router.push(`/club/${c.slug}` as never)}>
                <MetalCoin size={44} tier={c.tier} initials={initialsOf(c.name)} />
              </Pressable>
            ))}
            {st.clubs > 6 ? <Txt v="small" style={{ marginLeft: 4 }}>+{st.clubs - 6}</Txt> : null}
          </View>
        </View>
      ) : null}
    </ScrollView>
  );
}

function whenLabel(at: string) {
  const day = new Date(at).toLocaleDateString("en-CA", { timeZone: "Europe/London" });
  return dayLabel(day);
}

function Stat({ value, label }: { value: number | string; label: string }) {
  return (
    <Panel style={{ flex: 1, gap: 2, paddingVertical: 12, paddingHorizontal: 12 }}>
      <Txt style={{ fontFamily: fonts.display, fontSize: 22, color: colors.white }}>{value}</Txt>
      <Txt v="small" numberOfLines={1} style={{ fontSize: 11 }}>{label}</Txt>
    </Panel>
  );
}

function Head({ uri, size, name }: { uri: string | null; size: number; name: string }) {
  return (
    <View style={[s.head, { width: size, height: size, borderRadius: size / 2 }]}>
      {uri ? (
        <Image source={{ uri }} style={{ width: size, height: size }} accessibilityLabel={`${name}'s icon`} />
      ) : (
        <Txt style={{ fontFamily: fonts.display, fontSize: size * 0.32, color: colors.grey }}>{initialsOf(name.replace(/^@/, "")) || "?"}</Txt>
      )}
    </View>
  );
}

function HeadToHead({ p, myHead }: { p: PlayerPage; myHead: string | null }) {
  const h = p.headToHead!;
  const rows: [string, number, number][] = [
    ["Clubs", h.clubs[0], h.clubs[1]],
    ["This month", h.month[0], h.month[1]],
    ["Crowns", h.crowns[0], h.crowns[1]],
    ["Clubs in common", p.common ?? 0, p.common ?? 0],
  ];
  const gap = h.clubs[1] - h.clubs[0];
  const tip =
    gap >= 0
      ? `${gap + 1} new ${gap + 1 === 1 ? "club" : "clubs"} and you pass ${firstName(p)}.${h.theirs_only ? ` ${firstName(p)} has ${h.theirs_only} you haven't bagged yet.` : ""}`
      : `You're ${-gap} ${gap === -1 ? "club" : "clubs"} ahead of ${firstName(p)}. Keep hunting.`;
  return (
    <Animated.View entering={rise(180)} style={{ paddingHorizontal: 16 }}>
      <Panel style={{ gap: 0, paddingVertical: 14 }}>
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 8 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <Head uri={myHead} size={28} name="You" />
            <Txt style={{ fontFamily: fonts.bodySemi, fontSize: 13 }}>You</Txt>
          </View>
          <Kicker>Head to head</Kicker>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <Txt style={{ fontFamily: fonts.bodySemi, fontSize: 13 }} numberOfLines={1}>{firstName(p)}</Txt>
            <Head uri={p.head} size={28} name={nameOf(p)} />
          </View>
        </View>
        {rows.map(([label, a, b]) => (
          <View key={label} style={s.h2h} accessibilityLabel={`${label}: you ${a}, ${firstName(p)} ${b}`}>
            <Txt style={[s.h2hNum, a > b && { color: colors.orange }]}>{a}</Txt>
            <Txt v="small" style={{ fontSize: 13 }}>{label}</Txt>
            <Txt style={[s.h2hNum, { textAlign: "right" }, b > a && { color: colors.orange }]}>{b}</Txt>
          </View>
        ))}
        <View style={s.tip}>
          <Txt style={{ fontSize: 13, color: colors.white }}>{tip}</Txt>
        </View>
      </Panel>
    </Animated.View>
  );
}

const s = StyleSheet.create({
  top: { position: "absolute", top: 0, left: 0, right: 0, zIndex: 3, flexDirection: "row", justifyContent: "space-between", paddingHorizontal: 12 },
  round: { width: 40, height: 40, borderRadius: 20, backgroundColor: "rgba(22,22,22,0.85)", alignItems: "center", justifyContent: "center" },
  levelRing: { position: "absolute", right: 28, width: 52, height: 52, borderRadius: 26, borderWidth: 2, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(0,0,0,0.6)" },
  proTag: { backgroundColor: colors.gold, borderRadius: radius.pill, paddingHorizontal: 8, paddingVertical: 2 },
  head: { overflow: "hidden", backgroundColor: colors.panel2, borderWidth: 1, borderColor: colors.greyDark, alignItems: "center", justifyContent: "center" },
  lock: { width: 40, height: 40, borderRadius: 20, borderWidth: 1, borderColor: colors.greyDark, alignItems: "center", justifyContent: "center" },
  event: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: colors.line },
  crown: { width: 30, height: 30, borderRadius: 15, backgroundColor: "rgba(242,193,78,0.15)", alignItems: "center", justifyContent: "center" },
  h2h: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingVertical: 9, borderTopWidth: 1, borderTopColor: colors.line },
  h2hNum: { fontFamily: fonts.display, fontSize: 18, color: colors.white, width: 48 },
  tip: { marginTop: 10, padding: 12, borderRadius: radius.md, backgroundColor: "rgba(232,80,2,0.12)" },
});
