import { LinearGradient } from "expo-linear-gradient";
import { router, useFocusEffect } from "expo-router";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { Pressable, RefreshControl, ScrollView, StyleSheet, useWindowDimensions, View } from "react-native";
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAuth } from "@/lib/auth";
import { defaultLook, getWardrobe } from "@/lib/character";
import {
  getCollection,
  getFeed,
  getFriends,
  getMyCrowns,
  getPasses,
  getPlayer,
  getPro,
  getProfile,
  getShipments,
  getShowcase,
  getUnreadCount,
  timesLabel,
  useLoad,
  type PlayerSummary,
  type ProState,
} from "@/lib/data";
import { getCrew } from "@/lib/plan";
import { setRequests, useRequests } from "@/lib/requests";
import { FriendsRow } from "@/ui/boards";
import { CHAR_RATIO, Character } from "@/ui/Character";
import { BellIcon } from "@/ui/club-icons";
import { MetalCoin, QuestCoin, initialsOf } from "@/ui/coin";
import { CrownIcon, GearIcon, HangerIcon } from "@/ui/icons";
import { Button, Chip, ErrorNote, Loading, Txt, tap } from "@/ui/kit";
import { Glass, Halo } from "@/ui/light";
import { EASE, fade } from "@/ui/motion";
import { Faces, OpenRow } from "@/ui/plan";
import { Portraits, type PortraitsHandle } from "@/ui/Portraits";
import { noWidow } from "@/ui/quest";
import { colors, fonts, TAB_SPACE } from "@/theme";

