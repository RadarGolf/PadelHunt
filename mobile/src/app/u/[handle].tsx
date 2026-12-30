import { LinearGradient } from "expo-linear-gradient";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useId, useState, type ReactNode } from "react";
import { Image, Pressable, ScrollView, StyleSheet, useWindowDimensions, View, type StyleProp, type ViewStyle } from "react-native";
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withTiming } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Defs, LinearGradient as SvgLinear, Mask, RadialGradient, Rect, Stop } from "react-native-svg";
import { useAuth } from "@/lib/auth";
import { unblockPlayer } from "@/lib/blocks";
import { dayLabel, getPlayerPage, getProfile, sendFriendRequest, useLoad, type PlayerPage } from "@/lib/data";
import { inWords } from "@/lib/visit";
import { openTab } from "@/lib/nav";
import { BackButton, Face, GlassButton, Head, SOFT } from "@/ui/club";
import { MetalCoin, QuestCoin, initialsOf } from "@/ui/coin";
import { HunterLift } from "@/ui/HunterLift";
import { MoreIcon, TrophyIcon } from "@/ui/icons";
import { Button, ErrorNote, Loading, Txt, tap } from "@/ui/kit";
import { Ember, Grain } from "@/ui/light";
import { EASE, fade, rise } from "@/ui/motion";
import { OpenRow } from "@/ui/plan";
import { Crown } from "@/ui/podium";
import { noWidow } from "@/ui/quest";
import { colors, fonts } from "@/theme";

/**
 * A hunter's page, opened by tapping them anywhere (Sam, 22 Dec). A friend is you against them; anyone else
 * is their hunter and what they've won; a private profile is only an icon and a name. Your own head opens Me instead.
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
    return me?.handle ? getPlayerPage(me.handle).catch(() => null) : null;
  }, [uid]);
  const [more, setMore] = useState(false);
  const p = page.data;

  return (
    <View style={{ flex: 1, backgroundColor: colors.black }}>
      {p ? (
        p.private ? (
          <Private p={p} onChange={page.reload} />
        ) : p.rel === "friend" && p.headToHead ? (
          <Rival p={p} me={mine.data} />
        ) : (
          <Hunter p={p} onChange={page.reload} />
        )
      ) : (
        <>
          <Ember />
          <View style={{ flex: 1, justifyContent: "center", padding: 20, gap: 18 }}>
            {!uid ? (
              <>
                <Txt v="display" style={{ textAlign: "center" }} accessibilityRole="header">
                  Sign in to see Hunters
                </Txt>
                <Button label="Sign in or join" onPress={() => router.push("/sign-in")} />
              </>
            ) : page.error ? (
              <ErrorNote message={page.error} onRetry={page.reload} />
            ) : page.loading ? (
              <Loading />
            ) : (
              <>
                <Txt v="display" style={{ textAlign: "center" }} accessibilityRole="header">
                  We can&apos;t find that Hunter
                </Txt>
                <Txt style={{ textAlign: "center", color: SOFT }}>{noWidow("They may have changed their username or left PadelHunt.")}</Txt>
              </>
            )}
          </View>
        </>
      )}
      <BackButton onPress={() => (router.canGoBack() ? router.back() : router.replace("/friends"))} />
      {p && p.rel !== "me" && p.rel !== "blocked" ? (
        <>
          <View style={{ position: "absolute", top: insets.top + 8, right: 16 }}>
            <GlassButton label="Share, report or block" onPress={() => setMore(true)}>
              <MoreIcon color={colors.white} />
            </GlassButton>
          </View>
          <HunterLift handle={p.handle} name={nameOf(p)} canReport={!p.private} open={more} onClose={() => setMore(false)} onBlocked={page.reload} />
        </>
      ) : null}
    </View>
  );
}

const nameOf = (p: PlayerPage) => p.name?.trim() || `@${p.handle}`;
const firstName = (p: PlayerPage) => (p.name?.trim() || p.handle).split(/\s+/)[0]!;
const Cap = (t: string) => t[0]!.toUpperCase() + t.slice(1);
/** "@amyplays, Sheffield, Level 9", leaving the handle out where it's already the name. */
const about = (p: PlayerPage, ...rest: (string | null | undefined)[]) => [p.name?.trim() ? `@${p.handle}` : null, p.area, ...rest].filter(Boolean).join(", ");
const levelOf = (p: PlayerPage) => `Level ${p.level ?? 1}${p.pro ? ", Pro" : ""}`;

/* ---------- a friend: you against them ---------- */

