import { router } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import Animated from "react-native-reanimated";
import { setClubWant, type ClubWants } from "@/lib/data";
import { fade } from "@/ui/motion";
import { Button, Txt, tap } from "@/ui/kit";
import { colors, fonts } from "@/theme";

/**
 * Shown on clubs that aren't partners yet: players tap to say they want to collect the club.
 * One vote each. The running tally is what we show clubs in the sales pitch.
 */
export function WantClub({ slug, wants, signedIn, onChange, over }: { slug: string; wants: ClubWants; signedIn: boolean; onChange: (next: ClubWants) => void; /** A few words above the title. */ over?: string }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { count, mine } = wants;

  const vote = async (wanted: boolean) => {
    if (!signedIn) return router.push("/sign-in");
    setError(null);
    setBusy(true);
    // Show the change straight away; put it back if the save fails.
    const before = wants;
    onChange({ ...wants, mine: wanted, count: Math.max(0, count + (wanted ? 1 : -1)) });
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
    <View style={{ borderRadius: 34, padding: 22, backgroundColor: "rgba(255,255,255,0.06)" }}>
      {over ? <Txt style={{ fontFamily: fonts.bodySemi, fontSize: 15, color: colors.sand, marginBottom: 4 }}>{over}</Txt> : null}
      <Animated.View key={count} entering={fade(0, 320)}>
        <Txt v="title" accessibilityRole="header">
          {count === 0 ? "Be the first to want it" : count === 1 ? "One hunter wants\nto collect this club" : `${count} hunters want\nto collect this club`}
        </Txt>
      </Animated.View>
      <Txt style={{ fontSize: 17, lineHeight: 24, color: "#DDD2CB", marginTop: 8, marginBottom: 20 }}>
        {mine ? "You're on the list. We'll tell you the moment there's a coin here." : "Add your name. We show clubs how many players are waiting for them."}
      </Txt>
      <Button
        kind={mine ? "secondary" : "primary"}
        label={mine ? "Take my name off" : signedIn ? (count ? "I want it too" : "I want it") : "Sign in to add your name"}
        busy={busy}
        onPress={() => vote(!mine)}
        accessibilityHint={mine ? undefined : "Adds you to the players who want this club on PadelHunt"}
      />
      {error ? (
        <Txt accessibilityRole="alert" style={{ marginTop: 12 }}>
          {error}
        </Txt>
      ) : null}
    </View>
  );
}
