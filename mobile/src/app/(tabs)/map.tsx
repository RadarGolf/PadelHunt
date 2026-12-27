import { router, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { BackHandler, Keyboard, Pressable, ScrollView, StyleSheet, TextInput, View } from "react-native";
import Animated, { FadeOutDown } from "react-native-reanimated";
import { rise } from "@/ui/motion";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAuth } from "@/lib/auth";
import { boostNow, getBoosts, getCollection, getFriendsBagged, getNotifications, getPins, getRecentScans, markNotificationsRead, timeLeft, useLoad, type Pin } from "@/lib/data";
import { clubsInPlace, kmToMiles, placeHint, searchClubs, searchPlaces, type Place, type PlaceRow, type Ranked } from "@/lib/places";
import UK_PLACES from "@/lib/uk-places.json";
import { askLocation, metres, miles, sharePins, useFix } from "@/lib/where";
import { useNear } from "@/lib/near";
import { getCalendar, getCrew, getCrewClubs } from "@/lib/plan";
import { addDays, clock, daysBetween, monthTitle, weekday } from "@/lib/plan-words";
import { londonToday } from "@/lib/streak";
import { ClubMap } from "@/ui/ClubMap";
import type { PinNote, Region } from "@/ui/clubmap-types";
import { Close, ListIcon, Locate, PlaceIcon, Search } from "@/ui/icons";
import { Button, Chip, Kicker, Panel, Txt, tap } from "@/ui/kit";
import { DECK_H, MapDeck } from "@/ui/MapDeck";
import { useFirstRun } from "@/ui/FirstRun";
import { Glass } from "@/ui/light";
import { PlaceList, type Tier } from "@/ui/PlaceList";
import { setTyping, useTyping } from "@/ui/typing";
import { colors, fonts, radius, TAB_SPACE } from "@/theme";

type Filter = "all" | "partner" | "todo" | "quest" | "crew";

const NO_FRIENDS = new Map<number, number>();
const PLACES = UK_PLACES as PlaceRow[];

/** What the player searched for: a town or city, or (when no place matches) some text to match club names. */
type Hunt = { kind: "place"; place: Place } | { kind: "text"; q: string };

/** How far away a partner club can be and still get a card along the bottom: 20 miles, in metres. */
const DECK_REACH = 20 * 1609.344;

