import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Pressable, ScrollView, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAuth } from "@/lib/auth";
import { getClub, getMyReview, submitReview, useLoad, type ReviewInput } from "@/lib/data";
import { BackHeader } from "@/ui/Header";
import { Button, ErrorNote, Kicker, Loading, Txt, tap } from "@/ui/kit";
import { colors, fonts, radius } from "@/theme";

const PARTS: { key: keyof Omit<ReviewInput, "overall" | "body">; label: string }[] = [
  { key: "courts", label: "Courts" },
  { key: "facilities", label: "Facilities" },
  { key: "atmosphere", label: "Atmosphere" },
  { key: "value", label: "Value" },
];

/** Rate a Gold club you've scanned at. */
export default function ReviewScreen() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const insets = useSafeAreaInsets();
  const { session } = useAuth();
  const uid = session?.user.id ?? null;
  const club = useLoad(() => getClub(slug), [slug]);
  const mine = useLoad(async () => (uid && club.data ? getMyReview(club.data.id, uid) : null), [uid, club.data?.id]);
  // Start from their last review, if any; their edits take over once they touch anything.
  const [edit, setR] = useState<ReviewInput | null>(null);
  const m = mine.data;
  const r: ReviewInput =
    edit ??
    (m
      ? { overall: m.overall, courts: m.courts, facilities: m.facilities, atmosphere: m.atmosphere, value: m.value, body: m.body ?? "" }
      : { overall: 0, courts: null, facilities: null, atmosphere: null, value: null, body: "" });
  const loaded = !!m;
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const send = async () => {
    setBusy(true);
    setMsg(null);
    try {
      const res = await submitReview(slug, r);
      tap("success");
      if (res.status === "held") setMsg("Thanks. Your review is with our team for a quick check before it shows.");
      else router.back();
    } catch (e) {
      setMsg(e instanceof Error ? e.message : "Couldn't post that.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.black }}>
      <BackHeader title="Rate this club" />
      {!uid ? (
        <View style={{ padding: 16, gap: 12 }}>
          <Txt>Sign in to rate clubs.</Txt>
          <Button label="Sign in" onPress={() => router.push("/sign-in")} />
        </View>
      ) : club.loading && !club.data ? (
        <Loading />
      ) : club.error ? (
        <View style={{ padding: 16 }}>
          <ErrorNote message={club.error} onRetry={club.reload} />
        </View>
      ) : (
        <ScrollView contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: insets.bottom + 30, gap: 18 }} keyboardShouldPersistTaps="handled">
          <Txt v="title">{club.data?.name}</Txt>
          <View style={{ gap: 8 }}>
            <Kicker>Overall</Kicker>
            <Stars value={r.overall} size={40} label="Overall" onChange={(v) => setR({ ...r, overall: v })} />
          </View>
          {PARTS.map((p) => (
            <View key={p.key} style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
              <Txt>{p.label}</Txt>
              <Stars value={r[p.key] ?? 0} size={26} label={p.label} onChange={(v) => setR({ ...r, [p.key]: v === r[p.key] ? null : v })} />
            </View>
          ))}
          <TextInput
            value={r.body}
            onChangeText={(v) => setR({ ...r, body: v })}
            placeholder="What should other hunters know? (optional)"
            placeholderTextColor={colors.grey}
            multiline
            maxLength={1500}
            accessibilityLabel="Your review"
            style={{
              minHeight: 120,
              borderRadius: radius.md,
              backgroundColor: colors.panel2,
              borderWidth: 1,
              borderColor: "rgba(249,249,249,0.14)",
              color: colors.white,
              padding: 14,
              fontFamily: fonts.body,
              fontSize: 16,
              textAlignVertical: "top",
            }}
          />
          {msg ? <Txt v="small" style={{ color: colors.white }}>{msg}</Txt> : null}
          <Button label={loaded ? "Update review" : "Post review"} busy={busy} disabled={r.overall < 1} onPress={send} />
          <Txt v="small">Reviews show your handle if your profile is public. Keep it about the club, not people.</Txt>
        </ScrollView>
      )}
    </View>
  );
}

function Stars({ value, size, label, onChange }: { value: number; size: number; label: string; onChange: (v: number) => void }) {
  return (
    <View style={{ flexDirection: "row", gap: 4 }} accessibilityRole="adjustable" accessibilityLabel={`${label}: ${value || "no"} stars`}>
      {[1, 2, 3, 4, 5].map((n) => (
        <Pressable
          key={n}
          hitSlop={4}
          onPress={() => {
            tap();
            onChange(n);
          }}
          accessibilityRole="button"
          accessibilityLabel={`${n} star${n === 1 ? "" : "s"}`}
        >
          <Txt style={{ fontSize: size, lineHeight: size * 1.15, color: n <= value ? colors.orange : colors.greyDark }}>★</Txt>
        </Pressable>
      ))}
    </View>
  );
}
