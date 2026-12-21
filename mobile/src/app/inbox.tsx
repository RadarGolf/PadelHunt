import { router, type Href } from "expo-router";
import { useEffect } from "react";
import { Pressable, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { getInbox, markNotificationsRead, useLoad, type InboxNote } from "@/lib/data";
import { BellIcon } from "@/ui/club-icons";
import { CrownIcon } from "@/ui/icons";
import { BackHeader } from "@/ui/Header";
import { Empty, ErrorNote, Loading, Panel, Txt, tap } from "@/ui/kit";
import { colors } from "@/theme";

/** "Today", "Yesterday" or "12 Dec": day only, like the activity feed. */
function when(iso: string): string {
  const d = new Date(iso);
  const day = (x: Date) => x.toLocaleDateString("en-GB", { timeZone: "Europe/London" });
  const today = new Date();
  const yesterday = new Date(today.getTime() - 86_400_000);
  if (day(d) === day(today)) return "Today";
  if (day(d) === day(yesterday)) return "Yesterday";
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "Europe/London" });
}

const crownKinds: InboxNote["kind"][] = ["crown_won", "crown_on_board", "crown_nudge"];

/** Everything the app has told the player, so nothing is lost when push is off. */
export default function Inbox() {
  const insets = useSafeAreaInsets();
  const notes = useLoad(getInbox);
  const list = notes.data ?? [];

  // Opening the inbox reads everything in it.
  const unread = list.some((n) => !n.read);
  useEffect(() => {
    if (unread) markNotificationsRead(null).catch(() => {});
  }, [unread]);

  const open = (n: InboxNote) => {
    if (!n.url) return;
    tap();
    router.push(n.url as Href);
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.black }}>
      <BackHeader title="Notifications" />
      <ScrollView contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: insets.bottom + 40, gap: 10 }}>
        {notes.error ? <ErrorNote message={notes.error} onRetry={notes.reload} /> : null}
        {notes.loading && !list.length ? <Loading /> : null}
        {!notes.loading && !notes.error && !list.length ? (
          <Empty title="Nothing new" body="Club news, Crown races and prize reminders from the last 60 days show up here." />
        ) : null}
        {list.map((n) => {
          const crown = crownKinds.includes(n.kind);
          return (
            <Pressable
              key={n.id}
              disabled={!n.url}
              onPress={() => open(n)}
              accessibilityRole={n.url ? "link" : "text"}
              accessibilityLabel={`${n.read ? "" : "New. "}${n.title ?? ""}. ${n.body ?? ""}`}
            >
              <Panel glow={!n.read} style={{ flexDirection: "row", gap: 12, alignItems: "flex-start" }}>
                <View style={{ paddingTop: 2 }}>
                  {crown ? <CrownIcon size={20} color={colors.gold} /> : <BellIcon size={20} color={n.read ? colors.grey : colors.orange} />}
                </View>
                <View style={{ flex: 1, gap: 2 }}>
                  <Txt v="h2">{n.title}</Txt>
                  {n.body ? <Txt v="small" style={{ color: colors.white }}>{n.body}</Txt> : null}
                  <Txt v="small">{when(n.created_at)}</Txt>
                </View>
              </Panel>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}
