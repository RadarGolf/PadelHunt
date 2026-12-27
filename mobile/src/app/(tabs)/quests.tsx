import { router, useLocalSearchParams } from "expo-router";
import { useMemo, useState } from "react";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import Animated from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAuth } from "@/lib/auth";
import { getLeaderboard, getPro, getQuests, questShare, useLoad, type Quest } from "@/lib/data";
import { getCrew, getCrewQuests } from "@/lib/plan";
import { colors, TAB_SPACE } from "@/theme";
import { BoardStrip } from "@/ui/boards";
import { CrewQuests } from "@/ui/crew-quests";
import { Button, Chip, Empty, ErrorNote, Loading, Panel, Txt, tap } from "@/ui/kit";
import { Ember } from "@/ui/light";
import { cascade, rise } from "@/ui/motion";
import { FeaturedCard, FinishedCard, goalOf, LitCard, QuestCard } from "@/ui/quest";

type Tab = "you" | "crew" | "monthly" | "done";

export default function QuestsScreen() {
  const insets = useSafeAreaInsets();
  const { session } = useAuth();
  const quests = useLoad(getQuests, [session?.user.id]);
  const pro = useLoad(() => (session ? getPro() : Promise.resolve(null)), [session?.user.id]);
  const board = useLoad(() => (session ? getLeaderboard("town", "clubs", "month") : Promise.resolve(null)), [session?.user.id]);
  const isPro = !!pro.data?.pro;
  const crew = useLoad(async () => (session ? { mine: await getCrew(), quests: await getCrewQuests() } : null), [session?.user.id]);
  const [tab, setTab] = useState<Tab>("you");
  // The crew page opens this on its own part. `at` makes each visit count as a new one.
  const { show, at } = useLocalSearchParams<{ show?: string; at?: string }>();
  const [asked, setAsked] = useState<string | undefined>(undefined);
  if (show === "crew" && at !== asked) {
    setAsked(at);
    setTab("crew");
  }
  const [openGroup, setOpenGroup] = useState<string | null>(null);

  // Hunter Pro quests count for Pro players; free players see them locked in their own section.
  const list = useMemo(() => (quests.data ?? []).filter((q) => isPro || !q.proOnly), [quests.data, isPro]);
  const lockedPro = useMemo(() => (isPro ? [] : (quests.data ?? []).filter((q) => q.proOnly && !q.completedAt)), [quests.data, isPro]);
  const live = useMemo(() => list.filter((q) => !q.completedAt).sort((a, b) => questShare(b) - questShare(a)), [list]);
  const done = useMemo(
    () => list.filter((q) => q.completedAt).sort((a, b) => new Date(b.completedAt!).getTime() - new Date(a.completedAt!).getTime()),
    [list],
  );
  const monthly = live.filter((q) => q.cadence === "monthly" || q.endsAt);
  const featured = live.filter((q) => q.featuredBy);
  // Up to 4 to chase now: those in progress first, then the quickest to start.
  const chase = useMemo(() => {
    const plain = live.filter((q) => !q.featuredBy);
    const fresh = plain.filter((q) => q.progress === 0).sort((a, b) => goalOf(a) - goalOf(b) || (a.xp ?? 0) - (b.xp ?? 0));
    return [...plain.filter((q) => q.progress > 0), ...fresh].slice(0, 4);
  }, [live]);
  // Everything else, by group.
  const groups = useMemo(() => {
    const shown = new Set(chase.map((q) => q.id));
    const by = new Map<string, { rest: Quest[]; done: number; total: number }>();
    for (const q of list) {
      if (q.featuredBy) continue;
      const key = q.category ?? "More quests";
      const g = by.get(key) ?? { rest: [], done: 0, total: 0 };
      g.total += 1;
      if (q.completedAt) g.done += 1;
      else if (!shown.has(q.id)) g.rest.push(q);
      by.set(key, g);
    }
    return [...by.entries()].filter(([, g]) => g.rest.length).map(([name, g]) => ({ name, ...g }));
  }, [list, chase]);

  const nothing = tab === "crew" ? false : tab === "done" ? !done.length : tab === "monthly" ? !monthly.length : !list.length;

  return (
    <View style={{ flex: 1, backgroundColor: colors.black }}>
      <Ember shift={-40} />
      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingTop: insets.top + 12, paddingBottom: TAB_SPACE + insets.bottom + 24, paddingHorizontal: 16, gap: 14 }}>
        <Txt v="display" accessibilityRole="header" style={{ fontSize: 44, lineHeight: 48, letterSpacing: -1.8 }}>
          Quests
        </Txt>

        {tab === "crew" ? <Txt style={{ color: "#EBD9CD", marginTop: -10 }}>Join in with one scan to earn the coin.</Txt> : null}
        {session && board.data && tab !== "crew" ? <BoardStrip board={board.data} /> : null}

        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -16, flexGrow: 0, marginBottom: 4 }} contentContainerStyle={{ gap: 7, paddingHorizontal: 16 }}>
          <Chip label="For you" active={tab === "you"} onPress={() => setTab("you")} />
          {session ? <Chip label="Crew" active={tab === "crew"} onPress={() => setTab("crew")} /> : null}
          <Chip label="Limited time" active={tab === "monthly"} onPress={() => setTab("monthly")} />
          <Chip label={done.length ? `Finished, ${done.length}` : "Finished"} active={tab === "done"} onPress={() => setTab("done")} />
        </ScrollView>

        {!session ? (
          <Panel style={{ gap: 10 }}>
            <Txt v="h2">Track your progress</Txt>
            <Txt v="small">Sign in and every club you scan counts towards these quests.</Txt>
            <Button label="Sign in or join" onPress={() => router.push("/sign-in")} />
          </Panel>
        ) : null}

        {quests.error && tab !== "crew" ? <ErrorNote message={quests.error} onRetry={quests.reload} /> : null}
        {quests.loading && !list.length && tab !== "crew" ? <Loading /> : null}
        {!quests.loading && nothing && !quests.error ? (
          <Empty
            title={tab === "done" ? "Nothing finished yet" : "No quests here right now"}
            body={tab === "done" ? "Finish a quest and its poster is kept here, ready to share." : "New ones drop every month."}
          />
        ) : null}

        {tab === "crew" ? <CrewQuests state={crew} /> : null}

        {tab === "you" ? (
          <>
            {chase.slice(0, 1).map((q) => (
              <Animated.View key={q.id} entering={rise()}>
                <QuestCard q={q} />
              </Animated.View>
            ))}
            {featured.map((q, i) => (
              <Animated.View key={q.id} entering={rise(cascade(i + 1))}>
                <FeaturedCard q={q} />
              </Animated.View>
            ))}
            {chase.slice(1).map((q, i) => (
              <Animated.View key={q.id} entering={rise(cascade(i + 1 + featured.length))}>
                <QuestCard q={q} />
              </Animated.View>
            ))}

            {lockedPro.length ? (
              <View style={{ gap: 14, marginTop: 14 }}>
                <Txt v="title">With Hunter Pro</Txt>
                {lockedPro.slice(0, 2).map((q) => (
                  <QuestCard key={q.id} q={q} locked />
                ))}
                <Button kind="secondary" label={lockedPro.length === 1 ? "Unlock it with Hunter Pro" : `Unlock all ${lockedPro.length} with Hunter Pro`} onPress={() => router.push("/pro")} />
              </View>
            ) : null}

            {groups.length ? (
              <View style={{ gap: 10, marginTop: 14 }}>
                <Txt v="title" style={{ marginBottom: 4 }}>
                  All quests
                </Txt>
                {groups.map((g) => {
                  const isOpen = openGroup === g.name;
                  return (
                    <View key={g.name} style={{ gap: 10 }}>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityState={{ expanded: isOpen }}
                        accessibilityLabel={`${g.name}. ${g.done} of ${g.total} finished`}
                        onPress={() => {
                          tap();
                          setOpenGroup(isOpen ? null : g.name);
                        }}
                        style={({ pressed }) => ({ transform: [{ scale: pressed ? 0.98 : 1 }] })}
                      >
                        <LitCard share={g.done / g.total} style={s.group}>
                          <Txt v="h2" style={{ flex: 1 }}>
                            {g.name}
                          </Txt>
                          <Txt style={{ fontSize: 15, color: "#E9E1DC" }}>
                            {g.done} of {g.total}
                          </Txt>
                          <Txt style={{ fontSize: 20, width: 16, textAlign: "center" }}>{isOpen ? "−" : "+"}</Txt>
                        </LitCard>
                      </Pressable>
                      {isOpen
                        ? g.rest.map((q, i) => (
                            <Animated.View key={q.id} entering={rise(cascade(i, 0, 6))}>
                              <QuestCard q={q} />
                            </Animated.View>
                          ))
                        : null}
                    </View>
                  );
                })}
              </View>
            ) : null}
          </>
        ) : null}

        {tab === "monthly"
          ? monthly.map((q, i) => (
              <Animated.View key={q.id} entering={rise(cascade(i, 0, 8))}>
                {q.featuredBy ? <FeaturedCard q={q} /> : <QuestCard q={q} />}
              </Animated.View>
            ))
          : null}

        {tab === "done" ? (
          <View style={s.wall}>
            {done.map((q) => (
              <FinishedCard key={q.id} q={q} />
            ))}
          </View>
        ) : null}
      </ScrollView>
    </View>
  );
}

const s = StyleSheet.create({
  group: { flexDirection: "row", alignItems: "center", gap: 14, paddingHorizontal: 20, height: 64, borderRadius: 22 },
  wall: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", rowGap: 12 },
});
