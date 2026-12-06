import { router } from "expo-router";
import { useMemo, useState } from "react";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import Animated, { FadeIn, FadeInDown, LinearTransition } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAuth } from "@/lib/auth";
import { getPlayer, getQuests, questShare, useLoad, type Quest } from "@/lib/data";
import { GlassCoin } from "@/ui/coin";
import { Rays } from "@/ui/fx";
import { Bar, Button, Chip, Empty, ErrorNote, Kicker, Loading, Panel, Ring, Txt, tap } from "@/ui/kit";
import { colors, TAB_SPACE, tierColor } from "@/theme";

type Tab = "you" | "monthly" | "done";

const goalOf = (q: Quest) => q.goal ?? q.target;
const line = (q: Quest) => {
  const bits = [`${Math.min(q.progress, goalOf(q))} of ${goalOf(q)}`];
  if (q.endsAt) {
    const days = Math.ceil((new Date(q.endsAt).getTime() - Date.now()) / 86400000);
    if (days >= 0 && !q.completedAt) bits.push(days === 0 ? "ends today" : `${days} days left`);
  }
  if (q.reward) bits.push(q.reward);
  else if (q.xp) bits.push(`${q.xp} XP${q.coins ? ` + ${q.coins} coins` : ""}`);
  return bits.join(" · ");
};

