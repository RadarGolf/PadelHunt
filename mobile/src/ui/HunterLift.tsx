import { useState } from "react";
import { Pressable, Share, StyleSheet, View } from "react-native";
import { env } from "@/lib/env";
import { reportProfile } from "@/lib/data";
import { Button, Txt, tap } from "@/ui/kit";
import { Lift } from "@/ui/Lift";
import { colors, fonts } from "@/theme";

const REASONS = [
  ["offensive", "Offensive name or picture"],
  ["fake", "Fake account"],
  ["spam", "Spam"],
  ["other", "Something else"],
] as const;
type Reason = (typeof REASONS)[number][0];

/** What you can do about another hunter: share their profile, or tell us something's wrong with it. */
export function HunterLift({ handle, name, canReport, open, onClose }: { handle: string; name: string; canReport: boolean; open: boolean; onClose: () => void }) {
  const [step, setStep] = useState<"menu" | "report" | "sent">("menu");
  const [reason, setReason] = useState<Reason | null>(null);
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState("");
  const close = () => {
    onClose();
    setStep("menu");
    setReason(null);
  };
  const send = async () => {
    if (!reason) return;
    setBusy(true);
    setSaid(await reportProfile(handle, reason));
    setBusy(false);
    setStep("sent");
  };

  if (step === "sent")
    return (
      <Lift open={open} onClose={close} title={said} done="Done">
        {null}
      </Lift>
    );
  if (step === "report")
    return (
      <Lift open={open} onClose={close} title="What's wrong?" done="Send" onDone={send} busy={busy} off={!reason}>
        <Txt style={s.lead}>They won&apos;t know it was you.</Txt>
        <View accessibilityRole="radiogroup" style={{ marginHorizontal: -8, marginBottom: 14 }}>
          {REASONS.map(([key, label]) => {
            const on = key === reason;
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
      </Lift>
    );
  return (
    <Lift open={open} onClose={close} title={name} done="Close" quiet>
      <View style={{ gap: 10, marginBottom: 4 }}>
        <Button
          label="Share their profile"
          onPress={() => {
            close();
            Share.share({ message: `${name} is hunting padel clubs on PadelHunt: ${env.siteUrl}/u/${handle}` }).catch(() => {});
          }}
        />
        {canReport ? <Button kind="secondary" label="Report" onPress={() => setStep("report")} /> : null}
      </View>
    </Lift>
  );
}

const s = StyleSheet.create({
  lead: { fontSize: 17, lineHeight: 24, color: "#D8CCC5", marginTop: -8, marginBottom: 14 },
  option: { flexDirection: "row", alignItems: "center", minHeight: 54, borderRadius: 20, paddingHorizontal: 16 },
  dot: { width: 24, height: 24, borderRadius: 12, borderWidth: 2, borderColor: "rgba(255,255,255,0.4)" },
});
