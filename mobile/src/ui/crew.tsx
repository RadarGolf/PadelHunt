import { useState, type ReactNode } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { openHunter } from "@/lib/hunter";
import { leaveCrew, makeCaptain, removeFromCrew, type Crew, type CrewQuest } from "@/lib/plan";
import { callOf } from "@/lib/plan-words";
import { fonts } from "@/theme";
import { Face } from "./club";
import { Button, Txt, tap } from "./kit";
import { Lift } from "./Lift";
import { SAND, SOFT } from "./plan";
import { noWidow } from "./quest";

/** Tapping a crew mate: their profile, and for the captain, handing over or taking them out. */
export function MemberLift({ crew, handle, quest, onClose, onChanged }: { crew: Crew; handle: string | null; quest: CrewQuest | null; onClose: () => void; onChanged: () => void }) {
  const [step, setStep] = useState<"menu" | "captain" | "remove">("menu");
  const [busy, setBusy] = useState(false);
  const [wrong, setWrong] = useState(false);
  // Keeps showing the same person while the panel slides away.
  const [last, setLast] = useState(handle);
  if (handle && handle !== last) setLast(handle);
  const m = crew.members.find((x) => x.handle === (handle ?? last));
  if (!m) return null;
  const name = callOf(m);
  const added = quest?.hunters.find((x) => x.handle === m.handle)?.added ?? 0;
  const close = () => {
    onClose();
    setStep("menu");
    setWrong(false);
  };
  const act = async (run: () => Promise<string>) => {
    setBusy(true);
    const r = await run().catch(() => "failed");
    setBusy(false);
    if (r !== "done" && r !== "removed") return setWrong(true);
    tap("success");
    close();
    onChanged();
  };
  const sorry = wrong ? (
    <Txt accessibilityRole="alert" style={{ marginBottom: 12 }}>
      Couldn’t do that. Try again.
    </Txt>
  ) : null;

  if (step === "captain")
    return (
      <Lift open={!!handle} onClose={close} title={`Make ${name} captain?`} done="Not now" quiet>
        <Lead>{`${name} will be able to rename the crew and remove people. You won’t, unless they hand it back.`}</Lead>
        {sorry}
        <Button label={`Make ${name} captain`} busy={busy} onPress={() => act(() => makeCaptain(m.handle))} style={s.round} />
      </Lift>
    );
  if (step === "remove")
    return (
      <Lift open={!!handle} onClose={close} title={`Remove ${name}?`} done={`Keep ${name}`}>
        <Lead>{`They can’t come back for 7 days. The coins they’ve won stay theirs.`}</Lead>
        {sorry}
        <Button kind="secondary" label="Remove from the crew" busy={busy} onPress={() => act(() => removeFromCrew(m.handle))} style={s.round} />
      </Lift>
    );
  return (
    <Lift
      open={!!handle}
      onClose={close}
      done="Done"
      title={name}
      head={
        <View style={{ flexDirection: "row", alignItems: "center", gap: 14, marginBottom: 14 }}>
          <Face handle={m.handle} head={m.head} size={62} ground="#7A3216" />
          <View style={{ flex: 1 }}>
            <Txt v="title" style={{ fontSize: 24 }} accessibilityRole="header" numberOfLines={1}>
              {name}
            </Txt>
            <Txt style={{ fontSize: 15, color: SOFT, marginTop: 2 }}>
              {[m.captain ? "Captain" : null, `Level ${m.level}`, `${m.clubs} ${m.clubs === 1 ? "club" : "clubs"}`, added ? `${added} for this quest` : null].filter(Boolean).join(", ")}
            </Txt>
          </View>
        </View>
      }
    >
      <View style={{ marginBottom: 14 }}>
        <Choice
          title="See their profile"
          onPress={() => {
            close();
            openHunter(m.handle);
          }}
        />
        {crew.isCaptain ? (
          <>
            <Choice title="Make captain" sub="They can rename the crew and remove people" onPress={() => setStep("captain")} />
            <Choice title="Remove from the crew" sub="They can’t come back for 7 days" onPress={() => setStep("remove")} />
          </>
        ) : null}
      </View>
    </Lift>
  );
}

const Lead = ({ children }: { children: string }) => <Txt style={{ fontSize: 16, lineHeight: 23, color: SOFT, marginTop: -8, marginBottom: 18 }}>{noWidow(children)}</Txt>;

function Choice({ title, sub, onPress }: { title: string; sub?: ReactNode; onPress: () => void }) {
  return (
    <Pressable
      onPress={() => {
        tap();
        onPress();
      }}
      accessibilityRole="button"
      style={({ pressed }) => [s.choice, { opacity: pressed ? 0.7 : 1 }]}
    >
      <Txt style={{ fontFamily: fonts.bodySemi, fontSize: 17 }}>{title}</Txt>
      {sub ? <Txt style={{ fontSize: 14.5, color: SAND }}>{sub}</Txt> : null}
    </Pressable>
  );
}

export function LeaveLift({ crew, open, onClose, onLeft }: { crew: Crew; open: boolean; onClose: () => void; onLeft: () => void }) {
  const [busy, setBusy] = useState(false);
  const [wrong, setWrong] = useState(false);
  const leave = async () => {
    setBusy(true);
    const r = await leaveCrew().catch(() => null);
    setBusy(false);
    if (r !== "left" && r !== "no_crew") return setWrong(true);
    onClose();
    onLeft();
  };
  // The last one out takes the crew with them, so there's nothing to come back to.
  const alone = crew.members.length === 1;
  return (
    <Lift open={open} onClose={onClose} title={`Leave ${crew.name}?`} done="Stay" quiet>
      <Lead>{alone ? "You’re the only one in it, so the crew goes too. You can start or join another straight away." : "You can join or start another crew straight away, but you can’t come back to this one for 7 days."}</Lead>
      <Txt style={{ fontSize: 16, color: SOFT, marginTop: -8, marginBottom: 18 }}>The coins you’ve won stay yours.</Txt>
      {wrong ? (
        <Txt accessibilityRole="alert" style={{ marginBottom: 12 }}>
          Couldn’t do that. Try again.
        </Txt>
      ) : null}
      <Button label="Leave the crew" busy={busy} onPress={leave} style={s.round} />
    </Lift>
  );
}

const s = StyleSheet.create({
  choice: { minHeight: 62, justifyContent: "center", borderTopWidth: 1, borderTopColor: "#2C2320" },
  round: { borderRadius: 28, marginBottom: 2 },
});
