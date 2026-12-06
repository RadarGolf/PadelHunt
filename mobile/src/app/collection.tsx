import { router } from "expo-router";
import { FlatList, Pressable, View } from "react-native";
import Animated from "react-native-reanimated";
import { cascade, rise } from "@/ui/motion";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAuth } from "@/lib/auth";
import { getCollection, getTownSlots, useLoad } from "@/lib/data";
import { MetalCoin, initialsOf } from "@/ui/coin";
import { BackHeader } from "@/ui/Header";
import { Button, Empty, ErrorNote, Kicker, Loading, Txt } from "@/ui/kit";
import { colors, tierColor } from "@/theme";

export default function Collection() {
  const insets = useSafeAreaInsets();
  const { session } = useAuth();
  const coll = useLoad(getCollection);
  const slots = useLoad(() => (session ? getTownSlots(session.user.id) : Promise.resolve({ area: null, clubs: [] })), [session?.user.id]);
  const list = coll.data ?? [];
  const locked = slots.data?.clubs ?? [];
  return (
    <View style={{ flex: 1, backgroundColor: colors.black }}>
      <BackHeader title="All coins" />
      {coll.error ? <View style={{ padding: 16 }}><ErrorNote message={coll.error} onRetry={coll.reload} /></View> : null}
      {coll.loading && !list.length ? <Loading /> : null}
      <FlatList
        data={list}
        numColumns={3}
        keyExtractor={(c) => String(c.clubId)}
        contentContainerStyle={{ padding: 12, paddingBottom: insets.bottom + 24, gap: 14 }}
        columnWrapperStyle={{ gap: 10 }}
        ListHeaderComponent={list.length ? <Kicker style={{ marginBottom: 6, marginLeft: 4 }}>{list.length === 1 ? "1 club bagged" : `${list.length} clubs bagged`}</Kicker> : undefined}
        ListFooterComponent={
          locked.length ? (
            <View style={{ gap: 14, marginTop: 10 }}>
              <Kicker style={{ marginLeft: 4 }}>
                {`${locked.length} left to bag in ${slots.data?.area ?? "your town"}`}
              </Kicker>
              <View style={{ flexDirection: "row", flexWrap: "wrap", rowGap: 14 }}>
                {locked.map((c) => (
                  <Pressable
                    key={c.id}
                    accessibilityRole="button"
                    accessibilityLabel={`${c.name}, not bagged yet`}
                    onPress={() => router.push({ pathname: "/club/[slug]", params: { slug: c.slug } })}
                    style={{ width: "33.33%", alignItems: "center", gap: 6, opacity: 0.75 }}
                  >
                    <MetalCoin size={88} tier={null} initials="?" />
                    <Txt v="small" numberOfLines={2} style={{ textAlign: "center" }}>
                      {c.name}
                    </Txt>
                  </Pressable>
                ))}
              </View>
            </View>
          ) : undefined
        }
        ListEmptyComponent={
          coll.loading ? undefined : (
            <Empty title="No coins yet" body="Scan the QR stand at a partner club to bag your first one.">
              <Button label="Find a club" onPress={() => router.replace("/map")} style={{ alignSelf: "stretch", marginTop: 8 }} />
            </Empty>
          )
        }
        renderItem={({ item, index }) => (
          <Animated.View entering={rise(cascade(index, 0, 12))} style={{ flex: 1 / 3 }}>
            <Pressable accessibilityRole="button" accessibilityLabel={`${item.name}, ${item.tier ?? "bagged"}, ${item.visits} visits`} onPress={() => router.push({ pathname: "/club/[slug]", params: { slug: item.slug } })} style={{ alignItems: "center", gap: 6 }}>
              <MetalCoin size={88} tier={item.tier} initials={initialsOf(item.name)} />
              <Txt v="small" numberOfLines={2} style={{ textAlign: "center", color: colors.white }}>{item.name}</Txt>
              <Kicker style={{ color: tierColor(item.tier), fontSize: 9 }}>{`${item.tier ?? "bagged"} · ${item.visits}`}</Kicker>
            </Pressable>
          </Animated.View>
        )}
      />
    </View>
  );
}