/** On to how you two compare, on court and on The Hunt. */
const HeadLink = ({ handle, style }: { handle: string; style?: StyleProp<ViewStyle> }) => (
  <View style={style}>
    <OpenRow
      front={
        <View style={{ width: 34, alignItems: "center" }}>
          <TrophyIcon color="#FF8A3D" size={25} />
        </View>
      }
      title="Head-to-head"
      line="Matches you’ve played, and The Hunt"
      onPress={() => router.push({ pathname: "/head/[handle]", params: { handle } })}
    />
  </View>
);

function Rival({ p, me }: { p: PlayerPage; me: PlayerPage | null }) {
  const insets = useSafeAreaInsets();
  const { width: W } = useWindowDimensions();
  const h = p.headToHead!;
  const top = insets.top + 46;
  const tall = Math.min(356, W * 0.886);
  const stage = top + tall + 18;
  const rows: [string, number, number][] = [
    ["Clubs bagged", h.clubs[0], h.clubs[1]],
    ["This month", h.month[0], h.month[1]],
    ["Crowns", h.crowns[0], h.crowns[1]],
    ...(me?.stats && p.stats ? [["Quest Coins", me.stats.quest_coins, p.stats.quest_coins] as [string, number, number]] : []),
  ];
  const gap = h.clubs[1] - h.clubs[0];
  const clubs = (n: number) => `${Cap(inWords(n))} ${n === 1 ? "club" : "clubs"}`;
  const tip = gap >= 0 ? `${Cap(inWords(gap + 1))} new ${gap ? "clubs" : "club"} and you pass ${firstName(p)}.` : `${clubs(-gap)} ahead of ${firstName(p)}. Keep hunting.`;
  return (
    <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + 40 }}>
      <View style={{ height: stage, overflow: "hidden" }}>
        <Split width={W} height={stage} />
        <Animated.View entering={fade(0, 600)} style={{ position: "absolute", left: W * 0.02, top }}>
          <Figure p={me} name="You" tall={tall} />
        </Animated.View>
        <Animated.View entering={fade(120, 600)} style={{ position: "absolute", right: W * 0.01, top }}>
          <Figure p={p} name={nameOf(p)} tall={tall} turned />
        </Animated.View>
        <LinearGradient pointerEvents="none" colors={["rgba(5,4,4,0)", colors.black]} locations={[0, 0.9]} style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: stage * 0.36 }} />
      </View>

      <View style={{ marginTop: -44, paddingHorizontal: 22, flexDirection: "row", gap: 16 }}>
        <Name name="You" sub={me ? levelOf(me) : ""} />
        <Name name={firstName(p)} sub={levelOf(p)} right />
      </View>

      <View style={{ paddingHorizontal: 16, marginTop: 20, gap: 15 }}>
        {rows.map(([label, a, b], i) => (
          <Duel key={label} label={label} a={a} b={b} them={firstName(p)} delay={200 + i * 90} />
        ))}
      </View>
      <Txt style={{ fontFamily: fonts.bodySemi, fontSize: 18, textAlign: "center", marginTop: 24, paddingHorizontal: 24 }}>{noWidow(tip)}</Txt>
      <HeadLink handle={p.handle} style={{ marginTop: 20, paddingHorizontal: 16 }} />
      <Shelves p={p} />
    </ScrollView>
  );
}

function Name({ name, sub, right }: { name: string; sub: string; right?: boolean }) {
  const align = right ? ("right" as const) : ("left" as const);
  return (
    <View style={{ flex: 1 }}>
      <Txt v="title" style={{ textAlign: align }} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6}>
        {name}
      </Txt>
      <Txt style={{ fontSize: 15.5, color: "#D8CCC5", textAlign: align }}>{sub}</Txt>
    </View>
  );
}

