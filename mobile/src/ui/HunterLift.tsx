import { useState } from "react";
import { Pressable, Share, StyleSheet, View } from "react-native";
import { env } from "@/lib/env";
import { blockPlayer } from "@/lib/blocks";
import { reportProfile } from "@/lib/data";
import { Button, Txt, tap } from "@/ui/kit";
import { Lift } from "@/ui/Lift";
import { noWidow } from "@/ui/quest";
import { colors, fonts } from "@/theme";

const REASONS = [
  ["offensive", "Offensive name or picture"],
  ["fake", "Fake account"],
  ["spam", "Spam"],
  ["other", "Something else"],
] as const;
type Reason = (typeof REASONS)[number][0];

/** What you can do about another hunter: share their profile, tell us something's wrong with it, or block them. */
export function HunterLift({ handle, name, canReport, open, onClose, onBlocked }: { handle: string; name: string; canReport: boolean; open: boolean; onClose: () => void; onBlocked: () => void }) {
  const [step, setStep] = useState<"menu" | "report" | "sent" | "block" | "blocked">("menu");
  const [reason, setReason] = useState<Reason | null>(null);
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState("");
  const close = () => {
    onClose();
    if (step === "blocked") onBlocked();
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

  const block = async () => {
    setBusy(true);
    const r = await blockPlayer(handle);
    setBusy(false);
    if (r === "failed") return setSaid("Couldn’t do that. Check your signal and try again.");
    tap("success");
    setSaid(r === "blocked_crew" ? "You’re still in the same crew. You can leave it from your crew’s page." : "You can undo this in Settings.");
    setStep("blocked");
  };

  if (step === "blocked")
    return (
      <Lift open={open} onClose={close} title={`${name} is blocked`} done="Done">
        <Txt style={s.lead}>{noWidow(said)}</Txt>
      </Lift>
    );
  if (step === "block")
    return (
      <Lift open={open} onClose={close} title={`Block ${name}?`} done="Cancel" quiet>
        <Txt style={s.lead}>{noWidow("They won’t be able to add you, invite you or open your page, and you’ll stop being friends. We won’t tell them.")}</Txt>
        {said ? (
          <Txt accessibilityRole="alert" style={{ marginBottom: 14 }}>
            {noWidow(said)}
          </Txt>
        ) : null}
        <Button label="Block" busy={busy} onPress={block} style={{ borderRadius: 28 }} />
      </Lift>
    );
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
        <Button
          kind="secondary"
          label="Block"
          onPress={() => {
            setSaid("");
            setStep("block");
          }}
        />
      </View>
    </Lift>
  );
}

const s = StyleSheet.create({
  lead: { fontSize: 17, lineHeight: 24, color: "#D8CCC5", marginTop: -8, marginBottom: 14 },
  option: { flexDirection: "row", alignItems: "center", minHeight: 54, borderRadius: 20, paddingHorizontal: 16 },
  dot: { width: 24, height: 24, borderRadius: 12, borderWidth: 2, borderColor: "rgba(255,255,255,0.4)" },
});
