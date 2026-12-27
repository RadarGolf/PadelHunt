import { useState } from "react";
import { getUsageChoice, setUsageChoice, useLoad } from "@/lib/data";
import { usePrefs } from "@/lib/prefs";
import { canWatch, setWatching } from "@/lib/watch";
import { Button, Txt } from "./kit";
import { Lift } from "./Lift";
import { SOFT } from "./plan";
import { noWidow } from "./quest";

/**
 * Asked once, after the first club is bagged: may we follow a suggestion to a visit, and (on builds that can)
 * may we have crash reports? Two separate questions, both off until someone says yes, and both in Settings.
 */
export function AskLift({ ready }: { ready: boolean }) {
  const [prefs, save] = usePrefs();
  const due = ready && !!prefs && !prefs.followAsked;
  // They may have answered on another phone.
  const choice = useLoad(() => (due ? getUsageChoice() : Promise.resolve(null)), [due]);
  const [step, setStep] = useState<"visits" | "crashes">("visits");
  const [shut, setShut] = useState(false);
  const open = due && !shut && !choice.loading && !choice.error && (choice.data == null || step === "crashes");

  const end = () => {
    setShut(true);
    save({ followAsked: true });
  };
  const answer = async (yes: boolean) => {
    if (step === "crashes") {
      setWatching(yes).catch(() => {});
      return end();
    }
    // Not saved: ask again another day rather than guess.
    const ok = await setUsageChoice(yes).then(
      () => true,
      () => false,
    );
    if (!ok) return setShut(true);
    if (canWatch) setStep("crashes");
    else end();
  };
  const visits = step === "visits";
  return (
    <Lift open={open} onClose={() => setShut(true)} title={visits ? "Can we learn from your visits?" : "Send us crash reports?"} done="No thanks" onDone={() => answer(false)} quiet>
      <Txt style={{ fontSize: 16, lineHeight: 23, color: SOFT, marginTop: -8, marginBottom: 18 }}>
        {noWidow(
          visits
            ? "When we suggest a club and you play there, we’d like to know it worked. It helps us suggest better ones. You can change this in Settings."
            : "If the app breaks, we’ll see what went wrong and which screen it was on. Never your name, your clubs or where you are.",
        )}
      </Txt>
      <Button label="Yes, that’s fine" onPress={() => answer(true)} style={{ borderRadius: 28 }} />
    </Lift>
  );
}
