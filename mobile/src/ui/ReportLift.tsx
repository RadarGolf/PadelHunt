import { router } from "expo-router";
import { useState } from "react";
import { Pressable, StyleSheet, TextInput, View } from "react-native";
import { useAuth } from "@/lib/auth";
import { reportClub, type ReportReason } from "@/lib/data";
import { colors, fonts, radius } from "@/theme";
import { Txt, tap } from "./kit";
import { Lift } from "./Lift";

const REASONS: [ReportReason, string][] = [
  ["wrong_info", "The hours, prices or address"],
  ["qr_missing", "I can't find the stand to scan"],
  ["closed", "It has closed or moved"],
  ["media", "A photo or video"],
  ["other", "Something else"],
];

/** Tell PadelHunt something's wrong on a club page. The club never sees who sent it. */
export function ReportLift({ slug, club, open, onClose }: { slug: string; club: string; open: boolean; onClose: () => void }) {
  const { session } = useAuth();
  const [reason, setReason] = useState<ReportReason | null>(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const needsNote = reason === "other" || reason === "wrong_info";

  const close = () => {
    onClose();
    if (sent) {
      setSent(false);
      setReason(null);
      setNote("");
    }
  };
  const send = async () => {
    if (!reason) return;
    setBusy(true);
    setMsg(null);
    try {
      await reportClub(slug, reason, note);
      tap("success");
      setSent(true);
    } catch (e) {
      setMsg(e instanceof Error ? e.message : "Couldn't send that. Try again.");
    } finally {
      setBusy(false);
    }
  };

  if (!session)
    return (
      <Lift
        open={open}
        onClose={onClose}
        title="Sign in to tell us"
        done="Sign in"
        onDone={() => {
          onClose();
          router.push("/sign-in");
        }}
      >
        <Txt style={s.lead}>Then we can let you know once it&apos;s fixed.</Txt>
      </Lift>
    );
  if (sent)
    return (
      <Lift open={open} onClose={close} title="Thanks, we've got it" done="Done">
        <Txt style={s.lead}>We&apos;ll check {club}&apos;s page, and let you know once it&apos;s fixed.</Txt>
      </Lift>
    );
  return (
    <Lift open={open} onClose={close} title="What's wrong?" done="Send" onDone={send} busy={busy} off={!reason || (needsNote && note.trim().length < 3)}>
      <Txt style={s.lead}>Only the PadelHunt team sees this.</Txt>
      <View accessibilityRole="radiogroup" style={{ marginHorizontal: -8, marginBottom: 14 }}>
        {REASONS.map(([key, label]) => {
          const on = reason === key;
          return (
            <Pressable
              key={key}
              accessibilityRole="radio"
              accessibilityState={{ checked: on }}
              accessibilityLabel={label}
              onPress={() => {
                tap();
                setReason(key);
              }}
              style={[s.option, on && { backgroundColor: "rgba(255,255,255,0.1)" }]}
            >
              <Txt style={{ flex: 1, fontFamily: fonts.bodyMedium, fontSize: 17 }}>{label}</Txt>
              <View style={[s.dot, on && { borderWidth: 7, borderColor: colors.white }]} />
            </Pressable>
          );
        })}
      </View>
      {needsNote ? (
        <TextInput
          value={note}
          onChangeText={setNote}
          placeholder={reason === "other" ? "Tell us what you found" : "What should it say?"}
          placeholderTextColor={colors.grey}
          accessibilityLabel="Details"
          multiline
          maxLength={500}
          style={s.note}
        />
      ) : null}
      {msg ? (
        <Txt accessibilityRole="alert" style={{ marginBottom: 10 }}>
          {msg}
        </Txt>
      ) : null}
    </Lift>
  );
}

const s = StyleSheet.create({
  lead: { fontSize: 17, lineHeight: 24, color: "#D8CCC5", marginTop: -8, marginBottom: 14 },
  option: { flexDirection: "row", alignItems: "center", minHeight: 54, borderRadius: 20, paddingHorizontal: 16 },
  dot: { width: 24, height: 24, borderRadius: 12, borderWidth: 2, borderColor: "rgba(255,255,255,0.4)" },
  note: {
    minHeight: 76,
    padding: 14,
    marginBottom: 14,
    borderRadius: radius.md,
    backgroundColor: "rgba(255,255,255,0.08)",
    color: colors.white,
    fontFamily: fonts.body,
    fontSize: 17,
    textAlignVertical: "top",
  },
});
