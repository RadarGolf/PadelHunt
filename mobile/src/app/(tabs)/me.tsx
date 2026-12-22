import { router, useFocusEffect } from "expo-router";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import Animated from "react-native-reanimated";
import { rise } from "@/ui/motion";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAuth } from "@/lib/auth";
import { defaultLook, getWardrobe } from "@/lib/character";
import { Character } from "@/ui/Character";
import { getCollection, getMyCrowns, getPasses, getPlayer, getPro, getProfile, getRewards, getShipments, getShowcase, getUnreadCount, timesLabel, useLoad } from "@/lib/data";
import { useCallback, useState } from "react";
import { BellIcon } from "@/ui/club-icons";
import { CrownIcon } from "@/ui/icons";
import { MetalCoin, QuestCoin, initialsOf } from "@/ui/coin";
import { Glow } from "@/ui/fx";
import { Bar, Button, ErrorNote, Kicker, Loading, Panel, Txt, tap } from "@/ui/kit";
import { Ember } from "@/ui/light";
import { colors, fonts, TAB_SPACE } from "@/theme";

export default function MeScreen() {
  const insets = useSafeAreaInsets();
  const { session } = useAuth();
  const uid = session?.user.id;
  // The bell's dot: refreshed each time Me comes into view (the inbox marks everything read).
  const [unread, setUnread] = useState(0);
  useFocusEffect(
    useCallback(() => {
      if (!uid) return;
      let live = true;
      getUnreadCount()
        .then((n) => live && setUnread(n))
        .catch(() => {});
      return () => {
        live = false;
      };
    }, [uid]),
  );
  const data = useLoad(async () => {
    if (!uid) return null;
    const [player, profile, collection, showcase, codes, posted, crowns, pro, wardrobe, passes] = await Promise.all([
      getPlayer(uid),
      getProfile(uid),
      getCollection(),
      getShowcase(),
      getRewards().catch(() => []),
      getShipments().catch(() => []),
      getMyCrowns().catch(() => []),
      getPro().catch(() => null),
      getWardrobe(uid).catch(() => null),
      getPasses().catch(() => ({ ready: [], later: [] })),
    ]);
    const rewards = { length: codes.length + posted.filter((x) => x.status !== "cancelled").length };
    const needsAddress = posted.some((x) => x.status === "needs_address");
    return { player, profile, collection, showcase, rewards, needsAddress, crowns, pro, wardrobe, passes: passes.ready };
  }, [uid]);

  if (!session) {
    return (
      <View style={[s.fill, { paddingTop: insets.top + 12, paddingHorizontal: 16, gap: 16 }]}>
        <Ember shift={0} />
        <Txt v="display">Me</Txt>
        <Panel style={{ gap: 12, alignItems: "center", paddingVertical: 28 }}>
          <QuestCoin slug="first-club" size={96} />
          <Txt v="h2" style={{ textAlign: "center" }}>
            Your coins live here
          </Txt>
          <Txt v="small" style={{ textAlign: "center" }}>
            Make an account to keep every club you bag, level up and earn rewards.
          </Txt>
          <Button label="Sign in or join" style={{ alignSelf: "stretch" }} onPress={() => router.push("/sign-in")} />
        </Panel>
        <Button kind="ghost" label="Settings" onPress={() => router.push("/settings")} />
      </View>
    );
  }

  const d = data.data;
  const p = d?.player;
  const crownWins = (d?.crowns ?? []).reduce((n, c) => n + c.wins, 0);
  const name = d?.profile?.handle ? `@${d.profile.handle}` : (d?.profile?.displayName ?? "New hunter");
  const towns = new Set((d?.collection ?? []).map((c) => c.town).filter(Boolean)).size;

  return (
    <View style={s.fill}>
    <Ember shift={0} />
    <ScrollView
      style={{ flex: 1 }}
      contentContainerStyle={{ paddingTop: insets.top + 12, paddingBottom: TAB_SPACE + insets.bottom + 24, paddingHorizontal: 16, gap: 14 }}
    >
      <View style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
        {d?.wardrobe?.look ? (
          <View style={s.head}>
            <Character wardrobe={d.wardrobe} look={d.wardrobe.look} width={68} crop="head" />
          </View>
        ) : (
          <View style={s.avatar}>
            <Glow size={120} opacity={0.35} style={{ left: -24, top: -24 }} />
            <Txt v="title" style={{ color: colors.black }}>
              {name.replace("@", "").slice(0, 1).toUpperCase()}
            </Txt>
          </View>
        )}
        <View style={{ flex: 1, gap: 2 }}>
          <Txt v="title" style={{ fontSize: 23 }} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>
            {name}
          </Txt>
          <Txt v="small">
            {[d?.pro?.pro ? "Hunter Pro" : null, p?.title, p ? `Level ${p.level}` : null, d?.profile?.homeArea?.name].filter(Boolean).join(" · ")}
          </Txt>
        </View>
        <Pressable
          onPress={() => {
            tap();
            router.push("/inbox");
          }}
          accessibilityRole="button"
          accessibilityLabel={unread ? `Notifications, ${unread} new` : "Notifications"}
          hitSlop={8}
          style={s.bell}
        >
          <BellIcon size={22} color={colors.white} />
          {unread ? <View style={s.bellDot} /> : null}
        </Pressable>
        {p && p.streak > 0 ? (
          <View style={s.streak}>
            <Txt style={{ fontFamily: fonts.bodySemi, fontSize: 13, color: colors.black }}>Week {p.streak}</Txt>
          </View>
        ) : null}
      </View>

      {data.error ? <ErrorNote message={data.error} onRetry={data.reload} /> : null}
      {!d && data.loading ? <Loading /> : null}

      {d && p ? (
        <>
          <Animated.View entering={rise(40)}>
            <Pressable accessibilityRole="button" onPress={() => router.push("/collection")}>
              <Panel glow style={{ gap: 6 }}>
                <Kicker>Your hunt</Kicker>
                <Txt v="title" style={{ fontSize: 24 }}>
                  {d.collection.length} {d.collection.length === 1 ? "club" : "clubs"} · {towns} {towns === 1 ? "town" : "towns"}
                </Txt>
                <View style={{ flexDirection: "row", marginTop: 6 }}>
                  {d.collection.slice(0, 6).map((c, i) => (
                    <View key={c.clubId} style={{ marginLeft: i ? -12 : 0 }}>
                      <MetalCoin size={44} tier={c.tier} initials={initialsOf(c.name)} />
                    </View>
                  ))}
                </View>
                <Txt v="small" style={{ color: colors.orange, marginTop: 4 }}>
                  See all coins ›
                </Txt>
              </Panel>
            </Pressable>
          </Animated.View>

          {d.wardrobe && defaultLook(d.wardrobe) ? (
            <Animated.View entering={rise(60)}>
              <Panel style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
                <Character wardrobe={d.wardrobe} look={defaultLook(d.wardrobe)!} width={78} style={{ opacity: d.wardrobe.look ? 1 : 0.5 }} />
                <View style={{ flex: 1, gap: 8 }}>
                  <Kicker>Your hunter</Kicker>
                  <Txt v="small">
                    {d.wardrobe.look ? "Change your look any time. New gear drops in the Shop every week." : "Pick a body, face, hair and kit. Friends see your hunter on the leaderboards."}
                  </Txt>
                  <Button
                    label={d.wardrobe.look ? "Customise" : "Make your hunter"}
                    onPress={() => router.push(d.wardrobe!.look ? "/character" : { pathname: "/character", params: { first: "1" } })}
                  />
                  <Button kind="secondary" label="Shop" onPress={() => router.push("/shop")} />
                </View>
              </Panel>
            </Animated.View>
          ) : null}

          <Animated.View entering={rise(80)}>
            <Pressable accessibilityRole="button" accessibilityHint="Opens the level road" onPress={() => router.push("/level-road")}>
            <Panel style={{ gap: 10 }}>
              <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "baseline" }}>
                <Txt v="title" style={{ fontSize: 22 }}>
                  {p.xp.toLocaleString("en-GB")} XP
                </Txt>
                <Txt v="small">
                  {p.nextXp != null && p.nextLevel ? `${(p.nextXp - p.xp).toLocaleString("en-GB")} XP to Level ${p.nextLevel}` : "Top level"}
                </Txt>
              </View>
              <Bar value={p.bar} height={10} />
              <View style={{ flexDirection: "row", gap: 6, marginTop: 4 }}>
                {p.weeks.map((w) => (
                  <View key={w.week} style={[s.week, w.scanned && s.weekOn, w.current && s.weekNow]} accessibilityLabel={`Week of ${w.week}: ${w.scanned ? "scanned" : "no scan"}`} />
                ))}
              </View>
              <Txt v="small">{p.streak > 0 ? `${p.streak}-week streak. Scan once a week to keep it.` : "Scan once a week to start a streak."}</Txt>
              <Txt v="small" style={{ color: colors.orange }}>
                Level road ›
              </Txt>
            </Panel>
            </Pressable>
          </Animated.View>

          <Animated.View entering={rise(100)}>
            <Pressable accessibilityRole="button" onPress={() => router.push("/pro")}>
              <Panel glow={!d.pro?.pro && (d.pro?.held ?? 0) > 0} style={{ gap: 4 }}>
                <Kicker>Hunter Pro</Kicker>
                {d.pro?.pro ? (
                  <>
                    <Txt v="h2">{timesLabel(d.pro.multiplier)} XP is on</Txt>
                    <Txt v="small">
                      {d.pro.saved_pence > 0 ? `Saved you £${(d.pro.saved_pence / 100).toFixed(2).replace(/\.00$/, "")} so far. ` : ""}Manage your membership ›
                    </Txt>
                  </>
                ) : (d.pro?.held ?? 0) > 0 ? (
                  <>
                    <Txt v="h2">
                      {d.pro!.held} {d.pro!.held === 1 ? "prize is" : "prizes are"} held for you
                    </Txt>
                    <Txt v="small">Go Pro within 30 days to claim {d.pro!.held === 1 ? "it" : "them"} ›</Txt>
                  </>
                ) : (
                  <>
                    <Txt v="h2">{timesLabel(d?.pro?.multiplier ?? 2)} XP, Pro quests and shop prizes</Txt>
                    <Txt v="small">See what Pro adds ›</Txt>
                  </>
                )}
              </Panel>
            </Pressable>
          </Animated.View>

          <Animated.View entering={rise(120)} style={{ flexDirection: "row", gap: 10 }}>
            <Stat label="Coins" value={String(p.coins)} />
            <Stat label="Badges" value={String(d.showcase.length)} />
            <Stat label="Crowns" value={String(crownWins)} />
            <Stat label="Rewards" value={String(d.rewards.length)} onPress={() => router.push("/rewards")} />
          </Animated.View>

          {d.passes.length ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={d.passes.length === 1 ? `Pass ready: ${d.passes[0]!.title} at ${d.passes[0]!.club}` : `${d.passes.length} passes ready`}
              onPress={() => router.push({ pathname: "/rewards", params: { tab: "passes" } })}
              style={s.passStrip}
            >
              <View style={s.passDot} />
              <View style={{ flex: 1 }}>
                <Txt style={{ fontFamily: fonts.bodyBold, color: colors.gold }}>
                  {d.passes.length === 1 ? "Pass ready to show" : `${d.passes.length} passes ready to show`}
                </Txt>
                <Txt v="small" numberOfLines={1}>
                  {d.passes.length === 1 ? `${d.passes[0]!.title} · ${d.passes[0]!.club}` : d.passes.map((x) => x.club).join(", ")}
                </Txt>
              </View>
              <Txt style={{ fontFamily: fonts.bodyBold, color: colors.gold }}>Open</Txt>
            </Pressable>
          ) : null}

          {d.needsAddress ? (
            <Pressable accessibilityRole="button" onPress={() => router.push("/rewards")}>
              <Panel glow style={{ gap: 4 }}>
                <Kicker>Something to post to you</Kicker>
                <Txt v="h2">Add your address to get your reward</Txt>
              </Panel>
            </Pressable>
          ) : null}

          {d.crowns.length ? (
            <Panel style={{ gap: 8 }}>
              <Kicker>Your crowns</Kicker>
              {d.crowns.map((c) => (
                <Pressable
                  key={c.clubId}
                  accessibilityRole="link"
                  onPress={() => router.push({ pathname: "/club/[slug]", params: { slug: c.slug } })}
                  style={{ flexDirection: "row", alignItems: "center", gap: 10 }}
                >
                  <CrownIcon size={18} color={colors.gold} />
                  <Txt style={{ flex: 1 }} numberOfLines={1}>
                    {c.name}
                  </Txt>
                  <Txt v="small">
                    {[c.wins ? `Won ${c.wins === 1 ? "once" : `${c.wins} times`}` : null, c.leadingNow ? "Leading now" : null].filter(Boolean).join(" · ")}
                  </Txt>
                </Pressable>
              ))}
            </Panel>
          ) : null}

          <Animated.View entering={rise(160)}>
            <Panel style={{ gap: 12 }}>
              <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
                <Kicker>Showcase</Kicker>
                <Pressable accessibilityRole="button" hitSlop={10} onPress={() => router.push("/showcase")}>
                  <Txt v="small" style={{ color: colors.orange }}>
                    Edit
                  </Txt>
                </Pressable>
              </View>
              {d.showcase.length ? (
                <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 12 }}>
                  {d.showcase.map((b) => (
                    <View key={b.id} style={{ width: 92, alignItems: "center", gap: 6 }}>
                      <QuestCoin slug={b.slug} size={64} label={initialsOf(b.name)} view={{ title: b.name, status: "In your showcase" }} />
                      <Txt v="small" style={{ textAlign: "center", color: colors.white }} numberOfLines={2}>
                        {b.name}
                      </Txt>
                    </View>
                  ))}
                </View>
              ) : (
                <Txt v="small">Finish quests to earn badges. Your first one comes with your first club.</Txt>
              )}
            </Panel>
          </Animated.View>

          <View style={{ gap: 10 }}>
            <Button kind="secondary" label="Settings" onPress={() => router.push("/settings")} />
          </View>
        </>
      ) : null}
    </ScrollView>
    </View>
  );
}

