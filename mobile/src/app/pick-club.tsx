import { router, useLocalSearchParams } from "expo-router";
import { useMemo, useState } from "react";
import { FlatList, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useUserId } from "@/lib/auth";
import { getCollection, useLoad, type Pin } from "@/lib/data";
import { clubPins, useNear, whereLine } from "@/lib/near";
import { clubsInPlace, searchClubs, searchPlaces, type PlaceRow } from "@/lib/places";
import { getCrew, getCrewClubs, getForecasts } from "@/lib/plan";
import { forecastLine, forecastScore, type Forecast } from "@/lib/plan-words";
import UK_PLACES from "@/lib/uk-places.json";
import { noteSuggested } from "@/lib/usage";
import { inWords } from "@/lib/visit";
import { metres } from "@/lib/where";
import { colors } from "@/theme";
import { GlassButton } from "@/ui/club";
import { ChevronLeft } from "@/ui/icons";
import { Chip, ErrorNote, Loading, Txt } from "@/ui/kit";
import { Ember } from "@/ui/light";
import { ClubRow, ForecastCoin, SearchBox, SOFT } from "@/ui/plan";
import { noWidow } from "@/ui/quest";

/** Pages other than Plan a game that need a club picking, and get it back as `club`. */
type Back = "/crew-score" | "/challenge" | "/fixture/[id]";
type By = "quests" | "near" | "crew";
type Row = { p: Pin; why: string | null; f?: Forecast };

/** Where to play: the clubs that do most for your quests first, then the nearest, then what your crew still needs. */
export default function PickClub() {
  const { game, to, id } = useLocalSearchParams<{ game?: string; to?: Back; id?: string }>();
  const insets = useSafeAreaInsets();
  const uid = useUserId();
  const near = useNear();
  const at = near.at;
  const [by, setBy] = useState<By>("quests");
  const [q, setQ] = useState("");
  const pins = useLoad(clubPins);
  const mine = useLoad(() => (uid ? getCollection().catch(() => []) : Promise.resolve([])), [uid]);
  const crew = useLoad(() => (uid ? getCrew().catch(() => null) : Promise.resolve(null)), [uid]);
  const needs = useLoad(() => (crew.data && at ? getCrewClubs(at, { rows: 40 }).catch(() => []) : Promise.resolve([])), [crew.data?.id, at?.lat, at?.lng]);

  const closest = useMemo(() => {
    const all = pins.data ?? [];
    return at ? all.map((p) => ({ p, d: metres(at, p) })).sort((a, b) => a.d - b.d).map((x) => x.p) : all;
  }, [pins.data, at]);
  const asked = useMemo(() => closest.filter((p) => p.partner).slice(0, 15).map((p) => p.slug), [closest]);
  const does = useLoad(() => (uid && asked.length ? getForecasts(asked).catch(() => ({}) as Record<string, Forecast>) : Promise.resolve({} as Record<string, Forecast>)), [uid, asked.join()]);

  const rows = useMemo((): Row[] => {
    const all = pins.data ?? [];
    const have = new Set((mine.data ?? []).map((c) => c.slug));
    const need = new Map((needs.data ?? []).map((c) => [c.slug, c.need]));
    const size = crew.data?.members.length ?? 0;
    const why = (p: Pin): Row => {
      const f = does.data?.[p.slug];
      const crewSays = need.get(p.slug);
      const x = forecastLine(f);
      const text =
        by === "crew" && !q && crewSays
          ? crewSays >= size
            ? "New for all of your crew"
            : `New for ${inWords(crewSays)} of your crew`
          : x?.quest
            ? x.title
            : have.has(p.slug)
              ? "You’ve bagged this one"
              : x
                ? x.title
                : p.partner
                  ? "A new club for you"
                  : "No coin here yet";
      return { p, why: text, f };
    };
    if (q.trim().length > 1) {
      const place = searchPlaces(q, UK_PLACES as PlaceRow[], 1)[0];
      const found = [...searchClubs(q, all, 20), ...(place ? clubsInPlace(place, all).results.map((r) => r.club) : [])];
      return [...new Map(found.map((p) => [p.id, p])).values()].slice(0, 40).map(why);
    }
    if (by === "crew") return closest.filter((p) => need.get(p.slug)).sort((a, b) => need.get(b.slug)! - need.get(a.slug)!).slice(0, 40).map(why);
    if (by === "near") return closest.slice(0, 40).map(why);
    const best = closest.filter((p) => p.partner).slice(0, 15).map(why);
    // Sorting keeps the nearest first among clubs that do as much as each other.
    return best.sort((a, b) => forecastScore(b.f) - forecastScore(a.f));
  }, [pins.data, mine.data, needs.data, crew.data, does.data, closest, by, q]);

  const pick = (p: Pin) => {
    if (by !== "near" && !q) noteSuggested(p.slug, "plan");
    if (to === "/fixture/[id]" && id) return router.dismissTo({ pathname: to, params: { id, club: p.slug } });
    if (to === "/crew-score" || to === "/challenge") return router.dismissTo({ pathname: to, params: { club: p.slug } });
    router.dismissTo({ pathname: "/plan", params: game ? { club: p.slug, game } : { club: p.slug } });
  };
  const waiting = pins.loading || (by === "quests" && !q && does.loading && !does.data);

  return (
    <View style={{ flex: 1, backgroundColor: colors.black }}>
      <Ember shift={110} />
      <FlatList
        data={waiting ? [] : rows}
        keyExtractor={(r) => r.p.slug}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingTop: insets.top + 10, paddingHorizontal: 16, paddingBottom: insets.bottom + 30, gap: 10 }}
        ListHeaderComponent={
          <View style={{ gap: 14, marginBottom: 6 }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
              <GlassButton label="Back" onPress={() => (router.canGoBack() ? router.back() : router.replace("/plan"))}>
                <ChevronLeft color={colors.white} size={23} />
              </GlassButton>
              <Txt v="display" style={{ flex: 1, fontSize: 28, lineHeight: 33 }} accessibilityRole="header">
                Pick a club
              </Txt>
            </View>
            <SearchBox value={q} onChange={setQ} label="Search clubs, towns or cities" />
            {q.trim().length > 1 ? null : (
              <View style={{ flexDirection: "row", gap: 8 }}>
                <Chip label="Best for quests" active={by === "quests"} onPress={() => setBy("quests")} />
                <Chip label="Nearest" active={by === "near"} onPress={() => setBy("near")} />
                {crew.data ? <Chip label="Crew needs" active={by === "crew"} onPress={() => setBy("crew")} /> : null}
              </View>
            )}
          </View>
        }
        renderItem={({ item: { p, why, f } }) => (
          <ClubRow name={p.name} photo={p.photos[0]?.uri ?? null} line={whereLine(p, near)} why={why} right={forecastLine(f)?.quest ? <ForecastCoin f={f} size={48} /> : null} onPress={() => pick(p)} hint="Picks this club" />
        )}
        ListEmptyComponent={
          pins.error ? (
            <ErrorNote message={pins.error} onRetry={pins.reload} />
          ) : waiting ? (
            <Loading />
          ) : (
            <Txt style={{ color: SOFT, textAlign: "center", marginTop: 20 }}>{noWidow(q ? "No clubs by that name. Try the nearest town." : "Your crew has been to every club around here.")}</Txt>
          )
        }
      />
    </View>
  );
}