/** Me: your hunter first (Sam, 21 Dec). The only light on the screen is behind them. */
export default function MeScreen() {
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const coin = Math.min(120, Math.floor((width - 32) / 3 - 14));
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
    const [player, profile, collection, showcase, posted, crowns, pro, wardrobe, passes] = await Promise.all([
      getPlayer(uid),
      getProfile(uid),
      getCollection(),
      getShowcase(),
      getShipments().catch(() => []),
      getMyCrowns().catch(() => []),
      getPro().catch(() => null),
      getWardrobe(uid).catch(() => null),
      getPasses().catch(() => ({ ready: [], later: [] })),
    ]);
    const needsAddress = posted.some((x) => x.status === "needs_address");
    return { player, profile, collection, showcase, needsAddress, crowns, pro, wardrobe, passes: passes.ready };
  }, [uid]);

  // A hunter with no pictures for friends to see gets them taken here (new art clears the old ones).
  const pictures = useRef<PortraitsHandle>(null);
  const taken = useRef(false);
  const crew = useLoad(() => (uid ? getCrew().catch(() => null) : Promise.resolve(null)), [uid]);
  // Your friends, and the last thing one of them did.
  const friends = useLoad(async () => {
    if (!uid) return null;
    const all = await getFriends();
    setRequests(all.filter((f) => f.state === "incoming").length);
    const mates = all.filter((f) => f.state === "friend");
    const news = mates.length ? await getFeed("friends").catch(() => null) : null;
    return { mates, latest: news?.items.find((x) => mates.some((m) => m.handle === x.handle)) ?? null };
  }, [uid]);
  const requests = useRequests();

  const [pulled, setPulled] = useState(false);
  if (pulled && !data.loading) setPulled(false);

  if (!session) {
    return (
      <View style={s.fill}>
        <Halo width={520} height={520} style={{ alignSelf: "center", top: insets.top + 10 }} />
        <View style={{ flex: 1, justifyContent: "flex-end", alignItems: "center", paddingHorizontal: 24, paddingBottom: TAB_SPACE + insets.bottom + 24, gap: 10 }}>
          <View style={{ flex: 1, justifyContent: "center", paddingTop: insets.top + 40 }}>
            <QuestCoin slug="first-club" size={230} />
          </View>
          <Txt v="display" style={{ textAlign: "center" }} accessibilityRole="header">
            Every club you play, kept
          </Txt>
          <Txt style={{ textAlign: "center", color: colors.sand, marginBottom: 12 }}>{noWidow("Make a hunter, collect a coin at each club and win prizes as you level up.")}</Txt>
          <Button label="Sign in or join" style={{ alignSelf: "stretch" }} onPress={() => router.push("/sign-in")} />
          <Button kind="ghost" label="Settings" style={{ alignSelf: "stretch" }} onPress={() => router.push("/settings")} />
        </View>
      </View>
    );
  }

  const d = data.data;
  const p = d?.player;
  const w = d?.wardrobe;
  const look = w?.look ?? null;
  const shown = w ? (look ?? defaultLook(w)) : null;
  const name = d?.profile?.handle ? `@${d.profile.handle}` : (d?.profile?.displayName ?? "New hunter");
  const towns = new Set((d?.collection ?? []).map((c) => c.town).filter(Boolean)).size;
  const clubs = d?.collection.length ?? 0;
  const about = p
    ? [d?.pro?.pro ? "Hunter Pro" : null, `Level ${p.level}`, d?.profile?.homeArea?.name, p.streak > 0 ? `on a ${p.streak} week streak` : null].filter(Boolean).join(", ")
    : "";
  const openStudio = () => {
    tap();
    router.push(look ? "/character" : { pathname: "/character", params: { first: "1" } });
  };
  // The wall leads with the coins you picked; club coins fill what's left of two rows.
  const picked = (d?.showcase ?? []).slice(0, WALL);
  const filler = (d?.collection ?? []).slice(0, WALL - picked.length);
  const tall = Math.min(388, height * 0.46);

  return (
    <View style={s.fill}>
      {uid && w && look && !w.headPath ? (
        <>
          <Portraits
            ref={pictures}
            wardrobe={w}
            look={look}
            onReady={() => {
              if (taken.current) return;
              taken.current = true;
              pictures.current?.save(uid);
            }}
          />
          <View style={[StyleSheet.absoluteFill, { backgroundColor: colors.black }]} />
        </>
      ) : null}
      <ScrollView
        contentContainerStyle={{ paddingBottom: TAB_SPACE + insets.bottom + 24 }}
        refreshControl={
          <RefreshControl
            refreshing={pulled}
            onRefresh={() => {
              setPulled(true);
              data.reload();
              friends.reload();
              crew.reload();
            }}
            tintColor={colors.white}
            progressViewOffset={insets.top}
          />
        }
      >
        <View style={{ height: insets.top + 8 + tall, alignItems: "center", justifyContent: "flex-end", overflow: "hidden" }}>
          <Halo width={tall * 1.42} height={tall * 1.3} style={{ top: insets.top - tall * 0.08 }} />
          {w && shown ? (
            <Animated.View entering={fade(0, 700)}>
              <Pressable onPress={openStudio} accessibilityRole="button" accessibilityLabel={look ? "Your hunter. Change your look" : "Make your hunter"}>
                <Character wardrobe={w} look={shown} width={tall / CHAR_RATIO} style={{ opacity: look ? 1 : 0.35 }} />
              </Pressable>
            </Animated.View>
          ) : null}
          <LinearGradient pointerEvents="none" colors={["rgba(5,4,4,0)", colors.black]} style={s.ground} />
          <View pointerEvents="box-none" style={[s.tools, { top: insets.top + 8 }]}>
            <Tool label="Settings" onPress={() => router.push("/settings")}>
              <GearIcon color={colors.white} />
            </Tool>
            <View style={{ flex: 1 }} />
            {look ? (
              <Tool label="Change your look" onPress={openStudio}>
                <HangerIcon color={colors.white} />
              </Tool>
            ) : null}
            <Tool label={unread ? `Notifications, ${unread} new` : "Notifications"} onPress={() => router.push("/inbox")}>
              <BellIcon size={21} color={colors.white} />
              {unread ? <View style={s.dot} /> : null}
            </Tool>
          </View>
        </View>

        <View style={{ paddingHorizontal: 16, marginTop: -26 }}>
          <Txt v="display" style={{ textAlign: "center" }} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6} accessibilityRole="header">
            {name}
          </Txt>
          {about ? <Txt style={{ textAlign: "center", color: colors.sand, marginTop: 5 }}>{noWidow(about)}</Txt> : null}

          {data.error ? (
            <View style={{ marginTop: 20 }}>
              <ErrorNote message={data.error} onRetry={data.reload} />
            </View>
          ) : null}
          {!d && data.loading ? <Loading /> : null}

          {d && p ? (
            <>
              {w && !look && shown ? <Button label="Make your hunter" onPress={openStudio} style={{ marginTop: 20 }} /> : null}

              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Level ${p.level}. ${p.xp.toLocaleString("en-GB")} XP. ${toNext(p)}. Opens the level road`}
                onPress={() => {
                  tap();
                  router.push("/level-road");
                }}
                style={{ marginTop: 22, gap: 9 }}
              >
                <LevelBar value={p.bar} />
                <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
                  <Txt style={{ fontSize: 15 }}>{p.xp.toLocaleString("en-GB")} XP</Txt>
                  <Txt style={{ fontSize: 15, color: colors.sand }}>{toNext(p)}</Txt>
                </View>
              </Pressable>

              <View style={{ marginTop: 22, gap: 10 }}>
                {crew.loading && !crew.data ? null : (
                  <OpenRow
                    front={crew.data ? <Faces people={crew.data.members} size={40} ring={colors.card} max={3} /> : undefined}
                    title={crew.data?.name ?? "Your crew"}
                    line={crew.data ? `${crew.data.members.length} of ${crew.data.max} hunters, ${crew.data.clubs} ${crew.data.clubs === 1 ? "club" : "clubs"}` : "Two to eight friends, hunting together"}
                    hint="Opens your crew"
                    onPress={() => router.navigate("/crew")}
                  />
                )}
                {friends.data ? <FriendsRow mates={friends.data.mates} waiting={requests} latest={friends.data.latest} /> : null}
              </View>

              {d.needsAddress ? (
                <Pressable accessibilityRole="button" onPress={() => router.push("/rewards")} style={[s.row, { height: undefined, paddingVertical: 16, marginTop: 22, backgroundColor: colors.white }]}>
                  <View style={{ flex: 1 }}>
                    <Txt v="h2" style={{ color: colors.black }}>
                      We have something to post you
                    </Txt>
                    <Txt style={{ fontSize: 15, color: "#4A413C" }}>Add your address to get it</Txt>
                  </View>
                </Pressable>
              ) : null}

              <View style={s.head}>
                <Txt v="title" style={{ flex: 1 }} accessibilityRole="header">
                  {clubs === 0 ? "No clubs yet" : `${clubs} ${clubs === 1 ? "club" : "clubs"}, ${towns} ${towns === 1 ? "town" : "towns"}`}
                </Txt>
                {clubs ? <Chip label="See all" onPress={() => router.push("/collection")} /> : null}
              </View>
              {picked.length + filler.length ? (
                <View style={s.wall}>
                  {picked.map((b) => (
                    <View key={`b${b.id}`} style={s.coin}>
                      <QuestCoin slug={b.slug} size={coin} label={initialsOf(b.name)} view={{ title: b.name, status: "One of your favourites" }} />
                    </View>
                  ))}
                  {filler.map((c) => (
                    <Pressable
                      key={`c${c.clubId}`}
                      style={s.coin}
                      accessibilityRole="button"
                      accessibilityLabel={`${c.name}, ${c.visits} ${c.visits === 1 ? "visit" : "visits"}`}
                      onPress={() => {
                        tap();
                        router.push({ pathname: "/club/[slug]", params: { slug: c.slug } });
                      }}
                    >
                      <MetalCoin size={coin} tier={c.tier} initials={initialsOf(c.name)} />
                    </Pressable>
                  ))}
                </View>
              ) : (
                <View style={{ gap: 14 }}>
                  <Txt style={{ color: colors.sand }}>{noWidow("Scan the PadelHunt code at a partner club’s desk and its coin goes here.")}</Txt>
                  <Button label="Find a club" onPress={() => router.navigate("/map")} />
                </View>
              )}
              {picked.length ? <Button kind="secondary" label="Choose your coins" onPress={() => router.push("/showcase")} style={{ marginTop: 18 }} /> : null}

              <View style={{ marginTop: 30, gap: 10 }}>
                <Row
                  label="Passes"
                  value={d.passes.length ? `${d.passes.length} ready to use` : "None live today"}
                  onPress={() => router.push("/passes")}
                  lit={d.passes.length > 0}
                />
                <Row label="Hunter Pro" value={proLine(d.pro)} onPress={() => router.push("/pro")} />
              </View>

              <View style={s.panel}>
                <Txt v="h2">{p.streak > 0 ? `${p.streak} week streak` : "Start a streak"}</Txt>
                <Txt v="small" style={{ fontSize: 15 }}>
                  {p.streak > 0 ? "Scan once a week to keep it going." : "Scan at a club once a week to build one."}
                </Txt>
                <View style={{ flexDirection: "row", gap: 6, marginTop: 14 }} accessible accessibilityLabel={`${p.weeks.filter((x) => x.scanned).length} of the last ${p.weeks.length} weeks scanned`}>
                  {p.weeks.map((x) => (
                    <View key={x.week} style={[s.week, x.scanned && s.weekOn, x.current && !x.scanned && s.weekNow]} />
                  ))}
                </View>
              </View>

              {d.crowns.length ? (
                <View style={[s.panel, { gap: 4 }]}>
                  <Txt v="h2" style={{ marginBottom: 6 }}>
                    Your Crowns
                  </Txt>
                  {d.crowns.map((c) => (
                    <Pressable
                      key={c.clubId}
                      accessibilityRole="link"
                      onPress={() => router.push({ pathname: "/club/[slug]/crown", params: { slug: c.slug } })}
                      style={{ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 44 }}
                    >
                      <CrownIcon size={20} color={colors.gold} />
                      <Txt style={{ flex: 1 }} numberOfLines={1}>
                        {c.name}
                      </Txt>
                      <Txt v="small">{[c.wins ? `Won ${c.wins === 1 ? "once" : `${c.wins} times`}` : null, c.leadingNow ? (c.wins ? "leading now" : "Leading now") : null].filter(Boolean).join(", ")}</Txt>
                    </Pressable>
                  ))}
                </View>
              ) : null}
            </>
          ) : null}
        </View>
      </ScrollView>
    </View>
  );
}

const WALL = 6;

const toNext = (p: PlayerSummary) => (p.nextXp != null && p.nextLevel ? `${(p.nextXp - p.xp).toLocaleString("en-GB")} to Level ${p.nextLevel}` : "Top level");

function proLine(pro: ProState | null) {
  if (pro?.pro) return "You’re in";
  if (pro?.held) return `${pro.held} ${pro.held === 1 ? "prize" : "prizes"} held for you`;
  return pro && pro.multiplier !== 2 ? `${timesLabel(pro.multiplier)} XP and prizes` : "Double XP and prizes";
}

/** The thick, lit level bar. It fills when the screen opens. */
function LevelBar({ value }: { value: number }) {
  const reduce = useReducedMotion();
  const v = useSharedValue(reduce ? value : 0);
  useEffect(() => {
    v.set(withTiming(value, { duration: reduce ? 0 : 1100, easing: EASE }));
  }, [value, reduce, v]);
  const fill = useAnimatedStyle(() => ({ width: `${Math.max(4, v.value * 100)}%` }));
  return (
    <View style={s.track}>
      <Animated.View style={[s.fillBar, fill]}>
        <LinearGradient colors={[colors.red, colors.orangeHot, "#FFC08A"]} locations={[0, 0.7, 1]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={{ flex: 1, borderRadius: 7 }} />
      </Animated.View>
    </View>
  );
}

function Tool({ label, onPress, children }: { label: string; onPress: () => void; children: ReactNode }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={() => {
        tap();
        onPress();
      }}
      style={({ pressed }) => ({ opacity: pressed ? 0.7 : 1 })}
    >
      <Glass radius={24} style={{ width: 48, height: 48 }}>
        <View style={{ flex: 1, alignItems: "center", justifyContent: "center" }}>{children}</View>
      </Glass>
    </Pressable>
  );
}

function Row({ label, value, onPress, lit }: { label: string; value: string; onPress: () => void; lit?: boolean }) {
  const ink = lit ? colors.black : colors.white;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={value ? `${label}, ${value}` : label}
      onPress={() => {
        tap();
        onPress();
      }}
      style={({ pressed }) => [s.row, { backgroundColor: lit ? colors.orangeHot : colors.card, transform: [{ scale: pressed ? 0.98 : 1 }] }]}
    >
      <Txt style={{ fontFamily: fonts.bodySemi, fontSize: 19, letterSpacing: -0.3, color: ink }}>{label}</Txt>
      <Txt style={{ flex: 1, textAlign: "right", color: lit ? colors.black : colors.sand }} numberOfLines={1}>
        {value}
      </Txt>
    </Pressable>
  );
}

const s = StyleSheet.create({
  fill: { flex: 1, backgroundColor: colors.black },
  ground: { position: "absolute", left: 0, right: 0, bottom: 0, height: 96 },
  tools: { position: "absolute", left: 16, right: 16, flexDirection: "row", gap: 8 },
  dot: { position: "absolute", top: 12, right: 13, width: 10, height: 10, borderRadius: 5, backgroundColor: colors.orangeHot },
  track: { height: 14, borderRadius: 7, backgroundColor: "rgba(255,255,255,0.12)" },
  fillBar: { height: 14, borderRadius: 7, boxShadow: "0 0 24px rgba(241,96,1,0.75)" },
  head: { flexDirection: "row", alignItems: "center", gap: 12, marginTop: 34, marginBottom: 16 },
  wall: { flexDirection: "row", flexWrap: "wrap", rowGap: 14 },
  coin: { width: "33.33%", alignItems: "center" },
  row: { height: 68, borderRadius: 24, paddingHorizontal: 22, flexDirection: "row", alignItems: "center", gap: 14, overflow: "hidden" },
  panel: { backgroundColor: colors.panel, borderRadius: 24, padding: 22, marginTop: 10 },
  week: { flex: 1, height: 10, borderRadius: 5, backgroundColor: colors.greyDark },
  weekOn: { backgroundColor: colors.orangeHot },
  weekNow: { backgroundColor: "#7A6E67" },
});
