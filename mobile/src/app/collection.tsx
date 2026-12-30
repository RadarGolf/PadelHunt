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
import { MetalCoin, QuestCoin, initialsOf, questMetal } from "@/ui/coin";
import { FilterIcon } from "@/ui/icons";
import { Button, ErrorNote, Loading, Txt, tap } from "@/ui/kit";
import { Lift, Segments } from "@/ui/Lift";
import { Ember, Pool } from "@/ui/light";
import { rise } from "@/ui/motion";
import { ShelfCoin, noWidow } from "@/ui/quest";
import { colors, fonts } from "@/theme";

type Sort = "visits" | "newest" | "name";
type Bagged = Awaited<ReturnType<typeof getCollection>>[number];

/** The light behind an open shelf. */
const LIGHT = "#F16001";
/** A drop-down's bar, or one row of three coins under it. */
type Row =
  | { key: string; id: string; name: string; count: number; peek: ReactNode[]; on: boolean }
  | { key: string; lit: boolean; tall: boolean; last: boolean; coins: ReactNode[] };

const PAD = 16;
/** Coins that show on a closed bar. */
const PEEK = 3;
const RANK = { gold: 0, silver: 1, bronze: 2 };
/** Which drop-down a quest's coin belongs in. Place quests are "hunt-city-york", "hunt-county-essex", "hunt-england". */
const kindOf = (slug: string) => (slug.startsWith("hunt-city-") ? "city" : slug.startsWith("hunt-county-") ? "county" : slug.startsWith("hunt-") ? "country" : "quest");
const threes = <T,>(list: T[]) => Array.from({ length: Math.ceil(list.length / 3) }, (_, i) => list.slice(i * 3, i * 3 + 3));

