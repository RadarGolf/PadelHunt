import { router } from "expo-router";
import { useMemo, useState } from "react";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import Animated, { LinearTransition } from "react-native-reanimated";
import { cascade, fade, rise } from "@/ui/motion";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAuth } from "@/lib/auth";
import { getQuestPrizeItems } from "@/lib/character";
import { LockIcon } from "@/ui/icons";
import { getPlayer, getPro, getQuests, questShare, useLoad, type Quest } from "@/lib/data";
import { QuestCoin } from "@/ui/coin";
import { Rays } from "@/ui/fx";
import { Bar, Button, Chip, Empty, ErrorNote, Kicker, Loading, Panel, Ring, Txt, tap } from "@/ui/kit";
import { Ember } from "@/ui/light";
import { colors, fonts, TAB_SPACE, tierColor } from "@/theme";

type Tab = "you" | "monthly" | "done";

const goalOf = (q: Quest) => q.goal ?? q.target;
/** What the full-screen coin viewer says about a quest. */
const coinView = (q: Quest) => ({
  title: q.title,
  sub: q.description,
  status: q.completedAt ? "Earned" : q.progress > 0 ? `${q.progress} of ${goalOf(q)} done` : "Not started",
});
const line = (q: Quest) => {
  const bits = [`${Math.min(q.progress, goalOf(q))} of ${goalOf(q)}`];
  if (q.proOnly) bits.unshift("PRO");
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
  const pro = useLoad(() => (session ? getPro() : Promise.resolve(null)), [session?.user.id]);
  const isPro = !!pro.data?.pro;
  const prizes = useLoad(() => getQuestPrizeItems().catch(() => new Map<number, { id: number; name: string }>()), []);
  const [tab, setTab] = useState<Tab>("you");
  const [open, setOpen] = useState<number | null>(null);
  const [openBook, setOpenBook] = useState<string | null>(null);

  // Hunter Pro quests count for Pro players; free players see them locked in their own section.
  const list = useMemo(() => (quests.data ?? []).filter((q) => isPro || !q.proOnly), [quests.data, isPro]);
  const lockedPro = useMemo(() => (isPro ? [] : (quests.data ?? []).filter((q) => q.proOnly)), [quests.data, isPro]);
  const live = list.filter((q) => !q.completedAt);
  const shown = useMemo(() => {
    if (tab === "done") return list.filter((q) => q.completedAt);
    if (tab === "monthly") return live.filter((q) => q.cadence === "monthly" || q.endsAt);
    return [...live].sort((a, b) => questShare(b) - questShare(a));
  }, [tab, list, live]);
  // "Your hunts": up to 3 live quests, those in progress first, then the quickest to start.
  const pinned = useMemo(() => {
    const started = live.filter((q) => q.progress > 0).sort((a, b) => questShare(b) - questShare(a));
    const fresh = live.filter((q) => q.progress === 0).sort((a, b) => goalOf(a) - goalOf(b) || (a.xp ?? 0) - (b.xp ?? 0));
    return [...started, ...fresh].slice(0, 3);
  }, [live]);
  // The Hunt Book: everything else, by category.
  const book = useMemo(() => {
    const ids = new Set(pinned.map((q) => q.id));
    const groups = new Map<string, { all: Quest[]; done: number }>();
    for (const q of list) {
      const key = q.category ?? "More hunts";
      const g = groups.get(key) ?? { all: [], done: 0 };
      if (q.completedAt) g.done += 1;
      if (!q.completedAt && !ids.has(q.id)) g.all.push(q);
      groups.set(key, g);
    }
    return [...groups.entries()].filter(([, g]) => g.all.length || g.done).map(([name, g]) => ({ name, ...g }));
  }, [list, pinned]);
  const p = player.data;

  return (
    <View style={{ flex: 1, backgroundColor: colors.black }}>
    <Ember shift={-40} />
    <ScrollView
      style={{ flex: 1 }}
      contentContainerStyle={{ paddingTop: insets.top + 12, paddingBottom: TAB_SPACE + insets.bottom + 24, paddingHorizontal: 16, gap: 14 }}
    >
      <View style={{ gap: 4 }}>
        <Txt v="display">Quests</Txt>
        <Kicker style={{ color: colors.grey }}>
          {p ? `${p.title ? `${p.title} · ` : ""}Level ${p.level} · ${p.coins} coins` : `${live.length} live hunts`}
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

      {tab === "you" && lockedPro.length ? (
        <Pressable accessibilityRole="button" onPress={() => router.push("/pro")}>
          <Panel style={{ gap: 10, borderStyle: "dashed", borderWidth: 1, borderColor: colors.orange }}>
            <Kicker>Hunter Pro quests</Kicker>
            {lockedPro.slice(0, 3).map((q) => (
              <View key={q.id} style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
                <QuestCoin slug={q.slug} size={40} locked label={String(goalOf(q))} />
                <View style={{ flex: 1 }}>
                  <Txt numberOfLines={1}>{q.title}</Txt>
                  <Txt v="small" numberOfLines={1}>
                    {line(q)}
                  </Txt>
                </View>
              </View>
            ))}
            <Txt v="small" style={{ color: colors.orange }}>
              {lockedPro.length} Pro {lockedPro.length === 1 ? "quest" : "quests"} · unlock with Hunter Pro ›
            </Txt>
          </Panel>
        </Pressable>
      ) : null}

      {tab === "you" && pinned.length ? (
        <View style={{ gap: 10 }}>
          <Kicker>Your hunts</Kicker>
          {pinned.map((q, i) => {
            const left = Math.max(0, goalOf(q) - q.progress);
            return (
              <Animated.View key={q.id} entering={rise(cascade(i))}>
                <Panel glow={i === 0 && q.progress > 0} style={{ overflow: "hidden", gap: 12 }}>
                  {i === 0 ? <Rays size={420} opacity={0.08} style={{ right: -210, top: -160 }} /> : null}
                  <View style={{ flexDirection: "row", gap: 14, alignItems: "center" }}>
                    <QuestCoin slug={q.slug} size={i === 0 ? 72 : 56} label={String(left)} locked={q.progress === 0} view={coinView(q)} />
                    <View style={{ flex: 1, gap: 4 }}>
                      <Txt v="h2">{q.title}</Txt>
                      <Txt v="small" style={{ color: colors.white }}>
                        {q.description ?? (left === 1 ? "One more to go" : `${left} more to go`)}
                      </Txt>
                      <Txt v="small" style={{ color: colors.orange }}>
                        {[q.reward, q.xp ? `${q.xp} XP` : null, q.coins ? `${q.coins} coins` : null].filter(Boolean).join(" · ")}
                      </Txt>
                    </View>
                  </View>
                  <Bar value={questShare(q)} />
                </Panel>
              </Animated.View>
            );
          })}
        </View>
      ) : null}

      {quests.error ? <ErrorNote message={quests.error} onRetry={quests.reload} /> : null}
      {quests.loading && !list.length ? <Loading /> : null}
      {!quests.loading && !shown.length && !quests.error ? (
        <Empty
          title={tab === "done" ? "Nothing finished yet" : "No hunts here right now"}
          body={tab === "done" ? "Scan a partner club to start ticking quests off." : "New hunts drop monthly."}
        />
      ) : null}

      {tab === "you" && book.length ? (
        <View style={{ gap: 8 }}>
          <Kicker>Hunt Book</Kicker>
          {book.map((g) => {
            const isOpen = openBook === g.name;
            const total = g.all.length + g.done;
            return (
              <View key={g.name} style={{ gap: 8 }}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityState={{ expanded: isOpen }}
                  onPress={() => {
                    tap();
                    setOpenBook(isOpen ? null : g.name);
                  }}
                >
                  <Panel style={s.chapter}>
                    <View style={{ flex: 1 }}>
                      <Txt v="h2" style={{ fontSize: 16 }}>
                        {g.name}
                      </Txt>
                      <Txt v="small">
                        {g.done} of {total} done
                      </Txt>
                    </View>
                    <View style={{ flexDirection: "row", gap: 4 }}>
                      {Array.from({ length: Math.min(total, 6) }, (_, k) => (
                        <View key={k} style={[s.pip, k < g.done && { backgroundColor: colors.orange }]} />
                      ))}
                    </View>
                    <Txt style={{ color: colors.grey, fontSize: 18 }}>{isOpen ? "−" : "+"}</Txt>
                  </Panel>
                </Pressable>
                {isOpen
                  ? g.all.map((q) => (
                      <Panel key={q.id} style={s.bookRow}>
                        <QuestCoin slug={q.slug} size={40} locked={q.progress === 0} label={String(goalOf(q))} view={coinView(q)} />
                        <View style={{ flex: 1, gap: 2 }}>
                          <Txt v="h2" style={{ fontSize: 15 }} numberOfLines={1}>
                            {q.title}
                          </Txt>
                          <Txt v="small" numberOfLines={2}>
                            {q.description ?? line(q)}
                          </Txt>
                        </View>
                        {q.progress > 0 ? (
                          <Ring value={questShare(q)} label={`${q.progress}/${goalOf(q)}`} size={44} />
                        ) : (
                          <Txt style={s.xp}>{q.reward ? "Prize" : q.xp ? `${q.xp} XP` : ""}</Txt>
                        )}
                      </Panel>
                    ))
                  : null}
              </View>
            );
          })}
        </View>
      ) : null}

      <View style={{ gap: 10 }}>
        {(tab === "you" ? [] : shown).map((q, i) => {
          const share = questShare(q);
          const isOpen = open === q.id;
          return (
            <Animated.View key={q.id} entering={rise(cascade(i, 0, 8))} layout={LinearTransition}>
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
                    <QuestCoin
                      slug={q.slug}
                      size={52}
                      locked={!q.completedAt && q.progress === 0}
                      view={coinView(q)}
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
                    <Animated.View entering={fade()} style={{ gap: 10, marginTop: 12 }}>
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
                      {prizes.data?.get(q.id) ? (
                        <Pressable
                          accessibilityRole="link"
                          onPress={() => router.push({ pathname: "/item/[id]", params: { id: String(prizes.data!.get(q.id)!.id) } })}
                          style={{ flexDirection: "row", alignItems: "center", gap: 6, opacity: isPro ? 1 : 0.55 }}
                        >
                          {!isPro ? <LockIcon size={14} color={colors.orange} /> : null}
                          <Txt v="small" style={{ color: colors.orange }}>
                            {isPro ? "Gear prize" : "Hunter Pro gear prize"}: {prizes.data.get(q.id)!.name} ›
                          </Txt>
                        </Pressable>
                      ) : null}
                    </Animated.View>
                  ) : null}
                </Panel>
              </Pressable>
            </Animated.View>
          );
        })}
      </View>
    </ScrollView>
    </View>
  );
}

const s = StyleSheet.create({
  row: { paddingVertical: 12 },
  chapter: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 14 },
  pip: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.greyDark },
  bookRow: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 10, marginLeft: 12 },
  xp: { fontFamily: fonts.bodySemi, fontSize: 12, color: colors.orange },
  tier: { flex: 1, borderWidth: 1, borderRadius: 12, padding: 8, gap: 2, alignItems: "center" },
});
