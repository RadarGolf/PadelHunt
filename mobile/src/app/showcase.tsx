import { router } from "expo-router";
import { useState } from "react";
import { Pressable, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { getEarnedBadges, getShowcase, saveShowcase, useLoad } from "@/lib/data";
import { QuestCoin, initialsOf } from "@/ui/coin";
import { BackHeader } from "@/ui/Header";
import { Button, Empty, ErrorNote, Kicker, Loading, Txt, tap } from "@/ui/kit";
import { colors, tierColor } from "@/theme";

const MAX = 6;

/** Pick the 6 badges on your profile, in order. */
export default function ShowcasePicker() {
  const insets = useSafeAreaInsets();
  const earned = useLoad(getEarnedBadges);
  const current = useLoad(getShowcase);
  const [picked, setPicked] = useState<number[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  // Start from what's showing now.
  const chosen = picked ?? (current.data ?? []).map((b) => b.id).slice(0, MAX);
  const toggle = (id: number) => {
    tap();
    setPicked(chosen.includes(id) ? chosen.filter((x) => x !== id) : chosen.length < MAX ? [...chosen, id] : chosen);
  };
  const save = async () => {
    setBusy(true);
    setErr(null);
    try {
      await saveShowcase(chosen);
      tap("success");
      router.back();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Couldn't save.");
    } finally {
      setBusy(false);
    }
  };
  const badges = earned.data ?? [];

  return (
    <View style={{ flex: 1, backgroundColor: colors.black }}>
      <BackHeader title="Your showcase" />
      <ScrollView contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: insets.bottom + 110, gap: 14 }}>
        <Txt v="small">Pick up to {MAX} coins for your profile. They show in the order you tap them.</Txt>
        {earned.error ? <ErrorNote message={earned.error} onRetry={earned.reload} /> : null}
        {earned.loading && !badges.length ? <Loading /> : null}
        {!earned.loading && !badges.length ? <Empty title="No badges yet" body="Finish quests to earn badges. Your first one comes with your first club." /> : null}
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 12 }}>
          {badges.map((b) => {
            const slot = chosen.indexOf(b.id);
            const on = slot >= 0;
            return (
              <Pressable
                key={b.id}
                onPress={() => toggle(b.id)}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: on }}
                accessibilityLabel={`${b.name}${on ? `, slot ${slot + 1}` : ""}`}
                style={{
                  width: 100,
                  alignItems: "center",
                  gap: 6,
                  paddingVertical: 10,
                  borderRadius: 16,
                  borderWidth: 2,
                  borderColor: on ? colors.orange : "transparent",
                  backgroundColor: on ? "rgba(232,80,2,0.10)" : colors.panel,
                }}
              >
                <QuestCoin slug={b.slug} size={64} label={initialsOf(b.name)} locked={!on && chosen.length >= MAX} />
                <Txt v="small" style={{ textAlign: "center", color: colors.white }} numberOfLines={2}>
                  {b.name}
                </Txt>
                {on ? <Kicker style={{ color: colors.orange }}>#{slot + 1}</Kicker> : <Kicker style={{ color: tierColor(b.tier) }}>{b.tier ?? ""}</Kicker>}
              </Pressable>
            );
          })}
        </View>
      </ScrollView>
      <View style={{ position: "absolute", left: 16, right: 16, bottom: insets.bottom + 16, gap: 6 }}>
        {err ? <Txt v="small" style={{ color: colors.white }}>{err}</Txt> : null}
        <Button label={`Save showcase (${chosen.length}/${MAX})`} busy={busy} disabled={picked === null} onPress={save} />
      </View>
    </View>
  );
}