/** Every coin you've won, in drop-downs by kind (Sam, 24 Dec). */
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
  const [out, setOut] = useState<ReadonlySet<string>>(() => new Set(["country"]));
  const [open, setOpen] = useState(false);
  const [sort, setSort] = useState<Sort>("visits");

  const clubs = coll.data;
  // Finished quests, newest first, then the ones that have reached a bronze or silver step.
  const done = useMemo(() => (quests.data ?? []).filter((q) => q.completedAt || q.tier).sort((a, b) => (b.completedAt ?? "").localeCompare(a.completedAt ?? "")), [quests.data]);
  const area = slots.data?.area;
  const next = slots.data?.clubs;

  const rows = useMemo(() => {
    const list: Row[] = [];
    const shelf = (id: string, name: string, coins: ReactNode[], peek: ReactNode[]) => {
      if (!coins.length) return;
      const on = out.has(id);
      list.push({ key: id, id, name, count: coins.length, peek, on });
      if (!on) return;
      const lines = threes(coins);
      lines.forEach((l, i) => list.push({ key: `${id}${i}`, lit: i === 0, tall: lines.length > 1, last: i === lines.length - 1, coins: l }));
    };
    for (const [kind, name] of [["country", "Countries"], ["county", "Counties"], ["city", "Cities"], ["quest", "Quests"]] as const) {
      const mine = done.filter((q) => kindOf(q.slug) === kind);
      shelf(kind, name, mine.map((q) => <ShelfCoin key={q.id} q={q} size={size} name={kind === "quest" ? undefined : q.title.replace(/^Conquer /, "")} />), mine.slice(0, PEEK).map((q) => <QuestCoin key={q.id} slug={q.slug} metal={questMetal(q)} size={38} label="✓" />));
    }
    const by: Record<Sort, (a: Bagged, b: Bagged) => number> = {
      visits: (a, b) => b.visits - a.visits || a.name.localeCompare(b.name),
      newest: (a, b) => (b.first ?? "").localeCompare(a.first ?? ""),
      name: (a, b) => a.name.localeCompare(b.name),
    };
    const metal = (c: Bagged) => c.tier ?? "bronze";
    const bagged = [...(clubs ?? [])].sort((a, b) => RANK[metal(a)] - RANK[metal(b)] || by[sort](a, b));
    shelf("club", "Clubs", bagged.map((c) => <ClubCoin key={c.clubId} c={c} tier={metal(c)} size={size} />), bagged.slice(0, PEEK).map((c) => <MetalCoin key={c.clubId} size={38} tier={metal(c)} initials={initialsOf(c.name)} club={c.slug} />));
    shelf(
      "next",
      area ? `Next in ${area}` : "Next near you",
      (next ?? []).map((c) => (
        <Coin key={c.id} label={`${c.name}, not bagged yet`} name={c.name} sub="Not bagged" onPress={() => router.push({ pathname: "/club/[slug]", params: { slug: c.slug } })}>
          <MetalCoin size={size} tier={null} club={c.slug} />
        </Coin>
      )),
      [],
    );
    return list;
  }, [area, clubs, done, next, out, size, sort]);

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
                    Your first Coin is waiting
                  </Txt>
                  <Txt style={s.empty}>{noWidow("Scan the stand on the desk at a club and its Coin is yours.")}</Txt>
                  <Button label="Find a club" onPress={() => openTab("/map")} style={{ alignSelf: "stretch" }} />
                </View>
              ) : null}
            </View>
          }
          renderItem={({ item: r }) =>
            "coins" in r ? (
              <View style={{ paddingBottom: r.last ? 26 : 20 }}>
                {r.lit ? <Pool colour={LIGHT} strength={0.4} width={W + 120} height={size * (r.tall ? 3.3 : 2.1)} style={{ left: -PAD - 60, top: r.tall ? 6 : -6 }} /> : null}
                <View style={{ flexDirection: "row" }}>
                  {r.coins.map((c, i) => (
                    <View key={i} style={s.cell}>
                      {c}
                    </View>
                  ))}
                </View>
              </View>
            ) : (
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ expanded: r.on }}
                accessibilityLabel={`${r.name}, ${r.count} ${r.count === 1 ? "coin" : "coins"}`}
                onPress={() => {
                  tap();
                  setOut((was) => {
                    const now = new Set(was);
                    if (!now.delete(r.id)) now.add(r.id);
                    return now;
                  });
                }}
                style={({ pressed }) => [s.bar, { marginBottom: r.on ? 18 : 10, transform: [{ scale: pressed ? 0.98 : 1 }] }]}
              >
                <Txt numberOfLines={1} style={{ flex: 1, fontFamily: fonts.bodySemi, fontSize: 19, letterSpacing: -0.3 }}>
                  {r.name}
                </Txt>
                {r.on ? null : (
                  <View style={{ flexDirection: "row" }}>
                    {r.peek.map((c, i) => (
                      <View key={i} style={i ? { marginLeft: -12 } : null}>
                        {c}
                      </View>
                    ))}
                  </View>
                )}
                <Txt style={{ fontSize: 16, color: "#E9E1DC", minWidth: 20, textAlign: "right" }}>{r.count}</Txt>
                <Txt style={{ fontSize: 20, width: 16, textAlign: "center" }}>{r.on ? "−" : "+"}</Txt>
              </Pressable>
            )
          }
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
      <Lift open={open} onClose={() => setOpen(false)} title="Your Coins" done="Done">
        <Segments label="Clubs in order of" options={[["visits", "Visits"], ["newest", "Newest"], ["name", "A to Z"]] as const} value={sort} onChange={setSort} />
      </Lift>
    </View>
  );
}

function ClubCoin({ c, tier, size }: { c: Bagged; tier: "gold" | "silver" | "bronze"; size: number }) {
  const visits = `${c.visits} ${c.visits === 1 ? "visit" : "visits"}`;
  return (
    <Coin label={`${c.name}, ${tier}, ${inWords(c.visits)} ${c.visits === 1 ? "visit" : "visits"}`} name={c.name} sub={visits} onPress={() => router.push({ pathname: "/club/[slug]/coin", params: { slug: c.slug } })}>
      <MetalCoin size={size} tier={tier} initials={initialsOf(c.name)} club={c.slug} />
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
  bar: { flexDirection: "row", alignItems: "center", gap: 12, height: 68, paddingHorizontal: 20, borderRadius: 22, backgroundColor: "#15100E", borderWidth: 1, borderColor: "rgba(255,255,255,0.07)" },
  cell: { width: "33.333%", paddingHorizontal: 3 },
  name: { fontFamily: fonts.bodySemi, fontSize: 15, lineHeight: 19, textAlign: "center", marginTop: 8 },
  empty: { fontSize: 17, lineHeight: 24, textAlign: "center", color: "#EBD9CD", marginTop: 8, marginBottom: 24, paddingHorizontal: 20 },
});