export default function QuestsScreen() {
  const insets = useSafeAreaInsets();
  const { session } = useAuth();
  const quests = useLoad(getQuests, [session?.user.id]);
  const player = useLoad(() => (session ? getPlayer(session.user.id) : Promise.resolve(null)), [session?.user.id]);
  const [tab, setTab] = useState<Tab>("you");
  const [open, setOpen] = useState<number | null>(null);

  const list = useMemo(() => quests.data ?? [], [quests.data]);
  const live = list.filter((q) => !q.completedAt);
  const shown = useMemo(() => {
    if (tab === "done") return list.filter((q) => q.completedAt);
    if (tab === "monthly") return live.filter((q) => q.cadence === "monthly" || q.endsAt);
    return [...live].sort((a, b) => questShare(b) - questShare(a));
  }, [tab, list, live]);
  const closest = tab === "you" ? live.filter((q) => q.progress > 0).sort((a, b) => questShare(b) - questShare(a))[0] : undefined;
  const p = player.data;

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.black }}
      contentContainerStyle={{ paddingTop: insets.top + 12, paddingBottom: TAB_SPACE + insets.bottom + 24, paddingHorizontal: 16, gap: 14 }}
    >
      <View style={{ gap: 4 }}>
        <Txt v="display">Quests</Txt>
        <Kicker style={{ color: colors.grey }}>
          {p ? `${p.title ? `${p.title} · ` : ""}LV ${p.level} · ${p.coins} COINS` : `${live.length} LIVE HUNTS`}
        </Kicker>
      </View>

      <View style={{ flexDirection: "row", gap: 8 }}>
        <Chip label="For you" active={tab === "you"} onPress={() => setTab("you")} />
        <Chip label="Monthly" active={tab === "monthly"} onPress={() => setTab("monthly")} />
        <Chip label={`Done${list.length ? ` (${list.length - live.length})` : ""}`} active={tab === "done"} onPress={() => setTab("done")} />
      </View>

      {!session ? (
        <Panel style={{ gap: 10 }}>
          <Txt v="h2">Track your progress</Txt>
          <Txt v="small">Sign in and every club you scan counts towards these hunts.</Txt>
          <Button label="Sign in or join" onPress={() => router.push("/sign-in")} />
        </Panel>
      ) : null}

      {closest ? (
        <Animated.View entering={FadeIn.duration(400)}>
          <Panel glow style={{ overflow: "hidden", gap: 12 }}>
            <Rays size={420} opacity={0.08} style={{ right: -210, top: -160 }} />
            <Kicker>Closest to done</Kicker>
            <View style={{ flexDirection: "row", gap: 14, alignItems: "center" }}>
              <GlassCoin size={72} label={String(Math.max(0, goalOf(closest) - closest.progress))} />
              <View style={{ flex: 1, gap: 4 }}>
                <Txt v="h2">{closest.title}</Txt>
                <Txt v="small">
                  {goalOf(closest) - closest.progress === 1 ? "One more to go" : `${goalOf(closest) - closest.progress} more to go`} · {line(closest)}
                </Txt>
              </View>
            </View>
            <Bar value={questShare(closest)} />
          </Panel>
        </Animated.View>
      ) : null}

      {quests.error ? <ErrorNote message={quests.error} onRetry={quests.reload} /> : null}
      {quests.loading && !list.length ? <Loading /> : null}
      {!quests.loading && !shown.length && !quests.error ? (
        <Empty
          title={tab === "done" ? "Nothing finished yet" : "No hunts here right now"}
          body={tab === "done" ? "Scan a partner club to start ticking quests off." : "New hunts drop monthly."}
        />
      ) : null}

      <View style={{ gap: 10 }}>
        {shown.map((q, i) => {
          const share = questShare(q);
          const isOpen = open === q.id;
          return (
            <Animated.View key={q.id} entering={FadeInDown.delay(Math.min(i, 8) * 40)} layout={LinearTransition}>
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ expanded: isOpen }}
                accessibilityLabel={`${q.title}. ${line(q)}`}
                onPress={() => {
                  tap();
                  setOpen(isOpen ? null : q.id);
                }}
              >
                <Panel style={[s.row, q.completedAt ? { borderColor: "rgba(91,211,138,0.35)" } : null]}>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
                    <GlassCoin
                      size={52}
                      glow={false}
                      locked={!q.completedAt && q.progress === 0}
                      label={q.completedAt ? "✓" : String(goalOf(q))}
                    />
                    <View style={{ flex: 1, gap: 2 }}>
                      <Txt v="h2" style={{ fontSize: 16 }} numberOfLines={1}>
                        {q.title}
                      </Txt>
                      <Txt v="small" numberOfLines={1}>
                        {line(q)}
                      </Txt>
                    </View>
                    <Ring value={share} label={`${Math.round(share * 100)}%`} />
                  </View>
                  {isOpen ? (
                    <Animated.View entering={FadeIn} style={{ gap: 10, marginTop: 12 }}>
                      {q.description ? <Txt style={{ color: colors.white }}>{q.description}</Txt> : null}
                      {q.tierTargets?.length ? (
                        <View style={{ flexDirection: "row", gap: 8 }}>
                          {(["bronze", "silver", "gold"] as const).slice(0, q.tierTargets.length).map((t, k) => (
                            <View key={t} style={[s.tier, { borderColor: tierColor(t), opacity: q.progress >= q.tierTargets![k]! ? 1 : 0.45 }]}>
                              <Kicker style={{ color: tierColor(t) }}>{t}</Kicker>
                              <Txt v="small" style={{ color: colors.white }}>
                                {q.tierTargets![k]}
                              </Txt>
                            </View>
                          ))}
                        </View>
                      ) : null}
                      <Bar value={share} />
                      <Txt v="small">
                        {[q.badgeName ? `Badge: ${q.badgeName}` : null, q.xp ? `${q.xp} XP` : null, q.coins ? `${q.coins} coins` : null, q.reward]
                          .filter(Boolean)
                          .join(" · ")}
                      </Txt>
                    </Animated.View>
                  ) : null}
                </Panel>
              </Pressable>
            </Animated.View>
          );
        })}
      </View>
    </ScrollView>
  );
}

const s = StyleSheet.create({
  row: { paddingVertical: 12 },
  tier: { flex: 1, borderWidth: 1, borderRadius: 12, padding: 8, gap: 2, alignItems: "center" },
});
