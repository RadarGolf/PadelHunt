import { router } from "expo-router";
import { useState } from "react";
import { FlatList, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAuth } from "@/lib/auth";
import { getClubReviews, getCollection, getReviewSummary, useLoad, type Club, type ReviewSort } from "@/lib/data";
import { GOLD, PinnedBar, Stars } from "@/ui/club";
import { ClubPage } from "@/ui/club-page";
import { Button, Chip, Empty, ErrorNote, Kicker, Loading, Txt } from "@/ui/kit";
import { colors, fonts } from "@/theme";

const SORTS: { key: ReviewSort; label: string }[] = [
  { key: "recent", label: "Newest" },
  { key: "highest", label: "Highest" },
  { key: "lowest", label: "Lowest" },
  { key: "replied", label: "Club replied" },
];

/** Every hunter review of one Gold club. */
export default function ReviewsScreen() {
  return <ClubPage gold>{(c) => <Reviews c={c} />}</ClubPage>;
}

function Reviews({ c }: { c: Club }) {
  const insets = useSafeAreaInsets();
  const { session } = useAuth();
  const [sort, setSort] = useState<ReviewSort>("recent");
  const summary = useLoad(() => getReviewSummary(c.id), [c.id]);
  const list = useLoad(() => getClubReviews(c.id, sort, 50), [c.id, sort]);
  const bagged = useLoad(async () => (session ? (await getCollection()).some((x) => x.slug === c.slug) : false), [c.slug, session?.user.id]);
  const sm = summary.data;

  return (
    <View style={{ flex: 1 }}>
      <FlatList
        data={list.data ?? []}
        keyExtractor={(r) => String(r.id)}
        contentContainerStyle={{ padding: 20, paddingBottom: insets.bottom + 120, gap: 12 }}
        ListHeaderComponent={
          <View style={{ gap: 16, marginBottom: 4 }}>
            <Txt accessibilityRole="header" v="title">Hunter reviews</Txt>
            {sm && sm.count ? (
              <View style={{ flexDirection: "row", gap: 18, alignItems: "center" }}>
                <View style={{ alignItems: "center" }}>
                  <Txt style={{ fontFamily: fonts.display, fontSize: 46, lineHeight: 52 }}>{Number(sm.average).toFixed(1)}</Txt>
                  <Stars n={sm.average ?? 0} />
                  <Txt v="small">{sm.count} {sm.count === 1 ? "review" : "reviews"}</Txt>
                </View>
                <View style={{ flex: 1, gap: 6 }}>
                  {sm.stars.map((n, i) => (
                    <View key={i} style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                      <Txt v="small" style={{ width: 10 }}>{5 - i}</Txt>
                      <View style={{ flex: 1, height: 6, borderRadius: 3, backgroundColor: colors.greyDark }}>
                        <View style={{ width: `${(n / sm.count) * 100}%`, height: 6, borderRadius: 3, backgroundColor: GOLD }} />
                      </View>
                      <Txt v="mono" style={{ width: 24, textAlign: "right", fontSize: 11 }}>{n}</Txt>
                    </View>
                  ))}
                  {sm.replied ? <Txt v="small">The club has replied to {sm.replied}.</Txt> : null}
                </View>
              </View>
            ) : null}
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
              {SORTS.map((x) => (
                <Chip key={x.key} label={x.label} active={sort === x.key} onPress={() => setSort(x.key)} />
              ))}
            </View>
            {list.error ? <ErrorNote message={list.error} onRetry={list.reload} /> : null}
            {list.loading && !list.data ? <Loading /> : null}
          </View>
        }
        ListEmptyComponent={
          list.loading ? undefined : (
            <Empty title="No reviews here yet" body={sort === "replied" ? "The club hasn't replied to any reviews yet." : "Bag this club with a scan, then be the first to rate it."} />
          )
        }
        renderItem={({ item: rv }) => (
          <View style={{ padding: 16, borderRadius: 20, backgroundColor: "#111", borderWidth: 1, borderColor: "#262626", gap: 8 }}>
            <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
              <Txt style={{ fontFamily: fonts.bodyBold, fontSize: 15, flex: 1 }} numberOfLines={1}>{rv.handle ?? rv.author ?? "A hunter"}</Txt>
              <Stars n={rv.overall} />
            </View>
            <Txt v="mono" style={{ fontSize: 11 }}>{new Date(rv.createdAt).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}</Txt>
            {rv.body ? <Txt style={{ fontSize: 15, lineHeight: 22 }}>{rv.body}</Txt> : null}
            {rv.reply ? (
              <View style={{ marginTop: 4, padding: 12, borderRadius: 14, backgroundColor: "rgba(242,193,78,0.08)", borderLeftWidth: 2, borderLeftColor: GOLD, gap: 4 }}>
                <Kicker style={{ color: GOLD }}>{`${c.name} replied`}</Kicker>
                <Txt style={{ fontSize: 14, lineHeight: 20 }}>{rv.reply}</Txt>
              </View>
            ) : null}
          </View>
        )}
      />
      {bagged.data ? (
        <PinnedBar>
          <Button style={{ flex: 1 }} label="Rate this club" onPress={() => router.push({ pathname: "/review/[slug]", params: { slug: c.slug } })} />
        </PinnedBar>
      ) : null}
    </View>
  );
}
