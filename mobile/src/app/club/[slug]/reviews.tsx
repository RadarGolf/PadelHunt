import { useState } from "react";
import { FlatList, Pressable, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAuth } from "@/lib/auth";
import { dayLabel, getClubReviews, getCollection, getFigures, getReviewSummary, useLoad, type Club, type ClubReview, type Figure, type ReviewSort } from "@/lib/data";
import { openHunter } from "@/lib/hunter";
import { Face, PinnedBar, SOFT, Stars } from "@/ui/club";
import { ClubPage, useTopRoom } from "@/ui/club-page";
import { Button, Chip, Empty, ErrorNote, Loading, Txt } from "@/ui/kit";
import { noWidow } from "@/ui/quest";
import { RateLift } from "@/ui/RateLift";
import { colors, fonts } from "@/theme";

const SORTS: { key: ReviewSort; label: string }[] = [
  { key: "recent", label: "Newest" },
  { key: "highest", label: "Highest" },
  { key: "lowest", label: "Lowest" },
  { key: "replied", label: "Club replied" },
];

/** Every hunter review of one Gold club. */
export default function ReviewsScreen() {
  return (
    <ClubPage gold ember>
      {(c) => <Reviews c={c} />}
    </ClubPage>
  );
}

function Reviews({ c }: { c: Club }) {
  const insets = useSafeAreaInsets();
  const top = useTopRoom();
  const { session } = useAuth();
  const [sort, setSort] = useState<ReviewSort>("recent");
  const [rating, setRating] = useState(false);
  const summary = useLoad(() => getReviewSummary(c.id), [c.id]);
  const list = useLoad(() => getClubReviews(c.id, sort, 50), [c.id, sort]);
  const bagged = useLoad(async () => (session ? (await getCollection()).some((x) => x.slug === c.slug) : false), [c.slug, session?.user.id]);
  const handles = (list.data ?? [])
    .map((r) => r.handle)
    .filter(Boolean)
    .join(",");
  const figures = useLoad(async () => (handles ? getFigures(handles.split(",")) : new Map<string, Figure>()), [handles]);
  const sm = summary.data;

  return (
    <View style={{ flex: 1 }}>
      <FlatList
        data={list.data ?? []}
        keyExtractor={(r) => String(r.id)}
        contentContainerStyle={{ paddingHorizontal: 20, paddingTop: top, paddingBottom: insets.bottom + 130 }}
        ListHeaderComponent={
          <View>
            {sm?.count ? (
              <View
                style={{ flexDirection: "row", gap: 16, alignItems: "flex-end" }}
                accessible
                accessibilityLabel={`${Number(sm.average).toFixed(1)} from ${sm.count} hunter reviews`}
              >
                <Txt style={{ fontFamily: fonts.display, fontSize: 88, lineHeight: 88, letterSpacing: -5 }}>{Number(sm.average).toFixed(1)}</Txt>
                <View style={{ paddingBottom: 12, gap: 6 }}>
                  <Stars n={sm.average ?? 0} size={20} />
                  <Txt style={{ fontSize: 17, color: "#EBD9CD" }}>{`${sm.count} hunter ${sm.count === 1 ? "review" : "reviews"}`}</Txt>
                </View>
              </View>
            ) : (
              <Txt v="display" accessibilityRole="header">
                Reviews
              </Txt>
            )}
            {sm?.count ? (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                style={{ marginHorizontal: -20, marginTop: 24, marginBottom: 8 }}
                contentContainerStyle={{ paddingHorizontal: 20, gap: 6 }}
              >
                {SORTS.map((x) => (
                  <Chip key={x.key} label={x.label} active={sort === x.key} onPress={() => setSort(x.key)} />
                ))}
              </ScrollView>
            ) : null}
            {list.error ? <ErrorNote message={list.error} onRetry={list.reload} /> : null}
            {list.loading && !list.data ? <Loading /> : null}
          </View>
        }
        ListEmptyComponent={
          list.loading || list.error ? undefined : sort === "replied" ? (
            <Empty title="No replies yet" body={`${c.name} hasn't answered a review so far.`} />
          ) : (
            <Empty title="Nobody has rated it yet" body={bagged.data ? "You've played here, so you could be the first." : "Bag this club, then be the first to rate it."} />
          )
        }
        renderItem={({ item }) => <Review rv={item} club={c.name} head={item.handle ? figures.data?.get(item.handle)?.head : null} />}
      />
      {bagged.data ? (
        <PinnedBar>
          <Button style={{ flex: 1, borderRadius: 28 }} label="Rate this club" onPress={() => setRating(true)} />
        </PinnedBar>
      ) : null}
      <RateLift
        clubId={c.id}
        slug={c.slug}
        club={c.name}
        open={rating}
        onClose={() => setRating(false)}
        onPosted={() => {
          summary.reload();
          list.reload();
        }}
      />
    </View>
  );
}

function Review({ rv, club, head }: { rv: ClubReview; club: string; head?: string | null }) {
  const who = rv.handle ?? rv.author ?? "A hunter";
  return (
    <View style={{ paddingTop: 20, paddingBottom: 14 }}>
      <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 12 }}>
        <Pressable
          disabled={!rv.handle}
          onPress={() => openHunter(rv.handle)}
          accessibilityRole={rv.handle ? "button" : undefined}
          accessibilityLabel={`${who}, ${rv.overall} of 5 stars`}
          style={{ flex: 1, flexDirection: "row", alignItems: "center", gap: 12 }}
        >
          <Face handle={who} head={head} ground="#5A2410" />
          <View style={{ gap: 4, flex: 1 }}>
            <Txt style={{ fontFamily: fonts.bodySemi, fontSize: 17 }} numberOfLines={1}>
              {who}
            </Txt>
            <Stars n={rv.overall} size={14} />
          </View>
        </Pressable>
        <Txt style={{ fontSize: 15, color: "#CBBFB8", marginTop: 2 }}>{dayLabel(rv.createdAt.slice(0, 10))}</Txt>
      </View>
      {rv.body ? <Txt style={{ fontSize: 18, lineHeight: 26, marginTop: 12 }}>{noWidow(rv.body)}</Txt> : null}
      {rv.reply ? (
        <View style={{ marginTop: 12, paddingVertical: 14, paddingHorizontal: 16, borderRadius: 20, backgroundColor: colors.panel2 }}>
          <Txt style={{ fontFamily: fonts.bodySemi }}>{`${club} replied`}</Txt>
          <Txt style={{ lineHeight: 23, color: SOFT, marginTop: 2 }}>{noWidow(rv.reply)}</Txt>
        </View>
      ) : null}
    </View>
  );
}
