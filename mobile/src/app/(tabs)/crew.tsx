import { LinearGradient } from "expo-linear-gradient";
import { router } from "expo-router";
import { useState } from "react";
import { Pressable, RefreshControl, ScrollView, StyleSheet, View } from "react-native";
import Animated from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useUserId } from "@/lib/auth";
import { getCompete, getCrewLevel, type Compete, type CrewLevel } from "@/lib/compete";
import { place } from "@/lib/compete-words";
import { getFigures, getProfile, useLoad } from "@/lib/data";
import { openHunter } from "@/lib/hunter";
import { getCrews, getCrewQuests, type Crew, type CrewInvite, type CrewQuest } from "@/lib/plan";
import { callOf, cap, leaderLine } from "@/lib/plan-words";
import { inWords } from "@/lib/visit";
import { bannerOf } from "@/lib/banners";
import { colors, fonts, TAB_SPACE } from "@/theme";
import { ChevronRight, GlassButton } from "@/ui/club";
import { CrewBadge } from "@/ui/CrewBadge";
import { crewShare } from "@/ui/crew-quests";
import { LeaveLift, MemberLift } from "@/ui/crew";
import { ChevronLeft, PenIcon, PlusIcon } from "@/ui/icons";
import { Button, ErrorNote, Loading, Txt, tap } from "@/ui/kit";
import { Halo } from "@/ui/light";
import { cascade, rise } from "@/ui/motion";
import { CrewCoin, Faces, Facts, HotBar, LineUp, OpenRow, SAND, SOFT } from "@/ui/plan";
import { daysLeftOf, LitCard, noWidow } from "@/ui/quest";

const STAGE = 258;

/** Your crew: who's in it, what you're hunting together and where to go next. */
export default function CrewScreen() {
  const insets = useSafeAreaInsets();
  const uid = useUserId();
  const data = useLoad(async () => {
    if (!uid) return null;
    const { crew, invites } = await getCrews();
    if (crew) return { crew, invites, quests: await getCrewQuests().catch(() => [] as CrewQuest[]), me: null };
    // No crew yet: you, standing on your own.
    const handle = (await getProfile(uid))?.handle ?? "";
    return { crew: null, invites, quests: [], me: { handle, me: true, full: (await getFigures([handle])).get(handle)?.full ?? null } };
  }, [uid]);
  const crew = data.data?.crew ?? null;
  const standing = useLoad(() => (crew ? Promise.all([getCompete().catch(() => null), getCrewLevel().catch(() => null)]) : Promise.resolve([null, null] as [null, null])), [crew?.id]);
  const [pulled, setPulled] = useState(false);
  const [who, setWho] = useState<string | null>(null);
  const [leaving, setLeaving] = useState(false);
  if (pulled && !data.loading) setPulled(false);

  const banner = standing.data?.[1]?.banner;
  const quest = (data.data?.quests ?? []).filter((q) => !q.completedAt).sort((a, b) => crewShare(b) - crewShare(a))[0] ?? null;
  const people = crew?.members ?? (data.data?.me ? [data.data.me] : []);

  return (
    <View style={{ flex: 1, backgroundColor: colors.black }}>
      <ScrollView
        contentContainerStyle={{ paddingBottom: TAB_SPACE + insets.bottom + 24 }}
        refreshControl={
          <RefreshControl
            refreshing={pulled}
            onRefresh={() => {
              setPulled(true);
              data.reload();
            }}
            tintColor={colors.white}
            progressViewOffset={insets.top}
          />
        }
      >
        <View style={{ height: insets.top + 34 + STAGE, overflow: "hidden", justifyContent: "flex-end" }}>
          <Halo width={560} height={430} tone={banner && banner !== "ember" ? bannerOf(banner) : undefined} style={{ alignSelf: "center", top: insets.top - 44 }} />
          <LineUp people={people} height={STAGE} onPick={(h, me) => (me || !crew ? openHunter(h, me) : setWho(h))} />
          <LinearGradient pointerEvents="none" colors={["rgba(5,4,4,0)", colors.black]} style={s.ground} />
        </View>
        <View style={{ paddingHorizontal: 16, marginTop: -14 }}>
          {crew ? <Mine crew={crew} quest={quest} compete={standing.data?.[0] ?? null} level={standing.data?.[1] ?? null} /> : null}
          {crew && data.data?.invites.length ? <Asked invites={data.data.invites} /> : null}
          {crew ? (
            <Pressable onPress={() => setLeaving(true)} accessibilityRole="button" style={({ pressed }) => ({ height: 52, alignItems: "center", justifyContent: "center", marginTop: 14, opacity: pressed ? 0.7 : 1 })}>
              <Txt style={{ fontFamily: fonts.bodyMedium, color: "#D5C9C2" }}>Leave the Crew</Txt>
            </Pressable>
          ) : null}
          {data.data && !crew ? (
            <View style={{ gap: 8 }}>
              <Txt v="display" style={{ textAlign: "center" }} accessibilityRole="header">
                Hunt as a Crew
              </Txt>
              <Txt style={{ textAlign: "center", color: SOFT, marginBottom: 16 }}>{noWidow("Up to 12 friends, bagging clubs together.")}</Txt>
              {data.data.invites.length ? <Asked invites={data.data.invites} /> : null}
              <Button label="Start a Crew" onPress={() => router.push("/crew-name")} />
            </View>
          ) : null}
          {data.error ? <ErrorNote message={data.error} onRetry={data.reload} /> : null}
          {!data.data && data.loading ? <Loading /> : null}
        </View>
      </ScrollView>
      <View pointerEvents="box-none" style={{ position: "absolute", top: insets.top + 10, left: 16, right: 16, flexDirection: "row", justifyContent: "space-between" }}>
        <GlassButton label="Back" onPress={() => (router.canGoBack() ? router.back() : router.navigate("/compete"))}>
          <ChevronLeft color={colors.white} size={23} />
        </GlassButton>
        <View style={{ flexDirection: "row", gap: 8 }}>
          {crew?.isCaptain ? (
            <GlassButton label="Rename the Crew" onPress={() => router.push("/crew-name")}>
              <PenIcon color={colors.white} />
            </GlassButton>
          ) : null}
          {crew ? (
            <GlassButton label="Add to your Crew" onPress={() => router.push("/crew-add")}>
              <PlusIcon color={colors.white} />
            </GlassButton>
          ) : null}
        </View>
      </View>
      {crew ? <MemberLift crew={crew} handle={who} quest={quest} onClose={() => setWho(null)} onChanged={data.reload} /> : null}
      {crew ? <LeaveLift crew={crew} open={leaving} onClose={() => setLeaving(false)} onLeft={data.reload} /> : null}
    </View>
  );
}

