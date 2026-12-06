import { router } from "expo-router";
import { FlatList, Pressable, View } from "react-native";
import Animated, { FadeInDown } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { getCollection, useLoad } from "@/lib/data";
import { MetalCoin, initialsOf } from "@/ui/coin";
import { BackHeader } from "@/ui/Header";
import { Button, Empty, ErrorNote, Kicker, Loading, Txt } from "@/ui/kit";
import { colors, tierColor } from "@/theme";

export default function Collection() {
  const insets = useSafeAreaInsets();
  const coll = useLoad(getCollection);
  const list = coll.data ?? [];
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
        ListEmptyComponent={
          coll.loading ? undefined : (
            <Empty title="No coins yet" body="Scan the QR stand at a partner club to bag your first one.">
              <Button label="Find a club" onPress={() => router.replace("/map")} style={{ alignSelf: "stretch", marginTop: 8 }} />
            </Empty>
          )
        }
        renderItem={({ item, index }) => (
          <Animated.View entering={FadeInDown.delay(Math.min(index, 12) * 30)} style={{ flex: 1 / 3 }}>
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
