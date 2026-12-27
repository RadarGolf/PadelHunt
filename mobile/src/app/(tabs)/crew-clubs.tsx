import { router } from "expo-router";
import { useMemo, useState } from "react";
import { Image, Pressable, ScrollView, StyleSheet, View } from "react-native";
import Animated from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useUserId } from "@/lib/auth";
import { useLoad } from "@/lib/data";
import { clubPins, useNear } from "@/lib/near";
import { getCrew, getCrewClubs, type Crew, type CrewClub } from "@/lib/plan";
import { noteSuggested } from "@/lib/usage";
import { inWords } from "@/lib/visit";
import { miles } from "@/lib/where";
import { colors, fonts, TAB_SPACE } from "@/theme";
import { Face, GlassButton } from "@/ui/club";
import { initialsOf, MetalCoin } from "@/ui/coin";
import { ChevronLeft } from "@/ui/icons";
import { Chip, ErrorNote, Loading, Txt, tap } from "@/ui/kit";
import { Ember, Ribbed } from "@/ui/light";
import { cascade, rise } from "@/ui/motion";
import { PhotoCard, RowButton, SAND, SOFT } from "@/ui/plan";
import { noWidow } from "@/ui/quest";

const openClub = (slug: string) => {
  noteSuggested(slug, "crew");
  router.push({ pathname: "/club/[slug]", params: { slug } });
};