/** Crews that want you. */
const Asked = ({ invites }: { invites: CrewInvite[] }) => (
  <View style={{ gap: 10, marginTop: 12, marginBottom: 12 }}>
    {invites.map((i) => (
      <OpenRow
        key={i.crewId}
        front={<Faces people={i.people} size={36} ring={colors.card} max={3} />}
        title={i.name}
        line={`${callOf({ handle: i.by, name: i.byName })} wants you in`}
        hint="Opens the invite"
        onPress={() => router.push({ pathname: "/crew-invite", params: { crew: String(i.crewId) } })}
      />
    ))}
  </View>
);

/** The Crew table in one short line. */
function tableLine(c: Compete | null): string {
  if (c?.matches.to_confirm.length) return "A score to check";
  return !c?.board?.played || !c.board.rank ? "Play each other" : `You’re ${place(c.board.rank)}`;
}

function Tile({ title, line, onPress }: { title: string; line: string; onPress: () => void }) {
  return (
    <Pressable
      onPress={() => {
        tap();
        onPress();
      }}
      accessibilityRole="button"
      accessibilityLabel={`${title}. ${line}`}
      style={({ pressed }) => [s.tile, { transform: [{ scale: pressed ? 0.98 : 1 }] }]}
    >
      <View style={{ flex: 1 }}>
        <Txt style={{ fontFamily: fonts.bodySemi, fontSize: 16 }} numberOfLines={1}>
          {title}
        </Txt>
        <Txt style={{ fontSize: 14, color: SAND }} numberOfLines={1}>
          {line}
        </Txt>
      </View>
      <ChevronRight color={SAND} size={16} />
    </Pressable>
  );
}

