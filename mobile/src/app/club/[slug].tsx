import { router, useLocalSearchParams } from "expo-router";
import { Image, Linking, Platform, ScrollView, Share, View } from "react-native";
import Animated from "react-native-reanimated";
import { rise } from "@/ui/motion";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAuth } from "@/lib/auth";
import { env } from "@/lib/env";
import { useState } from "react";
import { boostNow, getBoosts, getClub, getClubReviews, getClubWants, getCollection, getCrownBoard, useLoad, type ClubWants } from "@/lib/data";
import { WantClub } from "@/ui/WantClub";
import { CrownCard } from "@/ui/boards";
import { PerkPass } from "@/ui/PerkPass";
import { MetalCoin, initialsOf } from "@/ui/coin";
import { Glow } from "@/ui/fx";
import { ClubVideo } from "@/ui/ClubVideo";
import { BackHeader } from "@/ui/Header";
import { Button, ErrorNote, Kicker, Loading, Panel, Txt } from "@/ui/kit";
import { colors, fonts, tierColor } from "@/theme";

/** The club Gold plan colour (not the gold a player bags). */
const GOLD = "#F2C14E";

/** The club Gold plan colour (not the gold a player bags). */
const GOLD = "#F2C14E";

export default function ClubScreen() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const insets = useSafeAreaInsets();
  const { session } = useAuth();
  const club = useLoad(() => getClub(slug), [slug]);
  const mine = useLoad(async () => (session ? (await getCollection()).find((c) => c.slug === slug) ?? null : null), [slug, session?.user.id]);
  const crown = useLoad(() => getCrownBoard(slug, 5), [slug, session?.user.id]);
  const wantsLoad = useLoad(() => getClubWants(slug), [slug, session?.user.id]);
  const boosts = useLoad(getBoosts, []);
  const reviews = useLoad(async () => (club.data?.plan === "gold" ? getClubReviews(club.data.id) : []), [club.data?.id, club.data?.plan]);
  // The tally after the player taps, so it updates without waiting for a reload.
  const [wantsTap, setWantsTap] = useState<{ key: string; value: ClubWants } | null>(null);
  const wantsKey = `${slug}:${session?.user.id ?? ""}`;
  const wants = wantsTap?.key === wantsKey ? wantsTap.value : wantsLoad.data;
  const c = club.data;
  const boost = boostNow(boosts.data, slug);
  const visit = mine.data;
  const partner = c?.partner_status === "active";
  const courts = (c?.indoor_courts ?? 0) + (c?.outdoor_courts ?? 0);
  const facilities = (c?.club_facilities ?? [])
    .map((f) => (f as unknown as { facilities: { label: string } | null }).facilities?.label)
    .filter(Boolean) as string[];

  return (
    <View style={{ flex: 1, backgroundColor: colors.black }}>
      <BackHeader />
      {club.error ? <View style={{ padding: 16 }}><ErrorNote message={club.error} onRetry={club.reload} /></View> : null}
      {!c && club.loading ? <Loading /> : null}
      {!c && !club.loading && !club.error ? <Txt style={{ padding: 20 }}>We couldn&apos;t find that club.</Txt> : null}
      {c ? (
        <ScrollView contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: insets.bottom + 30, gap: 14 }}>
          <View style={{ flexDirection: "row", gap: 16, alignItems: "center" }}>
            <View>
              <Glow size={160} opacity={visit ? 0.4 : 0} style={{ left: -40, top: -40 }} />
              <MetalCoin size={84} tier={visit?.tier ?? null} initials={initialsOf(c.name)} />
              {c.logoUri ? (
                <Image
                  source={{ uri: c.logoUri }}
                  accessibilityLabel={`${c.name} logo`}
                  style={{
                    position: "absolute",
                    right: -6,
                    bottom: -6,
                    width: 38,
                    height: 38,
                    borderRadius: 11,
                    backgroundColor: colors.black,
                    borderWidth: 2,
                    borderColor: c.plan === "gold" ? GOLD : colors.greyDark,
                  }}
                  resizeMode="contain"
                />
              ) : null}
            </View>
            <View style={{ flex: 1, gap: 4 }}>
              <Kicker style={{ color: c.plan === "gold" ? GOLD : partner ? colors.orange : colors.grey }}>
                {c.plan === "gold" ? "Gold club" : partner ? "Partner club" : "Not a partner yet"}
              </Kicker>
              <Txt v="title">{c.name}</Txt>
              <Txt v="small">
                {[c.town, courts ? `${courts} courts` : null, c.pin?.player_score ? `★ ${Number(c.pin.player_score).toFixed(1)} (${c.pin.review_count})` : null, c.chappers_rating ? `Chappers ${c.chappers_rating}` : null]
                  .filter(Boolean)
                  .join(" · ")}
              </Txt>
            </View>
          </View>

          {c.photos.length ? (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              decelerationRate="fast"
              snapToInterval={292}
              style={{ marginHorizontal: -16 }}
              contentContainerStyle={{ paddingHorizontal: 16, gap: 12 }}
            >
              {c.photos.map((p, i) => (
                <Image
                  key={p.uri}
                  source={{ uri: p.uri }}
                  accessibilityLabel={`${c.name}, photo ${i + 1} of ${c.photos.length}`}
                  style={{ width: 280, height: 210, borderRadius: 14, backgroundColor: colors.greyDark }}
                  resizeMode="cover"
                />
              ))}
            </ScrollView>
          ) : null}

          {c.videoUri ? <ClubVideo uri={c.videoUri} name={c.name} /> : null}

<<<<<<< HEAD
          {boost ? (
            <Panel glow style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
              <Txt style={{ fontFamily: fonts.display, fontSize: 28, color: colors.orange }}>{boost.multiplier}x</Txt>
              <View style={{ flex: 1 }}>
                <Txt v="h2">Double XP week</Txt>
                <Txt v="small">
                  Scans here pay {boost.multiplier}x XP until{" "}
                  {new Date(boost.endsAt).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "short" })}.
                </Txt>
              </View>
            </Panel>
          ) : null}