/** Your orange on the left, their sand on the right, meeting on a slant. */
function Split({ width, height }: { width: number; height: number }) {
  const id = `split${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  const seam = { x: width / 2, y: height / 2 };
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Svg width={width} height={height}>
        <Defs>
          <RadialGradient id={`${id}a`} gradientUnits="userSpaceOnUse" cx={width * 0.16} cy={height * 0.56} fx={width * 0.16} fy={height * 0.56} r={height * 0.68}>
            <Stop offset="0" stopColor="#FFB070" />
            <Stop offset="0.28" stopColor="#F16001" />
            <Stop offset="0.62" stopColor="#8F1503" />
            <Stop offset="1" stopColor="#8F1503" stopOpacity={0} />
          </RadialGradient>
          <RadialGradient id={`${id}b`} gradientUnits="userSpaceOnUse" cx={width * 0.86} cy={height * 0.56} fx={width * 0.86} fy={height * 0.56} r={height * 0.68}>
            <Stop offset="0" stopColor="#F6E8D6" />
            <Stop offset="0.28" stopColor="#C6A988" />
            <Stop offset="0.62" stopColor="#54453A" />
            <Stop offset="1" stopColor="#15100D" />
          </RadialGradient>
          <SvgLinear id={`${id}s`} gradientUnits="userSpaceOnUse" x1={seam.x - 15} y1={seam.y - 4} x2={seam.x + 15} y2={seam.y + 4}>
            <Stop offset="0" stopColor="#000" />
            <Stop offset="1" stopColor="#FFF" />
          </SvgLinear>
          <Mask id={`${id}m`} maskUnits="userSpaceOnUse" x={0} y={0} width={width} height={height}>
            <Rect width={width} height={height} fill={`url(#${id}s)`} />
          </Mask>
        </Defs>
        <Rect width={width} height={height} fill={`url(#${id}a)`} />
        <Rect width={width} height={height} fill={`url(#${id}b)`} mask={`url(#${id}m)`} />
      </Svg>
      <Grain opacity={0.06} />
    </View>
  );
}

/** A hunter standing up, from the picture taken when they last saved their look; their icon if there isn't one. */
function Figure({ p, name, tall, turned }: { p: PlayerPage | null; name: string; tall: number; turned?: boolean }) {
  const width = (tall * 9) / 16;
  if (p?.full) return <Image source={{ uri: p.full }} style={[{ width, height: tall }, turned && { transform: [{ scaleX: -1 }] }]} resizeMode="contain" accessibilityLabel={name === "You" ? "Your Hunter" : `${name}'s Hunter`} />;
  return (
    <View style={{ width, height: tall, alignItems: "center", justifyContent: "center" }}>
      <Face handle={name.replace(/^@/, "")} head={p?.head} size={width * 0.7} ground="rgba(20,6,2,0.4)" />
    </View>
  );
}

/** One thing you're both counted on. The leader's side is lit, and the bar slides to where it stands. */
function Duel({ label, a, b, them, delay }: { label: string; a: number; b: number; them: string; delay: number }) {
  const reduce = useReducedMotion();
  // A side with nothing still shows a sliver, so the bar always has two ends.
  const share = a + b ? Math.max(0.04, Math.min(0.96, a / (a + b))) : 0.5;
  const v = useSharedValue(reduce ? share : 0.5);
  useEffect(() => {
    v.set(withDelay(reduce ? 0 : delay, withTiming(share, { duration: reduce ? 0 : 900, easing: EASE })));
  }, [share, delay, reduce, v]);
  const left = useAnimatedStyle(() => ({ flexGrow: v.value }));
  const right = useAnimatedStyle(() => ({ flexGrow: 1 - v.value }));
  const lose = "#B9AFA9";
  return (
    <View accessible accessibilityLabel={`${label}: you ${a}, ${them} ${b}`}>
      <View style={{ flexDirection: "row", alignItems: "baseline", paddingHorizontal: 6 }}>
        <Txt style={[s.num, { color: a > b ? colors.white : lose }]}>{a}</Txt>
        <Txt style={{ color: "#D8CCC5" }}>{label}</Txt>
        <Txt style={[s.num, { textAlign: "right", color: b > a ? colors.white : lose }]}>{b}</Txt>
      </View>
      <View style={{ flexDirection: "row", gap: 5, marginTop: 6 }}>
        <Animated.View style={[s.bar, { backgroundColor: "#4A2415" }, left]}>
          {a > b ? <LinearGradient colors={[colors.red, colors.orangeHot]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={StyleSheet.absoluteFill} /> : null}
        </Animated.View>
        <Animated.View style={[s.bar, { backgroundColor: b > a ? colors.sand : "#3F3731" }, right]} />
      </View>
    </View>
  );
}

/* ---------- not friends yet, and how your own page looks to others ---------- */

function Hunter({ p, onChange }: { p: PlayerPage; onChange: () => void }) {
  const insets = useSafeAreaInsets();
  const st = p.stats!;
  const top = insets.top + 34;
  const tall = 366;
  return (
    <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + 40 }}>
      <View style={{ height: top + tall, alignItems: "center", overflow: "hidden" }}>
        <Glow />
        <Animated.View entering={fade(0, 600)} style={{ marginTop: top }}>
          <Figure p={p} name={nameOf(p)} tall={tall} />
        </Animated.View>
        <LinearGradient pointerEvents="none" colors={["rgba(5,4,4,0)", colors.black]} locations={[0, 0.8]} style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: (top + tall) * 0.36 }} />
      </View>
      <View style={{ marginTop: -40, paddingHorizontal: 16 }}>
        <Title p={p} sub={about(p, levelOf(p))} />
        <View style={{ marginTop: 22 }}>{p.rel === "me" ? <Button label="Change your look" onPress={() => router.push("/character")} /> : <FriendButton p={p} onChange={onChange} />}</View>
        <Animated.View entering={rise(140)} style={{ flexDirection: "row", marginTop: 24 }}>
          <Stat value={st.clubs} label={st.clubs === 1 ? "club" : "clubs"} />
          <Stat value={st.quest_coins} label={st.quest_coins === 1 ? "Quest Coin" : "Quest Coins"} />
          <Stat value={st.crowns} label={st.crowns === 1 ? "Crown" : "Crowns"} />
        </Animated.View>
        {p.rel !== "me" && p.common ? (
          <Txt style={{ textAlign: "center", color: SOFT, marginTop: 20 }}>{noWidow(`You've both bagged ${p.common === 1 ? "one of the same clubs" : `${inWords(p.common)} of the same clubs`}.`)}</Txt>
        ) : null}
        {p.rel !== "me" ? <HeadLink handle={p.handle} style={{ marginTop: 20 }} /> : null}
      </View>
      <Shelves p={p} />
    </ScrollView>
  );
}

