import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { ActivityIndicator, View } from "react-native";
import { useAuth } from "@/lib/auth";
import { keepGameLink } from "@/lib/game-link";
import { openGameLink } from "@/lib/plan";
import { colors } from "@/theme";
import { Button, Txt } from "@/ui/kit";
import { noWidow } from "@/ui/quest";

const SAYS: Record<string, string> = {
  cancelled: "This game’s been called off.",
  full: "This game has all the interest it can take.",
  held: "Your account can’t join games right now.",
  not_found: "This link has run out. Ask your friend for a new one.",
  failed: "Couldn’t open that. Check your signal and try again.",
};

/** A game someone shared. Opening it puts you on the host's list, then shows the game. */
export default function GameLink() {
  const { code } = useLocalSearchParams<{ code: string }>();
  const { session, ready } = useAuth();
  const [said, setSaid] = useState<string | null>(null);
  const good = /^[A-Za-z0-9]{20}$/.test(code ?? "");
  const uid = session?.user.id;
  useEffect(() => {
    if (!ready || !good) return;
    if (!uid) {
      // Joining comes first; the game is waiting at the end of it.
      keepGameLink(code);
      router.replace("/sign-in");
      return;
    }
    let live = true;
    openGameLink(code)
      .then((r) => {
        if (!live) return;
        if (r.id) router.replace({ pathname: "/game/[id]", params: { id: r.id } });
        else setSaid(r.result);
      })
      .catch(() => live && setSaid("failed"));
    return () => {
      live = false;
    };
  }, [code, good, uid, ready]);
  const problem = good ? said : "not_found";
  return (
    <View style={{ flex: 1, backgroundColor: colors.black, alignItems: "center", justifyContent: "center", gap: 18, padding: 28 }}>
      {problem ? (
        <>
          <Txt v="title" style={{ textAlign: "center" }} accessibilityRole="alert">
            {noWidow(SAYS[problem] ?? SAYS.failed!)}
          </Txt>
          <Button label="Go to Home" onPress={() => router.replace("/home")} style={{ alignSelf: "stretch", borderRadius: 28 }} />
        </>
      ) : (
        <ActivityIndicator color={colors.orange} />
      )}
    </View>
  );
}