=======
>>>>>>> origin/main
          {c.description ? <Txt style={{ color: colors.white }}>{c.description}</Txt> : null}

          <View style={{ flexDirection: "row", gap: 10 }}>
            <Button
              label="Directions"
              kind={partner ? "primary" : "secondary"}
              style={{ flex: 1 }}
              onPress={() => {
                const ll = c.pin?.lat != null ? `${c.pin.lat},${c.pin.lng}` : encodeURIComponent(`${c.name} ${c.postcode ?? c.town ?? ""}`);
                Linking.openURL(Platform.OS === "ios" ? `maps://?daddr=${ll}` : `https://www.google.com/maps/dir/?api=1&destination=${ll}`).catch(() => {});
              }}
            />
            {c.booking_url ? <Button kind="secondary" label="Book" onPress={() => Linking.openURL(c.booking_url!).catch(() => {})} /> : null}
            <Button kind="secondary" label="Share" onPress={() => Share.share({ message: `${c.name} on PadelHunt: ${env.siteUrl}/clubs/${c.slug}` }).catch(() => {})} />
          </View>

          {!visit && !partner && wants?.open ? (
            <Animated.View key="wants" entering={rise(60)}>
              <WantClub slug={c.slug} wants={wants} signedIn={!!session} onChange={(value) => setWantsTap({ key: wantsKey, value })} />
            </Animated.View>
          ) : !visit && !partner && wantsLoad.loading ? null : (
          <Animated.View key="visits" entering={rise(60)}>
            <Panel glow={!!visit} style={{ gap: 8 }}>
              <Kicker>Your visits</Kicker>
              {visit ? (
                <>
                  <Txt v="h2" style={{ color: tierColor(visit.tier) }}>{(visit.tier ?? "bagged").toUpperCase()} · {visit.visits} {visit.visits === 1 ? "visit" : "visits"}</Txt>
                  <Txt v="small">Keep coming back to turn your coin silver, then gold.</Txt>
                </>
              ) : partner ? (
                <>
                  <Txt>Bag it with a scan here. Bronze on your first visit, then silver and gold as you come back.</Txt>
                  <Button label="Scan at this club" onPress={() => router.push("/scan")} />
                </>
              ) : (
                <Txt v="small">This club isn&apos;t collectable yet. Ask them to join PadelHunt and put up a QR stand.</Txt>
              )}
            </Panel>
          </Animated.View>
          )}

          {/* The Club Crown leaderboard is a Gold feature. */}
          {partner && c.plan === "gold" && crown.data ? (
            <Animated.View entering={rise(120)}>
              <CrownCard board={crown.data} />
            </Animated.View>
          ) : null}

          {/* Ratings and reviews are a Gold feature. */}
          {c.plan === "gold" ? (
            <Animated.View entering={rise(140)}>
              <Panel style={{ gap: 10 }}>
                <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "baseline" }}>
                  <Kicker>Hunter reviews</Kicker>
                  {c.pin?.player_score ? (
                    <Txt v="small">
                      ★ {Number(c.pin.player_score).toFixed(1)} · {c.pin.review_count} {c.pin.review_count === 1 ? "review" : "reviews"}
                    </Txt>
                  ) : null}
                </View>
                {(reviews.data ?? []).slice(0, 5).map((rv) => (
                  <View key={rv.id} style={{ gap: 2, borderTopWidth: 1, borderTopColor: colors.line, paddingTop: 8 }}>
                    <Txt style={{ color: colors.orange }}>
                      {"★".repeat(rv.overall)}
                      <Txt v="small"> {rv.author ?? "A hunter"}</Txt>
                    </Txt>
                    {rv.body ? <Txt v="small" style={{ color: colors.white }}>{rv.body}</Txt> : null}
                    {rv.reply ? <Txt v="small">Club: {rv.reply}</Txt> : null}
                  </View>
                ))}
                {!reviews.loading && !(reviews.data ?? []).length ? <Txt v="small">No reviews yet.</Txt> : null}
                {visit ? (
                  <Button kind="secondary" label="Rate this club" onPress={() => router.push({ pathname: "/review/[slug]", params: { slug: c.slug } })} />
                ) : (
                  <Txt v="small">Bag this club with a scan to rate it.</Txt>
                )}
              </Panel>
            </Animated.View>
          ) : null}

          {c.perk ? (
            visit ? (
              <PerkPass title={c.perk.title} details={c.perk.details} />
            ) : (
              <Panel style={{ gap: 4 }}>
                <Kicker>Club perk</Kicker>
                <Txt v="h2">{c.perk.title}</Txt>
                <Txt v="small">{c.perk.details ? `${c.perk.details} ` : ""}Unlocks when you bag this club.</Txt>
              </Panel>
            )
          ) : null}

          <Panel style={{ gap: 6 }}>
            <Kicker>The club</Kicker>
            {c.address_line || c.postcode ? <Txt>{[c.address_line, c.town, c.postcode].filter(Boolean).join(", ")}</Txt> : null}
            {c.indoor_courts != null || c.outdoor_courts != null ? (
              <Txt v="small">{c.indoor_courts ?? 0} indoor · {c.outdoor_courts ?? 0} outdoor courts</Txt>
            ) : null}
            {facilities.length ? <Txt v="small">{facilities.join(" · ")}</Txt> : null}
            {c.website_url ? <Button kind="ghost" label="Club website" onPress={() => Linking.openURL(c.website_url!).catch(() => {})} /> : null}
          </Panel>
        </ScrollView>
      ) : null}
    </View>
  );
}