function Title({ p, sub }: { p: PlayerPage; sub: string }) {
  return (
    <Animated.View entering={rise(60)}>
      <Txt v="display" style={{ textAlign: "center" }} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6} accessibilityRole="header">
        {nameOf(p)}
      </Txt>
      {sub ? <Txt style={{ textAlign: "center", color: "#EBD9CD", marginTop: 6 }}>{sub}</Txt> : null}
    </Animated.View>
  );
}

function Stat({ value, label }: { value: number; label: string }) {
  return (
    <View style={{ flex: 1, alignItems: "center" }} accessible accessibilityLabel={`${value} ${label}`}>
      <Txt style={{ fontFamily: fonts.display, fontSize: 32, lineHeight: 36, letterSpacing: -1 }}>{value}</Txt>
      <Txt style={{ color: "#D8CCC5" }}>{label}</Txt>
    </View>
  );
}

/** The light behind one hunter: orange, or an unlit grey for someone who keeps to themselves. */
function Glow({ unlit }: { unlit?: boolean }) {
  const id = `glow${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  const c = unlit ? ["#4C423C", "#3A322D", "#1C1715"] : ["#FFB070", "#F16001", "#8F1503"];
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Svg width="100%" height="100%" viewBox="0 0 100 100" preserveAspectRatio="none">
        <Defs>
          <RadialGradient id={id} cx="50%" cy="54%" r="62%">
            <Stop offset="0" stopColor={c[0]} />
            <Stop offset="0.24" stopColor={c[1]} />
            <Stop offset="0.56" stopColor={c[2]} />
            <Stop offset="0.92" stopColor={c[2]} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Rect width={100} height={100} fill={`url(#${id})`} />
      </Svg>
      <Grain opacity={0.05} />
    </View>
  );
}

/** Add, accept or already asked, depending on where the two of you stand. */
function FriendButton({ p, onChange }: { p: PlayerPage; onChange: () => void }) {
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const add = async () => {
    setBusy(true);
    setNote(await sendFriendRequest(p.handle));
    setBusy(false);
    tap("success");
    onChange();
  };
  if (p.rel === "outgoing") return <Button kind="secondary" label="Request sent" disabled />;
  return (
    <View style={{ gap: 10 }}>
      <Button label={p.rel === "incoming" ? "Accept friend request" : p.private ? "Send friend request" : "Add friend"} busy={busy} onPress={add} />
      {note ? (
        <Txt style={{ textAlign: "center" }} accessibilityLiveRegion="polite">
          {note}
        </Txt>
      ) : null}
    </View>
  );
}

/* ---------- private ---------- */

