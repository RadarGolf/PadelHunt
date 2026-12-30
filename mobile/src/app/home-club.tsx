import { router } from "expo-router";
import { useMemo, useState } from "react";
import { FlatList, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useUserId } from "@/lib/auth";
import { getCollection, saveHomeClub, useLoad, type Pin } from "@/lib/data";
import { clubPins, useNear, whereLine } from "@/lib/near";
import { clubsInPlace, searchClubs, searchPlaces, type PlaceRow } from "@/lib/places";
import UK_PLACES from "@/lib/uk-places.json";
import { metres } from "@/lib/where";
import { colors } from "@/theme";
import { BackButton, PinnedBar } from "@/ui/club";
import { Button, ErrorNote, Loading, Txt, tap } from "@/ui/kit";
import { Ember } from "@/ui/light";
import { ClubRow, SearchBox, SOFT } from "@/ui/plan";
import { noWidow } from "@/ui/quest";

/** The club you play at most. Five quests are about it, so it can only change once a month. */
export default function HomeClub() {
  const insets = useSafeAreaInsets();
  const uid = useUserId();
  const near = useNear();
  const pins = useLoad(clubPins);
  const mine = useLoad(() => (uid ? getCollection().catch(() => []) : Promise.resolve([])), [uid]);
  const [q, setQ] = useState("");
  const [tapped, setTapped] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [wrong, setWrong] = useState<string | null>(null);
  const now = near.homeClub?.id ?? null;
  const at = near.at;
  // One line on the narrowest phones too.
  const title = Math.min(34, (useWindowDimensions().width - 32) / 11);

  const visits = useMemo(() => new Map((mine.data ?? []).map((c) => [c.slug, c.visits])), [mine.data]);
  const rows = useMemo(() => {
    const all = pins.data ?? [];
    if (q.trim().length > 1) {
      const place = searchPlaces(q, UK_PLACES as PlaceRow[], 1)[0];
      return [...new Map([...searchClubs(q, all, 20), ...(place ? clubsInPlace(place, all).results.map((r) => r.club) : [])].map((p) => [p.id, p])).values()].slice(0, 40);
    }
    // The one it is now, then where they've been most, then what's closest.
    return all
      .map((p) => ({ p, v: p.id === now ? Infinity : (visits.get(p.slug) ?? 0), d: at ? metres(at, p) : 0 }))
      .sort((a, b) => (a.v === b.v ? a.d - b.d : b.v - a.v))
      .slice(0, 30)
      .map((x) => x.p);
  }, [pins.data, q, visits, at, now]);
  // The club they go to most is picked already, so most people only press the button.
  const best = rows[0] && (visits.get(rows[0].slug) ?? 0) > 0 ? rows[0].id : null;
  const picked = tapped ?? now ?? best;

  const line = (p: Pin) => {
    const v = visits.get(p.slug);
    return v ? [p.town, `${v} ${v === 1 ? "visit" : "visits"}`].filter(Boolean).join(", ") : whereLine(p, near);
  };
  const back = () => (router.canGoBack() ? router.back() : router.replace("/settings"));
  const save = async () => {
    if (!uid) return router.push("/sign-in");
    if (!picked) return;
    if (picked === now) return back();
    setBusy(true);
    const problem = await saveHomeClub(uid, picked);
    setBusy(false);
    if (problem) return setWrong(problem);
    tap("success");
    back();
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.black }}>
      <Ember shift={110} />
      <FlatList
        data={rows}
        keyExtractor={(p) => p.slug}
        keyboardShouldPersistTaps="handled"
        accessibilityRole="radiogroup"
        contentContainerStyle={{ paddingTop: insets.top + 76, paddingHorizontal: 16, paddingBottom: insets.bottom + 130, gap: 10 }}
        ListHeaderComponent={
          <View style={{ marginBottom: 10 }}>
            <Txt v="display" style={{ fontSize: title, lineHeight: title * 1.12 }} numberOfLines={1} adjustsFontSizeToFit accessibilityRole="header">
              Where do you play most?
            </Txt>
            <Txt style={{ color: SOFT, marginTop: 7, marginBottom: 20 }}>Your home club opens five extra Quests.</Txt>
            <SearchBox value={q} onChange={setQ} label="Search for your club" />
          </View>
        }
        renderItem={({ item: p }) => (
          <ClubRow
            name={p.name}
            slug={p.slug}
            photo={p.photos[0]?.uri ?? null}
            line={line(p)}
            picked={p.id === picked}
            onPress={() => {
              setTapped(p.id);
              setWrong(null);
            }}
          />
        )}
        ListEmptyComponent={pins.error ? <ErrorNote message={pins.error} onRetry={pins.reload} /> : pins.loading ? <Loading /> : <Txt style={{ color: SOFT, textAlign: "center", marginTop: 20 }}>{noWidow("No clubs by that name. Try the nearest town.")}</Txt>}
      />
      <PinnedBar>
        <View style={{ flex: 1, gap: 10 }}>
          {wrong ? (
            <Txt accessibilityRole="alert" style={{ textAlign: "center" }}>
              {noWidow(wrong)}
            </Txt>
          ) : null}
          <Button label={picked && picked === now ? "Keep it as my home club" : "Make it my home club"} disabled={!picked} busy={busy} onPress={save} style={{ borderRadius: 28 }} />
        </View>
      </PinnedBar>
      <BackButton onPress={back} />
    </View>
  );
}
