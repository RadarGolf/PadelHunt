import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAuth } from "@/lib/auth";
import { getMatchLink, joinMatch } from "@/lib/compete";
import { useLoad } from "@/lib/data";
import { keepMatchLink } from "@/lib/game-link";
import { colors } from "@/theme";
import { Face } from "@/ui/club";
import { Button, Loading, Txt, tap } from "@/ui/kit";
import { Heat } from "@/ui/light";
import { noWidow } from "@/ui/quest";

const SAYS: Record<string, string> = {
  gone: "Someone’s already taken this spot.",
  held: "Your account can’t join matches right now.",
  not_you: "You can’t play in this match as a guest.",
  not_found: "This link has run out. Ask for a new one.",
};

/** Someone wants you in their match as a guest. */
export default function MatchLinkPage() {
  const { code } = useLocalSearchParams<{ code: string }>();
  const insets = useSafeAreaInsets();
  const { session, ready } = useAuth();
  const good = /^[A-Za-z0-9]{6,20}$/.test(code ?? "");
  const load = useLoad(() => (good ? getMatchLink(code) : Promise.resolve(null)), [code, good]);
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<string | null>(null);
  const signedOut = ready && !session;
  useEffect(() => {
    if (!signedOut || !good) return;
    // Joining comes first; the match is waiting at the end of it.
    keepMatchLink(code);
    router.replace("/sign-in");
  }, [signedOut, good, code]);
  const l = load.data;
  const join = async () => {
    setBusy(true);
    const r = await joinMatch(code).catch(() => ({ result: "failed" }) as { result: string; id?: string });
    setBusy(false);
    if (r.id) {
      tap("success");
      return router.replace({ pathname: "/match/[id]", params: { id: r.id } });
    }
    setSaid(SAYS[r.result] ?? "Couldn’t do that. Check your signal and try again.");
  };
  const gone = !load.loading && !load.error && (!l || !l.open);
  return (
    <View style={{ flex: 1, backgroundColor: colors.black, justifyContent: "center", paddingHorizontal: 24, paddingBottom: insets.bottom }}>
      <Heat height={insets.top + 640} at={0.5} />
      {load.loading || signedOut ? (
        <Loading />
      ) : gone || load.error ? (
        <View style={{ gap: 20 }}>
          <Txt v="title" style={{ textAlign: "center" }} accessibilityRole="alert">
            {noWidow(load.error ? "Couldn’t open that. Check your signal and try again." : l ? SAYS.gone! : SAYS.not_found!)}
          </Txt>
          <Button label="Go to Home" onPress={() => router.replace("/home")} style={{ borderRadius: 28 }} />
        </View>
      ) : l ? (
        <View style={{ alignItems: "center", gap: 12 }}>
          <Face handle={l.by} head={l.head} size={96} ground="#7A3216" />
          <Txt v="display" style={{ textAlign: "center", fontSize: 32, lineHeight: 38 }} accessibilityRole="header">
            {noWidow(`${l.by} wants you in a match`)}
          </Txt>
          <Txt style={{ textAlign: "center", marginBottom: 20 }}>{`Play as a guest with ${l.crew}.`}</Txt>
          {said ? <Txt accessibilityRole="alert" style={{ textAlign: "center" }}>{noWidow(said)}</Txt> : null}
          <Button label="I’m in" busy={busy} onPress={join} style={{ borderRadius: 28, alignSelf: "stretch" }} />
          <Button kind="secondary" label="Not this time" onPress={() => router.replace("/home")} style={{ borderRadius: 28, alignSelf: "stretch" }} />
        </View>
      ) : null}
    </View>
  );
}