function Private({ p, onChange }: { p: PlayerPage; onChange: () => void }) {
  const insets = useSafeAreaInsets();
  const them = firstName(p);
  const blocked = p.rel === "blocked";
  const [busy, setBusy] = useState(false);
  const unblock = async () => {
    setBusy(true);
    await unblockPlayer(p.handle);
    setBusy(false);
    onChange();
  };
  return (
    <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + 40 }}>
      <View style={{ height: insets.top + 316, alignItems: "center", justifyContent: "center", paddingTop: insets.top + 24 }}>
        <Glow unlit />
        <LinearGradient pointerEvents="none" colors={["rgba(5,4,4,0)", colors.black]} style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: 120 }} />
        <Animated.View entering={fade(0, 600)}>
          <Face handle={p.handle} head={p.head} size={168} ground="#2E2723" />
        </Animated.View>
      </View>
      <View style={{ paddingHorizontal: 16 }}>
        <Title p={p} sub={about(p)} />
        <Txt style={{ fontSize: 18, lineHeight: 26, textAlign: "center", color: SOFT, marginTop: 24, marginBottom: 24, paddingHorizontal: 14 }}>
          {noWidow(blocked ? `You blocked ${them}. They can’t add you, invite you or open your page.` : `${them} keeps their hunt private. Friends can see their Hunter, Coins and clubs.`)}
        </Txt>
        {blocked ? <Button kind="secondary" label="Unblock" busy={busy} onPress={unblock} /> : <FriendButton p={p} onChange={onChange} />}
      </View>
    </ScrollView>
  );
}

/* ---------- what they've won ---------- */

function Shelves({ p }: { p: PlayerPage }) {
  const { width: W } = useWindowDimensions();
  const size = Math.min(104, (W - 56) / 3);
  const whose = p.rel === "me" ? "Your" : `${firstName(p)}'s`;
  return (
    <View style={{ paddingHorizontal: 16 }}>
      {p.showcase?.length ? (
        <>
          <Head style={s.head}>{`${whose} favourites`}</Head>
          <Wall>
            {p.showcase.map((b) => (
              <QuestCoin key={b.slug} slug={b.slug} size={size} label={initialsOf(b.name)} view={{ title: b.name, status: `One of ${p.rel === "me" ? "your" : `${firstName(p)}'s`} favourites` }} />
            ))}
          </Wall>
        </>
      ) : null}
      {p.recent?.length ? (
        <>
          <Head style={s.head}>Lately</Head>
          {p.recent.map((e) => (
            <Pressable
              key={`${e.kind}-${e.slug}-${e.at}`}
              accessibilityRole="button"
              onPress={() => {
                tap();
                if (e.kind === "quest") openTab("/quests");
                else router.push({ pathname: "/club/[slug]", params: { slug: e.slug } });
              }}
              style={({ pressed }) => [s.event, pressed && { opacity: 0.7 }]}
            >
              <View style={{ width: 48, alignItems: "center" }}>{e.kind === "quest" ? <QuestCoin slug={e.slug} size={48} /> : e.kind === "crown" ? <Crown size={40} /> : <MetalCoin size={48} tier="bronze" club={e.slug} />}</View>
              <View style={{ flex: 1 }}>
                <Txt style={{ fontFamily: fonts.bodySemi, fontSize: 17 }} numberOfLines={2}>
                  {noWidow(e.title)}
                </Txt>
                <Txt style={{ fontSize: 15, color: colors.grey }}>{whenLabel(e.at)}</Txt>
              </View>
            </Pressable>
          ))}
        </>
      ) : null}
      {p.clubs?.length ? (
        <>
          <Head style={s.head}>{`${whose} clubs`}</Head>
          <Wall>
            {p.clubs.slice(0, 6).map((c) => (
              <Pressable
                key={c.slug}
                accessibilityRole="button"
                accessibilityLabel={`${c.name}, ${c.tier}`}
                onPress={() => {
                  tap();
                  router.push({ pathname: "/club/[slug]", params: { slug: c.slug } });
                }}
              >
                <MetalCoin size={size} tier={c.tier} initials={initialsOf(c.name)} club={c.slug} />
              </Pressable>
            ))}
          </Wall>
        </>
      ) : null}
    </View>
  );
}

const Wall = ({ children }: { children: ReactNode[] }) => (
  <View style={{ flexDirection: "row", flexWrap: "wrap", rowGap: 14 }}>
    {children.map((c, i) => (
      <View key={i} style={{ width: "33.33%", alignItems: "center" }}>
        {c}
      </View>
    ))}
  </View>
);

const whenLabel = (at: string) => dayLabel(new Date(at).toLocaleDateString("en-CA", { timeZone: "Europe/London" }));

const s = StyleSheet.create({
  num: { flex: 1, fontFamily: fonts.display, fontSize: 25, letterSpacing: -0.6 },
  bar: { flexBasis: 0, height: 9, borderRadius: 5, overflow: "hidden" },
  head: { marginTop: 34, marginBottom: 14 },
  event: { flexDirection: "row", alignItems: "center", gap: 14, paddingVertical: 9, minHeight: 64 },
});
