import { router } from "expo-router";
import { useState } from "react";
import { ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { getBlocked, unblockPlayer } from "@/lib/blocks";
import { useLoad } from "@/lib/data";
import { colors } from "@/theme";
import { BackButton } from "@/ui/club";
import { useTopRoom } from "@/ui/club-page";
import { ErrorNote, Loading, Txt, tap } from "@/ui/kit";
import { Ember } from "@/ui/light";
import { PersonRow, RowButton, SOFT } from "@/ui/plan";
import { noWidow } from "@/ui/quest";

/** Everyone you've blocked, and the way back. */
export default function BlockedHunters() {
  const insets = useSafeAreaInsets();
  const top = useTopRoom();
  const list = useLoad(getBlocked);
  const [busy, setBusy] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const undo = async (handle: string) => {
    setBusy(handle);
    const ok = await unblockPlayer(handle);
    setBusy(null);
    setFailed(!ok);
    if (ok) tap("success");
    list.reload();
  };
  return (
    <View style={{ flex: 1, backgroundColor: colors.black }}>
      <Ember />
      <ScrollView contentContainerStyle={{ paddingTop: top, paddingHorizontal: 16, paddingBottom: insets.bottom + 40 }}>
        <Txt v="display" accessibilityRole="header">
          Blocked hunters
        </Txt>
        <Txt style={{ fontSize: 17, lineHeight: 24, color: SOFT, marginTop: 8, marginBottom: 18 }}>
          {noWidow(list.data?.length === 0 ? "You haven’t blocked anyone. You can do it from the three dots on a hunter’s page." : "They can’t add you, invite you or open your page. We don’t tell them.")}
        </Txt>
        {failed ? (
          <Txt accessibilityRole="alert" style={{ marginBottom: 10 }}>
            Couldn’t do that. Try again.
          </Txt>
        ) : null}
        {list.data ? (
          list.data.map((p) => (
            <PersonRow key={p.handle} handle={p.handle} head={p.head} name={p.name} line={`@${p.handle}`}>
              <RowButton label="Unblock" says={`Unblock ${p.name || p.handle}`} busy={busy === p.handle} onPress={() => undo(p.handle)} />
            </PersonRow>
          ))
        ) : list.error ? (
          <ErrorNote message={list.error} onRetry={list.reload} />
        ) : (
          <Loading />
        )}
      </ScrollView>
      <BackButton onPress={() => (router.canGoBack() ? router.back() : router.replace("/settings"))} />
    </View>
  );
}