/** Which clubs the crew has, who has been to each, and the best ones to go to next. */
export default function CrewClubsScreen() {
  const insets = useSafeAreaInsets();
  const uid = useUserId();
  const near = useNear();
  const at = near.at;
  const [tab, setTab] = useState<"next" | "all">("next");
  const crew = useLoad(() => (uid ? getCrew() : Promise.resolve(null)), [uid]);
  const here = [crew.data?.id, at && Math.round(at.lat * 20), at && Math.round(at.lng * 20)];
  const next = useLoad(() => (crew.data && at ? getCrewClubs(at, { rows: 20 }) : Promise.resolve(null)), here);
  // Every club they have, however far away, so this one works with no location too.
  const all = useLoad(() => (crew.data ? getCrewClubs(at ?? { lat: 53.5, lng: -1.5 }, { rows: 300, bagged: true }) : Promise.resolve(null)), here);
  const pins = useLoad(clubPins);
  const photos = useMemo(() => new Map((pins.data ?? []).map((p) => [p.slug, p.photos[0]?.uri ?? null])), [pins.data]);
  const c = crew.data;
  const list = (tab === "next" ? next.data : all.data)?.filter((x) => tab === "all" || x.need > 0) ?? null;
  const top = tab === "next" ? list?.[0] : undefined;
  const rows = top ? list!.slice(1) : (list ?? []);
  const wait = tab === "next" ? next : all;

  return (
    <View style={{ flex: 1, backgroundColor: colors.black }}>
      <Ember shift={110} />
      <ScrollView contentContainerStyle={{ paddingTop: insets.top + 10, paddingHorizontal: 16, paddingBottom: TAB_SPACE + insets.bottom + 24 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
          <GlassButton label="Back" onPress={() => (router.canGoBack() ? router.back() : router.navigate("/crew"))}>
            <ChevronLeft color={colors.white} size={23} />
          </GlassButton>
          <Txt v="h2" numberOfLines={1} style={{ flex: 1 }}>
            {c?.name ?? "Your crew"}
          </Txt>
        </View>
        {crew.error ? <ErrorNote message={crew.error} onRetry={crew.reload} /> : null}
        {c ? (
          <>
            <Txt v="display" style={{ marginTop: 16 }} accessibilityRole="header">
              {c.clubs === 1 ? "One club between you" : `${c.clubs} clubs between you`}
            </Txt>
            <Txt style={{ color: SOFT, marginTop: 6 }}>Pick one that helps the most of you.</Txt>
            <View style={{ flexDirection: "row", gap: 8, marginTop: 16, marginBottom: 16 }}>
              <Chip label="Best next" active={tab === "next"} onPress={() => setTab("next")} />
              <Chip label={`All ${c.clubs}`} active={tab === "all"} onPress={() => setTab("all")} />
              <Chip label="On the map" onPress={() => router.navigate({ pathname: "/map", params: { show: "crew", at: String(Date.now()) } })} />
            </View>
            {wait.error ? <ErrorNote message={wait.error} onRetry={wait.reload} /> : null}
            {top ? (
              <Animated.View entering={rise()} style={{ marginBottom: 14 }}>
                <PhotoCard photo={photos.get(top.slug) ?? null} height={172} label={`${needs(top, c)}. ${top.name}`} hint="Opens the club" onPress={() => openClub(top.slug)}>
                  <Txt style={{ fontFamily: fonts.bodySemi, fontSize: 15 }}>{needs(top, c)}</Txt>
                  <Txt v="title" style={{ fontSize: 25, lineHeight: 29, marginTop: 3, marginBottom: 4 }} numberOfLines={2}>
                    {top.name}
                  </Txt>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
                    <Txt style={{ flex: 1, fontSize: 14.5, color: SOFT }}>{[top.town, near.here ? miles(top.metres).replace(/ mi$/, " miles") : null].filter(Boolean).join(", ")}</Txt>
                    <RowButton label="Plan it" says={`Plan a game at ${top.name}`} lit onPress={() => router.push({ pathname: "/plan", params: { club: top.slug } })} />
                  </View>
                </PhotoCard>
              </Animated.View>
            ) : null}
            <View style={{ gap: 10 }}>
              {rows.map((x, i) => (
                <Animated.View key={x.slug} entering={rise(cascade(i, 60, 7))}>
                  <Row x={x} crew={c} photo={photos.get(x.slug) ?? null} />
                </Animated.View>
              ))}
            </View>
            {list && !list.length ? (
              <Txt style={{ color: SOFT, textAlign: "center", marginTop: 20 }}>
                {noWidow(tab === "all" ? "Your crew’s first club goes here." : "You’ve all been to every partner club around here.")}
              </Txt>
            ) : null}
            {tab === "next" && !at && near.ready ? <Txt style={{ color: SOFT, textAlign: "center", marginTop: 20 }}>{noWidow("Turn on location, or pick your home town in Settings, to see the clubs near you.")}</Txt> : null}
          </>
        ) : null}
        {(!c && crew.loading) || (c && !list && wait.loading) ? <Loading /> : null}
      </ScrollView>
    </View>
  );
}

/** Who a club would be new for. */
function needs(x: CrewClub, crew: Crew) {
  const n = crew.members.length;
  if (n === 1) return "New for you";
  if (x.need >= n) return n === 2 ? "New for both of you" : `New for all ${inWords(n)} of you`;
  return `${x.need} ${x.need === 1 ? "needs" : "need"} it`;
}

function Row({ x, crew, photo }: { x: CrewClub; crew: Crew; photo: string | null }) {
  const word = x.need === 0 ? "All of you" : x.need >= crew.members.length ? "New for all" : needs(x, crew);
  return (
    <Pressable
      onPress={() => {
        tap();
        openClub(x.slug);
      }}
      accessibilityRole="button"
      accessibilityLabel={`${x.name}. ${word}. ${x.been.length ? `Bagged by ${x.been.join(", ")}` : "Nobody has it yet"}`}
      style={({ pressed }) => [s.row, { transform: [{ scale: pressed ? 0.985 : 1 }] }]}
    >
      <View style={s.photo}>
        {photo ? (
          <Image source={{ uri: photo }} style={StyleSheet.absoluteFill} resizeMode="cover" alt="" />
        ) : (
          <>
            <Ribbed />
            <MetalCoin size={50} tier={x.been.length ? "bronze" : null} initials={initialsOf(x.name)} />
          </>
        )}
      </View>
      <View style={{ flex: 1, gap: 8 }}>
        <View style={{ flexDirection: "row", alignItems: "baseline", gap: 10 }}>
          <Txt style={{ flex: 1, fontFamily: fonts.bodySemi, fontSize: 16.5 }} numberOfLines={1}>
            {x.name}
          </Txt>
          <Txt style={{ fontSize: 14, color: SAND }}>{word}</Txt>
        </View>
        <View style={{ flexDirection: "row", gap: 5 }}>
          {crew.members.map((m) => (
            <Face key={m.handle} handle={m.handle} head={m.head} size={28} ground="#7A3216" style={x.been.includes(m.handle) ? undefined : { opacity: 0.24 }} />
          ))}
        </View>
      </View>
    </Pressable>
  );
}

const s = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 14, minHeight: 92, padding: 10, paddingRight: 14, borderRadius: 26, backgroundColor: colors.card },
  photo: { width: 72, height: 72, borderRadius: 18, overflow: "hidden", alignItems: "center", justifyContent: "center", backgroundColor: colors.panel2 },
});