function Mine({ crew, quest, compete, level }: { crew: Crew; quest: CrewQuest | null; compete: Compete | null; level: CrewLevel | null }) {
  return (
    <>
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 10 }}>
        <Txt v="display" style={{ flexShrink: 1, textAlign: "center" }} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6} accessibilityRole="header">
          {crew.name}
        </Txt>
        {level ? <CrewBadge level={level.level} initials={level.initials} size={44} small /> : null}
      </View>
      <Facts
        style={{ marginTop: 14 }}
        items={[
          [String(crew.members.length), crew.members.length === 1 ? "Hunter" : "Hunters"],
          [String(crew.clubs), crew.clubs === 1 ? "club" : "clubs", () => router.navigate("/crew-clubs")],
          [`${crew.streak} ${crew.streak === 1 ? "week" : "weeks"}`, "Crew Streak"],
        ]}
      />
      <View style={{ gap: 12, marginTop: 22 }}>
        {quest ? (
          <Animated.View entering={rise(cascade(0))}>
            <CrewQuestCard q={quest} />
          </Animated.View>
        ) : null}
        <Animated.View entering={rise(cascade(1))}>
          <View style={{ flexDirection: "row", gap: 10 }}>
            <Tile title="Crew table" line={tableLine(compete)} onPress={() => router.push("/crew-table")} />
            <Tile title={level ? `Crew Level ${level.level}` : "Crew Level"} line={!level ? "See your XP" : level.to_go == null ? "Top Level" : `${level.to_go.toLocaleString("en-GB")} XP to go`} onPress={() => router.push("/crew-level")} />
          </View>
        </Animated.View>
        <Button label="Plan a game together" onPress={() => router.push({ pathname: "/plan", params: { who: crew.members.filter((m) => !m.me).slice(0, 3).map((m) => m.handle).join(",") } })} style={{ borderRadius: 28 }} />
      </View>
    </>
  );
}

/** The Crew Quest you're closest to, with who's leading it. Opens the rest of them. */
function CrewQuestCard({ q }: { q: CrewQuest }) {
  const goal = q.goal ?? 0;
  const left = daysLeftOf(q.endsAt);
  const me = q.hunters.find((x) => x.me);
  const yours = q.race && me?.added ? `You’ve added ${me.added}` : q.joinedIn ? "You’re in" : "Scan one to join in";
  return (
    <Pressable
      onPress={() => {
        tap();
        router.navigate({ pathname: "/quests", params: { show: "crew", at: String(Date.now()) } });
      }}
      accessibilityRole="button"
      accessibilityLabel={`Crew Quest. ${q.title}. ${q.progress} of ${goal}. ${yours}`}
      accessibilityHint="Opens your Crew Quests"
      style={({ pressed }) => ({ transform: [{ scale: pressed ? 0.985 : 1 }] })}
    >
      <LitCard share={goal ? Math.min(1, q.progress / goal) : 0} style={{ borderRadius: 26 }}>
      <View style={{ padding: 16, paddingTop: 14 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
          <CrewCoin slug={q.slug} coinStyle={q.coinStyle} goal={q.goal} size={78} />
          <View style={{ flex: 1 }}>
            <Txt style={{ fontFamily: fonts.bodySemi, fontSize: 14.5, color: SAND }}>{left ? `Crew Quest, ${left[0]!.toLowerCase()}${left.slice(1)}` : "Crew Quest"}</Txt>
            <Txt style={{ fontFamily: fonts.display, fontSize: 20, lineHeight: 24, letterSpacing: -0.5, marginVertical: 2 }} numberOfLines={2} accessibilityRole="header">
              {noWidow(q.title)}
            </Txt>
            <Txt style={{ fontSize: 14.5, color: SOFT }}>{`${q.progress} of ${goal} clubs`}</Txt>
          </View>
        </View>
        <View style={{ marginTop: 12 }}>
          <HotBar value={goal ? q.progress / goal : 0} />
        </View>
        <View style={{ flexDirection: "row", justifyContent: "space-between", marginTop: 9 }}>
          <Txt style={{ fontSize: 14, color: SOFT }}>{(q.race ? leaderLine(q.hunters) : null) ?? (q.hunters.length ? `${cap(inWords(q.hunters.length))} of you joined in` : "Nobody’s started yet")}</Txt>
          <Txt style={{ fontSize: 14, color: SOFT }}>{yours}</Txt>
        </View>
      </View>
    </LitCard>
    </Pressable>
  );
}

const s = StyleSheet.create({
  tile: { flex: 1, flexDirection: "row", alignItems: "center", gap: 8, minHeight: 68, paddingLeft: 15, paddingRight: 12, borderRadius: 24, backgroundColor: colors.card },
  ground: { position: "absolute", left: 0, right: 0, bottom: 0, height: 84 },
});