function Stat({ label, value, onPress }: { label: string; value: string; onPress?: () => void }) {
  return (
    <Pressable
      style={{ flex: 1 }}
      disabled={!onPress}
      onPress={() => {
        tap();
        onPress?.();
      }}
      accessibilityRole={onPress ? "button" : undefined}
    >
      <Panel style={{ alignItems: "center", gap: 2, paddingVertical: 12 }}>
        <Txt v="title" style={{ fontSize: 22 }}>
          {value}
        </Txt>
        <Kicker style={{ color: colors.grey }}>{label}</Kicker>
      </Panel>
    </Pressable>
  );
}

const s = StyleSheet.create({
  bell: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  bellDot: { position: "absolute", top: 9, right: 10, width: 9, height: 9, borderRadius: 5, backgroundColor: colors.orange, borderWidth: 1.5, borderColor: colors.black },
  passStrip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 14,
    borderRadius: 18,
    borderWidth: 1.5,
    borderColor: colors.gold,
    backgroundColor: "rgba(242,193,78,0.1)",
  },
  passDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.success },
  fill: { flex: 1, backgroundColor: colors.black },
  head: { width: 72, height: 72, borderRadius: 36, overflow: "hidden", backgroundColor: colors.panel2, borderWidth: 2, borderColor: colors.orange, alignItems: "center", justifyContent: "center" },
  avatar: {
    width: 72,
    height: 72,
    borderRadius: 22,
    backgroundColor: colors.orange,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 2,
    borderColor: colors.sand,
  },
  streak: { backgroundColor: colors.orange, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5 },
  week: { flex: 1, height: 10, borderRadius: 5, backgroundColor: colors.greyDark },
  weekOn: { backgroundColor: colors.orange },
  weekNow: { borderWidth: 1.5, borderColor: colors.white },
});
