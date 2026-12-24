import { router } from "expo-router";
import { useMemo, useState, type ReactNode } from "react";
import { FlatList, Pressable, StyleSheet, useWindowDimensions, View } from "react-native";
import Animated from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAuth } from "@/lib/auth";
import { getCollection, getQuests, getTownSlots, useLoad, type Quest } from "@/lib/data";
import { inWords } from "@/lib/visit";
import { openTab } from "@/lib/nav";
import { BackButton, GlassButton } from "@/ui/club";
import { useTopRoom } from "@/ui/club-page";
import { MetalCoin, initialsOf } from "@/ui/coin";
import { FilterIcon } from "@/ui/icons";
import { Button, ErrorNote, Loading, Txt, tap } from "@/ui/kit";
import { Lift, Segments } from "@/ui/Lift";
import { Ember, Pool } from "@/ui/light";
import { rise } from "@/ui/motion";
import { ShelfCoin, noWidow } from "@/ui/quest";
import { colors, fonts } from "@/theme";

type Show = "all" | "quests" | "clubs";
type Sort = "visits" | "newest" | "name";
type Bagged = Awaited<ReturnType<typeof getCollection>>[number];

/** Each metal lights its own shelf; quest coins sit in the app's orange. */
const LIGHT = { quests: ["#F16001", 0.42], gold: [colors.gold, 0.4], silver: ["#C8D2DE", 0.28], bronze: ["#C86E32", 0.36] } as const;
type Lit = keyof typeof LIGHT;
type Row = { key: string; head?: string; first?: boolean; lit?: Lit; tall?: boolean; more?: number; coins: ReactNode[] };

const PAD = 16;
/** Quest coins shown before "See all". */
const FEW = 6;
const threes = <T,>(list: T[]) => Array.from({ length: Math.ceil(list.length / 3) }, (_, i) => list.slice(i * 3, i * 3 + 3));

