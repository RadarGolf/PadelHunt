import { LinearGradient } from "expo-linear-gradient";
import { router } from "expo-router";
import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { useUserId } from "@/lib/auth";
import { getFreeDays, saveFreeDays, type FreeDays } from "@/lib/courts";
import { useLoad } from "@/lib/data";
import { addDays, cap, longDay, weekday } from "@/lib/plan-words";
import { PARTS, repeatWeek, slotKey, slotOf, type Part } from "@/lib/when-words";
import { colors, fonts } from "@/theme";
import { CheckIcon } from "@/ui/icons";
import { Button, ErrorNote, Loading, Txt, tap } from "@/ui/kit";
import { Card, goBack, Page, Row, Rule } from "@/ui/Page";
import { SAND } from "@/ui/plan";
import { ToggleRow } from "@/ui/Toggle";

const WEEKS = 4;

/** Mark the mornings, afternoons and evenings you could play. Friends and crew see them, and nobody else. */
export default function FreeDaysScreen() {
  const uid = useUserId();
  const load = useLoad(() => (uid ? getFreeDays() : Promise.resolve(null)), [uid]);
  if (load.data) return <Form had={load.data} />;
  return (
    <Page title="When can you play?" home="/calendar">
      {load.error ? <ErrorNote message={load.error} onRetry={load.reload} /> : load.loading ? <Loading /> : <Button label="Sign in to start" onPress={() => router.push("/sign-in")} />}
    </Page>
  );
}

function Form({ had }: { had: FreeDays }) {
  const { today } = had;
  const [on, setOn] = useState(() => new Set(had.slots.map(slotKey)));
  const [weekly, setWeekly] = useState(had.weekly);
  // Weeks already marked open up by themselves.
  const [weeks, setWeeks] = useState(() => (had.weekly ? 1 : Math.max(1, ...had.slots.map((s) => Math.floor((Date.parse(s.day) - Date.parse(today)) / 604_800_000) + 1))));
  const [busy, setBusy] = useState(false);
  const [wrong, setWrong] = useState<string | null>(null);
  const games = new Map(had.games.map((g) => [slotKey(g), g.id]));
  const shown = weekly ? 1 : weeks;

  const toggle = (key: string) =>
    setOn((now) => {
      const next = new Set(now);
      if (!next.delete(key)) next.add(key);
      return next;
    });
  const save = async () => {
    setBusy(true);
    setWrong(null);
    try {
      await saveFreeDays([...(weekly ? repeatWeek(on, today) : on)].map(slotOf), weekly);
      tap("success");
      goBack("/calendar");
    } catch {
      setWrong("Couldn’t save your days. Check your signal and try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Page title="When can you play?" sub="We’ll tell you when enough of you match." home="/calendar" said={wrong} bar={<Button label="Save my days" busy={busy} onPress={save} style={{ borderRadius: 28 }} />}>
      <View style={s.line} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <View style={{ width: 58 }} />
        {PARTS.map((p) => (
          <Txt key={p} style={{ flex: 1, textAlign: "center", fontSize: 14, color: SAND }}>
            {cap(p)}
          </Txt>
        ))}
      </View>
      <View style={{ gap: 7, marginTop: 8 }}>
        {Array.from({ length: shown * 7 }, (_, i) => addDays(today, i)).map((day, i) => (
          <View key={day} style={[s.line, i > 0 && i % 7 === 0 && { marginTop: 14 }]}>
            <View style={{ width: 58, paddingLeft: 4 }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
              <Txt style={{ fontSize: 13.5, lineHeight: 17, color: SAND }}>{weekday(day, "short")}</Txt>
              <Txt style={{ fontFamily: fonts.bodySemi, fontSize: 20, lineHeight: 24 }}>{Number(day.slice(8))}</Txt>
            </View>
            {PARTS.map((part) => {
              const key = slotKey({ day, part });
              return <Slot key={part} day={day} part={part} on={on.has(key)} game={games.get(key)} onPress={() => toggle(key)} />;
            })}
          </View>
        ))}
      </View>
      {!weekly && weeks < WEEKS ? (
        <Pressable onPress={() => setWeeks(weeks + 1)} accessibilityRole="button" style={({ pressed }) => ({ height: 48, alignItems: "center", justifyContent: "center", opacity: pressed ? 0.7 : 1 })}>
          <Txt style={{ fontFamily: fonts.bodyMedium, color: "#D5C9C2" }}>Show another week</Txt>
        </Pressable>
      ) : (
        <View style={{ height: 14 }} />
      )}
      <Card>
        <View style={{ marginHorizontal: -20 }}>
          <ToggleRow title="Same every week" value={weekly} onChange={setWeekly} />
        </View>
        <Rule />
        <Row title="Who can see it" line="Nobody else ever does" right={<Txt style={{ fontFamily: fonts.bodySemi, fontSize: 15 }}>Friends and crew</Txt>} />
      </Card>
    </Page>
  );
}

function Slot({ day, part, on, game, onPress }: { day: string; part: Part; on: boolean; game?: string; onPress: () => void }) {
  if (game)
    return (
      <Pressable onPress={() => router.push({ pathname: "/game/[id]", params: { id: game } })} accessibilityRole="button" accessibilityLabel={`${longDay(day)}, ${part}. You have a game`} style={[s.slot, { backgroundColor: colors.white }]}>
        <Txt style={{ fontFamily: fonts.bodySemi, fontSize: 15, color: colors.black }}>Game</Txt>
      </Pressable>
    );
  return (
    <Pressable
      onPress={() => {
        tap();
        onPress();
      }}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: on }}
      accessibilityLabel={`${longDay(day)}, ${part}`}
      style={({ pressed }) => [s.slot, { opacity: pressed ? 0.8 : 1 }]}
    >
      {on ? <LinearGradient colors={["#C10801", "#D94A00"]} style={StyleSheet.absoluteFill} /> : null}
      {on ? (
        <View>
          <CheckIcon color={colors.white} size={21} />
        </View>
      ) : null}
    </Pressable>
  );
}

const s = StyleSheet.create({
  line: { flexDirection: "row", alignItems: "center", gap: 7 },
  slot: { flex: 1, height: 53, borderRadius: 18, overflow: "hidden", alignItems: "center", justifyContent: "center", backgroundColor: "#1A1311" },
});
