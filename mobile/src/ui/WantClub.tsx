import { router } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import Animated from "react-native-reanimated";
import { setClubWant, type ClubWants } from "@/lib/data";
import { fade } from "@/ui/motion";
import { Button, Kicker, Panel, Txt, tap } from "@/ui/kit";
import { colors, fonts } from "@/theme";

const hunters = (n: number) => (n === 1 ? "hunter wants" : "hunters want");

/**
 * Shown on clubs that aren't partners yet: players tap to say they want to collect the club.
 * One vote each. The running tally is what we show clubs in the sales pitch.
 */
export function WantClub({
  slug,
  wants,
  signedIn,
  onChange,
}: {
  slug: string;
  wants: ClubWants;
  signedIn: boolean;
  onChange: (next: ClubWants) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const vote = async (wanted: boolean) => {
    if (!signedIn) return router.push("/sign-in");
    setError(null);
    setBusy(true);
    // Show the change straight away; put it back if the save fails.
    const before = wants;
    onChange({ ...wants, mine: wanted, count: Math.max(0, wants.count + (wanted ? 1 : -1)) });
    if (wanted) tap("success");
    try {
      onChange(await setClubWant(slug, wanted));
    } catch (e) {
      onChange(before);
      setError(e instanceof Error ? e.message : "Couldn't save that.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Panel glow={wants.mine} style={{ gap: 12 }}>
      <Kicker>Not collectable yet</Kicker>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
        <Animated.View key={wants.count} entering={fade(0, 320)}>
          <Txt
            style={{
              fontFamily: fonts.display,
              fontSize: 44,
              color: wants.count ? colors.orange : colors.greyDim,
            }}
            accessibilityLabel={`${wants.count} ${hunters(wants.count)} to collect this club`}
          >
            {wants.count}
          </Txt>
        </Animated.View>
        <Txt
          v="h2"
          style={{ flex: 1 }}
          importantForAccessibility="no-hide-descendants"
          accessibilityElementsHidden
        >
          {hunters(wants.count)} to collect this club
        </Txt>
      </View>
      <Txt v="small">
        {wants.mine
          ? "You're on the list. We show the club how many hunters are waiting, and you'll be able to bag it once they join."
          : "Add your name and we'll show the club how many hunters are waiting to bag it here."}
      </Txt>
      {wants.mine ? (
        <Button kind="ghost" label="Take my name off" busy={busy} onPress={() => vote(false)} />
      ) : (
        <Button
          label={signedIn ? "I want to collect this club" : "Sign in to add your name"}
          busy={busy}
          onPress={() => vote(true)}
          accessibilityHint="Adds you to the tally of players who want this club on PadelHunt"
        />
      )}
      {error ? (
        <Txt v="small" style={{ color: colors.orange }}>
          {error}
        </Txt>
      ) : null}
    </Panel>
  );
}
