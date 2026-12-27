import { LinearGradient } from "expo-linear-gradient";
import { router } from "expo-router";
import { Pressable, StyleSheet, View } from "react-native";
import Animated from "react-native-reanimated";
import type { Loaded } from "@/lib/data";
import type { Crew, CrewQuest } from "@/lib/plan";
import { leaderLine } from "@/lib/plan-words";
import { fonts } from "@/theme";
import { Button, Empty, ErrorNote, Loading, Txt, tap } from "./kit";
import { Grain } from "./light";
import { cascade, rise } from "./motion";
import { CrewCoin, Faces, QuestRow } from "./plan";
import { daysLeftOf, noWidow } from "./quest";

export const crewShare = (q: CrewQuest) => (q.completedAt ? 1 : q.goal ? Math.min(1, q.progress / q.goal) : 0);

/** Where this player stands on a Crew Quest. */
export function standing(q: CrewQuest): string {
  if (q.haveCoin) return "Done, and the coin is yours";
  if (q.completedAt) return "Done by your crew before you joined in";
  if (!q.joinedIn) return q.description ?? "Scan one to join in";
  return (q.race ? leaderLine(q.hunters) : q.description) ?? "You’re in";
}

/** Crew Quests, inside Quests: the one you're closest to first, then the rest. */
export function CrewQuests({ state }: { state: Loaded<{ mine: Crew | null; quests: CrewQuest[] } | null> }) {
  const d = state.data;
  if (!d) return state.error ? <ErrorNote message={state.error} onRetry={state.reload} /> : <Loading />;
  if (!d.mine)
    return (
      <Empty title="These need a crew" body={noWidow("Two to eight friends finish them together, and everyone who scans gets the coin.")}>
        <Button label="Start a crew" onPress={() => router.push("/crew-name")} style={{ alignSelf: "stretch", marginTop: 14 }} />
      </Empty>
    );
  if (!d.quests.length) return <Empty title="No Crew Quests yet" body="The first ones are on their way." />;
  const live = d.quests.filter((q) => !q.completedAt).sort((a, b) => crewShare(b) - crewShare(a));
  const [top, ...rest] = [...live, ...d.quests.filter((q) => q.completedAt)];
  return (
    <>
      <Animated.View entering={rise()}>
        <TopQuest q={top!} />
      </Animated.View>
      {rest.map((q, i) => (
        <Animated.View key={q.id} entering={rise(cascade(i + 1))}>
          <QuestRow coin={<CrewCoin slug={q.slug} coinStyle={q.coinStyle} goal={q.goal} size={74} />} title={q.title} count={q.completedAt ? "Done" : `${q.progress} of ${q.goal ?? 0}`} line={standing(q)} share={crewShare(q)} />
        </Animated.View>
      ))}
    </>
  );
}

/** The nearest one, in full light. Opens the crew. */
function TopQuest({ q }: { q: CrewQuest }) {
  const count = q.completedAt ? "Done" : `${q.progress} of ${q.goal ?? 0}`;
  const line = standing(q);
  return (
    <Pressable
      onPress={() => {
        tap();
        router.navigate("/crew");
      }}
      accessibilityRole="button"
      accessibilityLabel={[q.title, count, daysLeftOf(q.endsAt), line].filter(Boolean).join(". ")}
      accessibilityHint="Opens your crew"
      style={({ pressed }) => [s.top, { transform: [{ scale: pressed ? 0.985 : 1 }] }]}
    >
      <LinearGradient colors={["#C10801", "#D94A00"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
      <Grain opacity={0.07} />
      <View style={{ flexDirection: "row", alignItems: "center", gap: 16 }}>
        <CrewCoin slug={q.slug} coinStyle={q.coinStyle} goal={q.goal} size={104} />
        <View style={{ flex: 1 }}>
          <Txt style={{ fontFamily: fonts.bodySemi, fontSize: 14.5 }}>{(!q.completedAt && daysLeftOf(q.endsAt)) || "Crew Quest"}</Txt>
          <Txt style={{ fontFamily: fonts.display, fontSize: 23, lineHeight: 27, letterSpacing: -0.7, marginVertical: 4 }} numberOfLines={2}>
            {noWidow(q.title)}
          </Txt>
          <Txt style={{ fontSize: 15 }}>{count}</Txt>
        </View>
      </View>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12, marginTop: 16 }}>
        <Faces people={q.hunters} size={32} ring="#C62A02" max={5} tuck={9} />
        <Txt style={{ flex: 1, textAlign: "right", fontFamily: fonts.bodySemi, fontSize: 15, lineHeight: 20 }}>{noWidow(line)}</Txt>
      </View>
    </Pressable>
  );
}

const s = StyleSheet.create({ top: { borderRadius: 30, padding: 18, overflow: "hidden" } });