export default function MapScreen() {
  const insets = useSafeAreaInsets();
  const { session } = useAuth();
  const fix = useFix();
  const firstRun = useFirstRun();
  const pins = useLoad(async () => {
    const p = await getPins();
    sharePins(p);
    return p;
  });
  const coll = useLoad(() => (session ? getCollection() : Promise.resolve([])), [session?.user.id]);
  const collected = useMemo(() => new Set((coll.data ?? []).map((c) => c.clubId)), [coll.data]);

  // "A club you wanted has joined": shown in place of the nearest-hunt card until dismissed.
  const notes = useLoad(() => (session ? getNotifications() : Promise.resolve([])), [session?.user.id]);
  const [seen, setSeen] = useState<number[]>([]);
  const [now] = useState(() => Date.now());
  const joined =
    (notes.data ?? []).find((n) => !seen.includes(n.id) && (n.kind === "club_joined" ? !!n.club_slug : n.kind === "prize_released" || (!!n.hold_until && new Date(n.hold_until).getTime() > now))) ?? null;
  const prize = joined && joined.kind !== "club_joined" ? joined : null;
  const prizeName = prize ? `${prize.reward_title ?? "A prize"}${prize.retailer ? ` from ${prize.retailer}` : ""}` : "";
  const dismiss = (id: number) => {
    setSeen((s) => [...s, id]);
    markNotificationsRead([id]).catch(() => {});
  };

  const [filter, setFilter] = useState<Filter>("all");
  const { town, show, at } = useLocalSearchParams<{ town?: string; show?: string; at?: string }>();
  // The crew's clubs page opens the map on what the crew still needs. `at` makes each visit count as a new one.
  const [asked, setAsked] = useState<string | undefined>(undefined);
  if (show === "crew" && at !== asked) {
    setAsked(at);
    setFilter("crew");
  }
  const near = useNear();
  const spot = near.at;
  // Clubs somebody in the crew hasn't bagged. Null when there's no crew, and then there's no filter for it.
  const crewNeeds = useLoad(async () => {
    if (!session || !spot || !(await getCrew())) return null;
    return new Set((await getCrewClubs(spot, { radius: 200_000, rows: 300 })).filter((c) => c.need > 0).map((c) => c.slug));
  }, [session?.user.id, spot && Math.round(spot.lat * 4), spot && Math.round(spot.lng * 4)]);
  // Where you and your friends are playing in the next few weeks.
  const today = londonToday();
  const games = useLoad(() => (session ? getCalendar(today, addDays(today, 28)).then((c) => c.games).catch(() => []) : Promise.resolve([])), [session?.user.id, today]);
  const [q, setQ] = useState("");
  const [selected, setSelected] = useState<Pin | null>(null);
  /** The pin the cards along the bottom are gathered around, once one has been tapped. */
  const [anchor, setAnchor] = useState<Pin | null>(null);
  const [focus, setFocus] = useState<Region | null>(null);

  const all = useMemo(() => pins.data ?? [], [pins.data]);
  const filtered = useMemo(
    () =>
      all.filter((p) =>
        filter === "partner" ? p.partner : filter === "todo" ? p.partner && !collected.has(p.id) : filter === "quest" ? p.inQuest : filter === "crew" ? !!crewNeeds.data?.has(p.slug) : true,
      ),
    [all, filter, collected, crewNeeds.data],
  );
  const pinNotes = useMemo(() => {
    const ids = new Map(all.map((p) => [p.slug, p.id]));
    const out = new Map<number, PinNote>();
    // Soonest first, and your own game wins over a friend's at the same club.
    for (const g of [...(games.data ?? [])].sort((a, b) => Number(b.myStatus === "in") - Number(a.myStatus === "in") || a.day.localeCompare(b.day))) {
      const id = ids.get(g.club.slug);
      if (!id || out.has(id)) continue;
      if (g.myStatus === "in" && g.startsAt) out.set(id, { kind: "game", day: daysBetween(today, g.day) < 7 ? weekday(g.day, "short") : `${Number(g.day.slice(8))} ${monthTitle(g.day.slice(0, 7), g.day).slice(0, 3)}`, time: clock(g.startsAt) });
      else if (!g.isHost) out.set(id, { kind: "friend", handle: g.host.handle, head: g.host.head });
    }
    return out;
  }, [all, games.data, today]);

  // Search: towns and cities first (each opens a list of every club there), then clubs by name.
  const [hunt, setHunt] = useState<Hunt | null>(null);
  const [view, setView] = useState<"list" | "map">("list");
  const scans = useLoad(() => getRecentScans().catch(() => new Map<number, number>()));
  const friends = useLoad(() => (session ? getFriendsBagged().catch(() => NO_FRIENDS) : Promise.resolve(NO_FRIENDS)), [session?.user.id]);
  const boosts = useLoad(() => getBoosts().catch(() => []));
  const boosted = useMemo(() => new Set((boosts.data ?? []).filter((b) => boostNow(boosts.data, b.slug)).map((b) => b.slug)), [boosts.data]);
  const tiers = useMemo(() => new Map((coll.data ?? []).filter((c) => c.tier).map((c) => [c.clubId, c.tier as Tier])), [coll.data]);
  const placeHits = useMemo(
    () => searchPlaces(q, PLACES).map((p) => ({ place: p, count: clubsInPlace(p, all).results.length })),
    [q, all],
  );
  const matches = useMemo(() => searchClubs(q, all, 4), [q, all]);

  const results = useMemo((): Ranked<Pin>[] => {
    if (!hunt) return [];
    if (hunt.kind === "place") {
      // Gold clubs are featured: they go first, then the usual order (partners, recent scans, distance).
      const ranked = clubsInPlace(hunt.place, filtered, scans.data ?? undefined).results;
      return [...ranked.filter((r) => r.club.plan === "gold"), ...ranked.filter((r) => r.club.plan !== "gold")];
    }
    return searchClubs(hunt.q, filtered, 100).map((club) => ({ club, km: 0, scans: 0 }));
  }, [hunt, filtered, scans.data]);
  const reach = hunt?.kind === "place" ? clubsInPlace(hunt.place, all).reachKm : 0;

  const openPlace = (place: Place) => {
    Keyboard.dismiss();
    tap();
    setQ("");
    setSelected(null);
    setAnchor(null);
    setHunt({ kind: "place", place });
    setView("list");
    const span = (clubsInPlace(place, all).reachKm / 111) * 2.4;
    setFocus({ latitude: place.lat, longitude: place.lng, latitudeDelta: span, longitudeDelta: span });
  };
  // The welcome ends on the clubs around home.
  const home = town && all.length ? searchPlaces(town, PLACES, 1)[0] : undefined;
  const [landed, setLanded] = useState<string | null>(null);
  if (home && landed !== town) {
    setLanded(town!);
    setHunt({ kind: "place", place: home });
    setView("list");
    const span = (clubsInPlace(home, all).reachKm / 111) * 2.4;
    setFocus({ latitude: home.lat, longitude: home.lng, latitudeDelta: span, longitudeDelta: span });
  }
  const submit = () => {
    const t = q.trim();
    if (t.length < 2) return;
    if (placeHits.length) return openPlace(placeHits[0].place);
    Keyboard.dismiss();
    setQ("");
    setHunt({ kind: "text", q: t });
    setView("list");
  };
  const endHunt = () => {
    setHunt(null);
    setAnchor(null);
    setView("list");
  };

  // Android back closes the list before leaving the map.
  useEffect(() => {
    if (!hunt) return;
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      endHunt();
      return true;
    });
    return () => sub.remove();
  }, [hunt]);

  // First fix: centre on the player once. After that the map stays where they put it.
  const centred = useRef(false);
  useEffect(() => {
    if (fix && !centred.current) {
      centred.current = true;
      setFocus({ latitude: fix.lat, longitude: fix.lng, latitudeDelta: 0.35, longitudeDelta: 0.35 });
    }
  }, [fix]);

  const flyTo = useCallback((lat: number, lng: number, span = 0.08) => {
    setFocus({ latitude: lat, longitude: lng, latitudeDelta: span, longitudeDelta: span });
  }, []);

  const pick = (p: Pin | null) => {
    setSelected(p);
    if (p) tap();
  };

  const locate = async () => {
    const ok = fix ? true : await askLocation();
    if (ok && fix) flyTo(fix.lat, fix.lng, 0.25);
  };

  // The cards along the bottom: the closest partner clubs within reach of the player (or to the last pin tapped, or
  // the town searched for). Kept in the same order while swiping, so cards never jump about.
  const start = anchor ?? (hunt?.kind === "place" ? hunt.place : fix);
  const deck = useMemo(() => {
    if (hunt?.kind === "text") return results.slice(0, 12).map((r) => r.club);
    if (!start) return [];
    const near = filtered
      .filter((p) => p.partner && p.id !== anchor?.id)
      .map((p) => ({ p, d: metres(start, p) }))
      .filter((x) => x.d <= DECK_REACH)
      .sort((a, b) => a.d - b.d)
      .slice(0, 12)
      .map((x) => x.p);
    return anchor ? [anchor, ...near] : near;
  }, [anchor, filtered, hunt, results, start]);
  const span = useRef(0.35);
  const tapPin = (p: Pin | null) => {
    pick(p);
    if (p && !deck.some((c) => c.id === p.id)) setAnchor(p);
  };
  const swipeTo = (p: Pin) => {
    pick(p);
    // Keep the player's zoom, but come close enough to see the club among its neighbours.
    flyTo(p.lat, p.lng, Math.min(span.current, 0.5));
  };
  const deckShown = deck.length > 0 && !(joined && !selected);
  // The bottom card's height, so the locate button and List pill always sit just above it.
  const [cardH, setCardH] = useState(DECK_H);
  const cardShown = !!(deck.length || (joined && !selected) || (!fix && !pins.loading));
  const measure = (e: { nativeEvent: { layout: { height: number } } }) => setCardH(Math.round(e.nativeEvent.layout.height));
  const typing = useTyping();
  useEffect(() => {
    const sub = Keyboard.addListener("keyboardDidHide", () => setTyping(false));
    return () => {
      sub.remove();
      setTyping(false);
    };
  }, []);
  const far = useCallback((p: Pin) => (fix ? miles(metres(fix, p)) : null), [fix]);

  return (
    <View style={{ flex: 1, backgroundColor: colors.black }}>
      <ClubMap
        pins={filtered}
        collected={collected}
        selected={selected?.id ?? null}
        tiers={tiers}
        notes={pinNotes}
        onSelect={tapPin}
        onRegion={(r) => {
          span.current = r.latitudeDelta;
        }}
        focus={focus}
        bottomInset={TAB_SPACE + 150}
        showUser={!!fix}
      />

      {/* search + filters */}
      <View style={[s.top, { paddingTop: insets.top + 8 }]} pointerEvents="box-none">
        <Glass radius={20}>
          <View style={s.search}>
          <Search color={colors.grey} />
          {hunt && !q ? (
            <Pressable style={{ flex: 1, height: 50, justifyContent: "center" }} onPress={() => setView("list")} accessibilityRole="button" accessibilityLabel="Show the list">
              <Txt style={{ fontFamily: fonts.bodySemi, color: colors.white }} numberOfLines={1}>
                {hunt.kind === "place" ? `Padel in ${hunt.place.name}` : `“${hunt.q}”`}
              </Txt>
            </Pressable>
          ) : (
            <TextInput
              value={q}
              onChangeText={setQ}
              onSubmitEditing={submit}
              onPressIn={() => setTyping(true)}
              onFocus={() => setTyping(true)}
              onBlur={() => setTyping(false)}
              placeholder="Search a town, city or club"
              placeholderTextColor={colors.grey}
              style={s.input}
              returnKeyType="search"
              accessibilityLabel="Search a town, city or club"
            />
          )}
          {hunt || q ? (
            <Pressable
              onPress={() => {
                setQ("");
                endHunt();
              }}
              accessibilityRole="button"
              accessibilityLabel="Clear search"
              hitSlop={10}
            >
              <Close size={20} color={colors.grey} />
            </Pressable>
          ) : null}
          </View>
        </Glass>
        {placeHits.length || matches.length ? (
          <Panel style={{ padding: 6, marginTop: 8 }}>
            {placeHits.map(({ place, count }) => (
              <Pressable
                key={`${place.name}-${place.lat}`}
                accessibilityRole="button"
                accessibilityLabel={`${place.name}, ${placeHint(place)}. ${count} clubs`}
                onPress={() => openPlace(place)}
                style={[s.match, { flexDirection: "row", alignItems: "center", gap: 12 }]}
              >
                <View style={s.placeIcon}>
                  <PlaceIcon color={colors.orange} />
                </View>
                <View style={{ flex: 1 }}>
                  <Txt v="h2" style={{ fontSize: 15 }} numberOfLines={1}>
                    {place.name}
                  </Txt>
                  <Txt v="small">{placeHint(place)}</Txt>
                </View>
                <Txt v="mono" style={{ color: count ? colors.white : colors.grey }}>
                  {count === 1 ? "1 club" : `${count} clubs`}
                </Txt>
              </Pressable>
            ))}
            {placeHits.length && matches.length ? <View style={{ height: 1, backgroundColor: colors.line, marginVertical: 4, marginHorizontal: 10 }} /> : null}
            {matches.map((p) => (
              <Pressable
                key={p.id}
                accessibilityRole="button"
                onPress={() => {
                  Keyboard.dismiss();
                  setQ("");
                  tapPin(p);
                  flyTo(p.lat, p.lng);
                }}
                style={s.match}
              >
                <Txt v="h2" style={{ fontSize: 15 }} numberOfLines={1}>
                  {p.name}
                </Txt>
                <Txt v="small">{[p.town, p.partner ? "Partner club" : null].filter(Boolean).join(" · ")}</Txt>
              </Pressable>
            ))}
          </Panel>
        ) : (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingTop: 10 }}>
            <Chip label="All clubs" active={filter === "all"} onPress={() => setFilter("all")} />
            <Chip label="Partner clubs" active={filter === "partner"} onPress={() => setFilter("partner")} />
            <Chip label="Not bagged yet" active={filter === "todo"} onPress={() => setFilter("todo")} />
            {crewNeeds.data ? <Chip label="Crew needs" active={filter === "crew"} onPress={() => setFilter("crew")} /> : null}
            <Chip label="In a live quest" active={filter === "quest"} onPress={() => setFilter("quest")} />
          </ScrollView>
        )}
        {(pins.loading && !all.length) || pins.error ? (
          <Txt v="small" style={{ marginTop: 10 }}>
            {pins.error ? "Couldn't load clubs. Check your connection." : "Loading clubs…"}
          </Txt>
        ) : null}
      </View>

      {hunt && view === "map" && !q && !typing ? (
        <View pointerEvents="box-none" style={[s.listWrap, { bottom: TAB_SPACE + insets.bottom + (cardShown ? cardH + 18 : 20) }]}>
          <Pressable
            onPress={() => {
              tap();
              setView("list");
            }}
            accessibilityRole="button"
            accessibilityLabel="Show the list of clubs"
            style={s.listPill}
          >
            <Txt style={{ fontFamily: fonts.bodyBold, color: colors.black, fontSize: 16 }}>List</Txt>
            <ListIcon color={colors.black} />
          </Pressable>
        </View>
      ) : null}

      {typing ? null : (
        <Pressable onPress={locate} accessibilityRole="button" accessibilityLabel="Show my location" style={[s.locateAt, { bottom: TAB_SPACE + insets.bottom + (cardShown ? cardH + 18 : 20) }]}>
          <Glass radius={26} style={s.locate}>
            <View>
              <Locate color={fix ? colors.orangeHot : colors.white} />
            </View>
          </Glass>
        </Pressable>
      )}

      {typing ? null : joined && !selected ? (
        <Animated.View key={`note-${joined.id}`} onLayout={measure} entering={rise()} exiting={FadeOutDown} style={[s.card, { bottom: TAB_SPACE + insets.bottom }]}>
          <Panel glow style={{ gap: 10 }}>
            <Kicker>{prize ? (prize.kind === "prize_released" ? "Prize unlocked" : prize.kind === "prize_expiring" ? "Prize going soon" : "Prize held for you") : "A club you wanted just joined"}</Kicker>
            <View>
              <Txt v="title" style={{ fontSize: 22, lineHeight: 26 }} numberOfLines={2}>
                {prize ? prizeName : joined.club_name}
              </Txt>
              <Txt v="small">
                {prize
                  ? prize.kind === "prize_released"
                    ? "It's waiting in Rewards."
                    : `Hunter Pro claims it. It goes in ${timeLeft(prize.hold_until!)}.`
                  : `${joined.club_town ? `${joined.club_town} · ` : ""}It's collectable now. Go and bag it!`}
              </Txt>
            </View>
            <View style={{ flexDirection: "row", gap: 10 }}>
              <Button
                label={prize ? (prize.kind === "prize_released" ? "Open Rewards" : "See Hunter Pro") : "Open club"}
                style={{ flex: 1 }}
                onPress={() => {
                  dismiss(joined.id);
                  if (!prize) router.push({ pathname: "/club/[slug]", params: { slug: joined.club_slug! } });
                  else router.push(prize.kind === "prize_released" ? "/rewards" : "/pro");
                }}
              />
              <Button kind="secondary" label="Later" onPress={() => dismiss(joined.id)} />
            </View>
          </Panel>
        </Animated.View>
      ) : deckShown ? (
        <Animated.View key="deck" onLayout={measure} entering={rise()} exiting={FadeOutDown} style={{ position: "absolute", left: 0, right: 0, bottom: TAB_SPACE + insets.bottom + 6 }}>
          <MapDeck clubs={deck} current={selected?.id ?? null} onCurrent={swipeTo} far={far} tiers={tiers} boosted={boosted} from={filter === "quest" || filter === "crew" ? filter : undefined} />
        </Animated.View>
      ) : !fix && !pins.loading && !firstRun ? (
        <Animated.View onLayout={measure} entering={rise()} style={[s.card, { bottom: TAB_SPACE + insets.bottom }]}>
          <Panel style={{ gap: 10 }}>
            <Kicker>Find clubs near you</Kicker>
            <Txt v="small">Turn on location to see your nearest hunt and check in when you scan.</Txt>
            <Button label="Use my location" onPress={askLocation} />
          </Panel>
        </Animated.View>
      ) : null}

      {hunt && view === "list" ? (
        <PlaceList
          title={hunt.kind === "place" ? `Padel in ${hunt.place.name}` : `Clubs matching “${hunt.q}”`}
          subtitle={
            hunt.kind === "place" ? `${placeHint(hunt.place)} · within ${Math.round(kmToMiles(reach))} mi` : "Club names and towns"
          }
          from={hunt.kind === "place" ? hunt.place.name : null}
          results={results}
          tiers={tiers}
          boosted={boosted}
          friends={friends.data ?? NO_FRIENDS}
          filter={filter}
          onFilter={setFilter}
          inCrew={!!crewNeeds.data}
          onBack={endHunt}
          onMap={() => {
            // A name search has no place to centre on, so show its first club.
            const first = results[0]?.club;
            if (hunt.kind === "text" && first) flyTo(first.lat, first.lng, 0.3);
            setView("map");
          }}
        />
      ) : null}
    </View>
  );
}

const s = StyleSheet.create({
  top: { position: "absolute", left: 0, right: 0, paddingHorizontal: 16 },
  search: {
    height: 58,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 14,
    gap: 10,
  },
  input: { flex: 1, color: colors.white, fontFamily: fonts.body, fontSize: 16, height: 50 },
  match: { paddingVertical: 10, paddingHorizontal: 10, borderRadius: 12 },
  locateAt: { position: "absolute", right: 16 },
  locate: { width: 52, height: 52, alignItems: "center", justifyContent: "center" },
  card: { position: "absolute", left: 12, right: 12 },
  placeIcon: { width: 36, height: 36, borderRadius: 18, backgroundColor: "rgba(232,80,2,0.12)", alignItems: "center", justifyContent: "center" },
  listWrap: { position: "absolute", left: 0, right: 0, alignItems: "center" },
  listPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    height: 44,
    paddingHorizontal: 20,
    borderRadius: radius.pill,
    backgroundColor: colors.white,
    shadowColor: "#000",
    shadowOpacity: 0.5,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 6 },
    elevation: 8,
  },
});
