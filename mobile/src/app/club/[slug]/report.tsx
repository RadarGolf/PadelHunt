import { router } from "expo-router";
import { useState } from "react";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAuth } from "@/lib/auth";
import { reportClub, type Club, type ReportReason } from "@/lib/data";
import { backToClub } from "@/ui/club";
import { ClubPage } from "@/ui/club-page";
import { Button, Txt, tap } from "@/ui/kit";
import { colors, fonts, radius } from "@/theme";

const REASONS: { key: ReportReason; label: string; hint: string }[] = [
  { key: "wrong_info", label: "Wrong info", hint: "Hours, prices, address or contact details" },
  { key: "qr_missing", label: "Can't find the QR", hint: "The stand is missing or won't scan" },
  { key: "closed", label: "Closed or moved", hint: "The club has shut or isn't here any more" },
  { key: "media", label: "A photo or video", hint: "Something that shouldn't be on the page" },
  { key: "other", label: "Something else", hint: "Tell us below" },
];

/** Tell PadelHunt something's wrong on a club page. The club never sees who sent it. */
export default function ReportScreen() {
  return <ClubPage close>{(c) => <Report c={c} />}</ClubPage>;
}

function Report({ c }: { c: Club }) {
  const insets = useSafeAreaInsets();
  const { session } = useAuth();
  const [reason, setReason] = useState<ReportReason | null>(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const needsNote = reason === "other" || reason === "wrong_info";

  if (!session)
    return (
      <View style={{ padding: 20, gap: 14 }}>
        <Txt>Sign in to tell us about a problem.</Txt>
        <Button label="Sign in" onPress={() => router.push("/sign-in")} />
      </View>
    );

  if (sent)
    return (
      <View style={{ padding: 20, gap: 14 }}>
        <Txt v="title">Thanks, we&apos;ve got it</Txt>
        <Txt>We&apos;ll check {c.name}&apos;s page and fix it or pass it to the club. They won&apos;t see your name. We&apos;ll let you know once it&apos;s fixed.</Txt>
        <Button label="Back to the club" onPress={() => backToClub(c.slug)} />
      </View>
    );

  const send = async () => {
    if (!reason) return;
    setBusy(true);
    setMsg(null);
    try {
      await reportClub(c.slug, reason, note);
      tap("success");
      setSent(true);
    } catch (e) {
      setMsg(e instanceof Error ? e.message : "Couldn't send that. Try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: insets.bottom + 24, gap: 14 }} keyboardShouldPersistTaps="handled">
        <Txt accessibilityRole="header" v="title">What&apos;s wrong?</Txt>
        <Txt v="small">This goes to the PadelHunt team, not the club. Your name stays with us.</Txt>
        <View accessibilityRole="radiogroup" style={{ gap: 8 }}>
          {REASONS.map((r) => {
            const on = reason === r.key;
            return (
              <Pressable key={r.key} accessibilityRole="radio" accessibilityState={{ checked: on }} accessibilityLabel={`${r.label}. ${r.hint}`}
                onPress={() => { tap(); setReason(r.key); }}
                style={{ flexDirection: "row", alignItems: "center", gap: 12, padding: 14, borderRadius: radius.md, borderWidth: 1.5, borderColor: on ? colors.orange : colors.greyDark, backgroundColor: on ? "rgba(232,80,2,0.1)" : "#111" }}>
                <View style={{ width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: on ? colors.orange : colors.greyDim, alignItems: "center", justifyContent: "center" }}>
                  {on ? <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: colors.orange }} /> : null}
                </View>
                <View style={{ flex: 1 }}>
                  <Txt style={{ fontFamily: fonts.bodySemi }}>{r.label}</Txt>
                  <Txt v="small">{r.hint}</Txt>
                </View>
              </Pressable>
            );
          })}
        </View>
        <TextInput
          value={note}
          onChangeText={setNote}
          placeholder={needsNote ? "What should it say?" : "Anything else? (optional)"}
          placeholderTextColor={colors.greyDim}
          accessibilityLabel="Details"
          multiline
          maxLength={500}
          style={{ minHeight: 110, padding: 14, borderRadius: radius.md, borderWidth: 1, borderColor: colors.greyDark, backgroundColor: colors.panel2, color: colors.white, fontFamily: fonts.body, fontSize: 16, textAlignVertical: "top" }}
        />
        {msg ? <Txt style={{ color: colors.orange }}>{msg}</Txt> : null}
        <Button label="Send" busy={busy} disabled={!reason || (needsNote && note.trim().length < 3)} onPress={send} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