/** Every coin you've won, on shelves lit in their own metal (Sam, 22 Dec). */
export default function Collection() {
  const insets = useSafeAreaInsets();
  const top = useTopRoom();
  const { width: W } = useWindowDimensions();
  const size = Math.min(110, (W - PAD * 2) / 3 - 22);
  const { session } = useAuth();
  const uid = session?.user.id;
  const coll = useLoad(getCollection);
  const quests = useLoad(() => (uid ? getQuests() : Promise.resolve([] as Quest[])), [uid]);
  const slots = useLoad(() => (uid ? getTownSlots(uid) : Promise.resolve({ area: null, clubs: [] })), [uid]);
  const [all, setAll] = useState(false);
  const [open, setOpen] = useState(false);
  const [show, setShow] = useState<Show>("all");
  const [sort, setSort] = useState<Sort>("visits");

  const clubs = coll.data;
  // Finished quests, newest first, then the ones that have reached a bronze or silver step.
  const done = useMemo(() => (quests.data ?? []).filter((q) => q.completedAt || q.tier).sort((a, b) => (b.completedAt ?? "").localeCompare(a.completedAt ?? "")), [quests.data]);
  const area = slots.data?.area;
  const next = slots.data?.clubs;

  const rows = useMemo(() => {
    const out: Row[] = [];
    const shelf = (key: string, head: string, coins: ReactNode[], lit?: Lit, more?: number) =>
      threes(coins).forEach((r, i) => out.push({ key: `${key}${i}`, coins: r, ...(i ? null : { head, lit, more, first: true, tall: coins.length > 3 }) }));
    if (show !== "clubs") {
      const some = all || show === "quests" ? done : done.slice(0, FEW);
      shelf("q", "Quest coins", some.map((q) => <ShelfCoin key={q.id} q={q} size={size} />), "quests", some.length < done.length ? done.length : 0);
    }
    if (show !== "quests") {
      const by: Record<Sort, (a: Bagged, b: Bagged) => number> = {
        visits: (a, b) => b.visits - a.visits || a.name.localeCompare(b.name),
        newest: (a, b) => (b.first ?? "").localeCompare(a.first ?? ""),
        name: (a, b) => a.name.localeCompare(b.name),
      };
      const list = [...(clubs ?? [])].sort(by[sort]);
      for (const [tier, label] of [["gold", "Gold"], ["silver", "Silver"], ["bronze", "Bronze"]] as const)
        shelf(tier, label, list.filter((c) => (c.tier ?? "bronze") === tier).map((c) => <ClubCoin key={c.clubId} c={c} tier={tier} size={size} />), tier);
      if (show === "all")
        shelf(
          "n",
          area ? `Next in ${area}` : "Next near you",
          (next ?? []).map((c) => (
            <Coin key={c.id} label={`${c.name}, not bagged yet`} name={c.name} sub="Not bagged" onPress={() => router.push({ pathname: "/club/[slug]", params: { slug: c.slug } })}>
              <MetalCoin size={size} tier={null} />
            </Coin>
          )),
        );
    }
    return out;
  }, [all, area, clubs, done, next, show, size, sort]);

  const loading = !clubs || (!quests.data && quests.loading);
  const none = !loading && !clubs?.length && !done.length;

  return (
    <View style={{ flex: 1, backgroundColor: colors.black }}>
      <Ember />
      {/* The shelves arrive together, once they're all known. */}
      <Animated.View key={loading ? "wait" : "in"} entering={rise()} style={{ flex: 1 }}>
        <FlatList
          data={loading ? [] : rows}
          keyExtractor={(r) => r.key}
          // The light behind a shelf reaches past its own row.
          removeClippedSubviews={false}
          initialNumToRender={8}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ paddingTop: top, paddingHorizontal: PAD, paddingBottom: insets.bottom + 32 }}
          ListHeaderComponent={
            <View style={{ marginBottom: 28 }}>
              <Txt v="display" accessibilityRole="header" style={s.title} numberOfLines={1} adjustsFontSizeToFit>
                Coin Collection
              </Txt>
              {coll.error ? <ErrorNote message={coll.error} onRetry={coll.reload} /> : loading ? <Loading /> : null}
              {none ? (
                <View style={{ alignItems: "center", paddingTop: 26 }}>
                  <Pool colour="#F16001" strength={0.42} width={W} height={300} style={{ left: -PAD, top: -34 }} />
                  <MetalCoin size={W * 0.42} tier={null} />
                  <Txt v="title" style={{ marginTop: 24, textAlign: "center" }}>
                    Your first coin is waiting
                  </Txt>
                  <Txt style={s.empty}>{noWidow("Scan the stand on the desk at a club and its coin is yours.")}</Txt>
                  <Button label="Find a club" onPress={() => openTab("/map")} style={{ alignSelf: "stretch" }} />
                </View>
              ) : null}
            </View>
          }
          renderItem={({ item: r, index }) => (
            <View style={{ paddingBottom: rows[index + 1]?.first === undefined ? 20 : 34 }}>
              {r.lit ? <Pool colour={LIGHT[r.lit][0]} strength={LIGHT[r.lit][1]} width={W + 120} height={size * (r.tall ? 3.3 : 2.1)} style={{ left: -PAD - 60, top: r.tall ? 6 : -6 }} /> : null}
              {r.head ? (
                <View style={s.head}>
                  <Txt accessibilityRole="header" style={{ fontFamily: fonts.bodySemi, fontSize: 19, letterSpacing: -0.3 }}>
                    {r.head}
                  </Txt>
                  {r.more ? (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`See all ${r.more} quest coins`}
                      hitSlop={{ top: 10, bottom: 10, left: 16, right: 8 }}
                      onPress={() => {
                        tap();
                        setAll(true);
                      }}
                    >
                      <Txt style={{ fontFamily: fonts.bodySemi, fontSize: 15.5, color: "#EBD9CD" }}>{`See all ${r.more}`}</Txt>
                    </Pressable>
                  ) : null}
                </View>
              ) : null}
              <View style={{ flexDirection: "row" }}>
                {r.coins.map((c, i) => (
                  <View key={i} style={s.cell}>
                    {c}
                  </View>
                ))}
              </View>
            </View>
          )}
        />
      </Animated.View>
      <BackButton onPress={() => (router.canGoBack() ? router.back() : router.replace("/me"))} />
      {none || loading ? null : (
        <View style={{ position: "absolute", right: 16, top: insets.top + 8 }}>
          <GlassButton label="Sort and filter" onPress={() => setOpen(true)}>
            <FilterIcon color={colors.white} size={21} />
          </GlassButton>
        </View>
      )}
      <Lift open={open} onClose={() => setOpen(false)} title="Your coins" done="Done">
        <Segments label="Show" options={[["all", "All"], ["quests", "Quests"], ["clubs", "Clubs"]] as const} value={show} onChange={setShow} />
        <Segments label="Clubs in order of" options={[["visits", "Visits"], ["newest", "Newest"], ["name", "A to Z"]] as const} value={sort} onChange={setSort} />
      </Lift>
    </View>
  );
}

function ClubCoin({ c, tier, size }: { c: Bagged; tier: "gold" | "silver" | "bronze"; size: number }) {
  const visits = `${c.visits} ${c.visits === 1 ? "visit" : "visits"}`;
  return (
    <Coin label={`${c.name}, ${tier}, ${inWords(c.visits)} ${c.visits === 1 ? "visit" : "visits"}`} name={c.name} sub={visits} onPress={() => router.push({ pathname: "/club/[slug]/coin", params: { slug: c.slug } })}>
      <MetalCoin size={size} tier={tier} initials={initialsOf(c.name)} />
    </Coin>
  );
}

function Coin({ label, name, sub, onPress, children }: { label: string; name: string; sub: string; onPress: () => void; children: ReactNode }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={() => {
        tap();
        onPress();
      }}
      style={({ pressed }) => ({ alignItems: "center", transform: [{ scale: pressed ? 0.96 : 1 }] })}
    >
      {children}
      <Txt numberOfLines={2} style={s.name}>
        {noWidow(name)}
      </Txt>
      <Txt style={{ fontSize: 14.5, lineHeight: 19, color: "#CBBFB8" }}>{sub}</Txt>
    </Pressable>
  );
}

const s = StyleSheet.create({
  title: { fontSize: 44, lineHeight: 50, letterSpacing: -1.8 },
  head: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginHorizontal: 4, marginBottom: 12 },
  cell: { width: "33.333%", paddingHorizontal: 3 },
  name: { fontFamily: fonts.bodySemi, fontSize: 15, lineHeight: 19, textAlign: "center", marginTop: 8 },
  empty: { fontSize: 17, lineHeight: 24, textAlign: "center", color: "#EBD9CD", marginTop: 8, marginBottom: 24, paddingHorizontal: 20 },
});
