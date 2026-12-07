import { router } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Keyboard, Linking, Platform, Pressable, ScrollView, StyleSheet, TextInput, View } from "react-native";
import Animated, { FadeOutDown } from "react-native-reanimated";
import { rise } from "@/ui/motion";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAuth } from "@/lib/auth";
import { getCollection, getNotifications, getPins, markNotificationsRead, useLoad, type Pin } from "@/lib/data";
import { askLocation, metres, miles, sharePins, useFix } from "@/lib/where";
import { ClubMap } from "@/ui/ClubMap";
import type { Region } from "@/ui/clubmap-types";
import { Locate, Search } from "@/ui/icons";
import { Button, Chip, Kicker, Panel, Txt, tap } from "@/ui/kit";
import { colors, fonts, radius, TAB_SPACE } from "@/theme";

type Filter = "all" | "partner" | "todo" | "quest";

export default function MapScreen() {
  const insets = useSafeAreaInsets();
  const { session } = useAuth();
  const fix = useFix();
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
  const joined = (notes.data ?? []).find((n) => n.kind === "club_joined" && n.club_slug && !seen.includes(n.id)) ?? null;
  const dismiss = (id: number) => {
    setSeen((s) => [...s, id]);
    markNotificationsRead([id]).catch(() => {});
  };

  const [filter, setFilter] = useState<Filter>("all");
  const [q, setQ] = useState("");
  const [selected, setSelected] = useState<Pin | null>(null);
  const [focus, setFocus] = useState<Region | null>(null);

  const all = useMemo(() => pins.data ?? [], [pins.data]);
  const filtered = useMemo(
    () =>
      all.filter((p) =>
        filter === "partner" ? p.partner : filter === "todo" ? p.partner && !collected.has(p.id) : filter === "quest" ? p.inQuest : true,
      ),
    [all, filter, collected],
  );

  const matches = useMemo(() => {
    const t = q.trim().toLowerCase();
    if (t.length < 2) return [];
    return all.filter((p) => p.name.toLowerCase().includes(t) || (p.town ?? "").toLowerCase().includes(t)).slice(0, 6);
  }, [q, all]);

  const nearest = useMemo(() => {
    if (!fix) return null;
    let best: { p: Pin; d: number } | null = null;
    for (const p of all) {
      if (!p.partner || collected.has(p.id)) continue;
      const d = metres(fix, p);
      if (!best || d < best.d) best = { p, d };
    }
    return best;
  }, [fix, all, collected]);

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

  const card = selected ?? nearest?.p ?? null;
  const dist = card && fix ? miles(metres(fix, card)) : null;
  const partnerCount = all.filter((p) => p.partner).length;

  return (
    <View style={{ flex: 1, backgroundColor: colors.black }}>
      <ClubMap
        pins={filtered}
        collected={collected}
        selected={selected?.id ?? null}
        onSelect={pick}
        focus={focus}
        bottomInset={TAB_SPACE + 150}
        showUser={!!fix}
      />

      {/* search + filters */}
      <View style={[s.top, { paddingTop: insets.top + 8 }]} pointerEvents="box-none">
        <View style={s.search}>
          <Search color={colors.grey} />
          <TextInput
            value={q}
            onChangeText={setQ}
            placeholder="Search town, postcode or club"
            placeholderTextColor={colors.grey}
            style={s.input}
            returnKeyType="search"
            accessibilityLabel="Search clubs"
          />
        </View>
        {matches.length ? (
          <Panel style={{ padding: 6, marginTop: 8 }}>
            {matches.map((p) => (
              <Pressable
                key={p.id}
                accessibilityRole="button"
                onPress={() => {
                  Keyboard.dismiss();
                  setQ("");
                  setSelected(p);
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
            <Chip label="In a live quest" active={filter === "quest"} onPress={() => setFilter("quest")} />
          </ScrollView>
        )}
        <Kicker style={{ marginTop: 10, color: colors.grey }}>
          {pins.loading && !all.length
            ? "Loading clubs…"
            : pins.error
              ? "Couldn't load clubs. Check your connection."
              : `${collected.size} bagged · ${partnerCount} partner clubs · ${all.length} on the map`}
        </Kicker>
      </View>

      <Pressable onPress={locate} accessibilityRole="button" accessibilityLabel="Show my location" style={[s.locate, { bottom: TAB_SPACE + insets.bottom + (card || (joined && !selected) ? 190 : 20) }]}>
        <Locate color={fix ? colors.orange : colors.white} />
      </Pressable>

      {joined && !selected ? (
        <Animated.View key={`note-${joined.id}`} entering={rise()} exiting={FadeOutDown} style={[s.card, { bottom: TAB_SPACE + insets.bottom }]}>
          <Panel glow style={{ gap: 10 }}>
            <Kicker>A club you wanted just joined</Kicker>
            <View>
              <Txt v="title" style={{ fontSize: 22, lineHeight: 26 }} numberOfLines={2}>
                {joined.club_name}
              </Txt>
              <Txt v="small">{joined.club_town ? `${joined.club_town} · ` : ""}It&apos;s collectable now. Go and bag it!</Txt>
            </View>
            <View style={{ flexDirection: "row", gap: 10 }}>
              <Button
                label="Open club"
                style={{ flex: 1 }}
                onPress={() => {
                  dismiss(joined.id);
                  router.push({ pathname: "/club/[slug]", params: { slug: joined.club_slug! } });
                }}
              />
              <Button kind="secondary" label="Later" onPress={() => dismiss(joined.id)} />
            </View>
          </Panel>
        </Animated.View>
      ) : card ? (
        <Animated.View key={card.id} entering={rise()} exiting={FadeOutDown} style={[s.card, { bottom: TAB_SPACE + insets.bottom }]}>
          <Panel style={{ gap: 10 }}>
            <Kicker>{selected ? (collected.has(card.id) ? "Bagged" : card.partner ? "Partner club" : "Not a partner yet") : "Your nearest hunt"}</Kicker>
            <View>
              <Txt v="title" style={{ fontSize: 22, lineHeight: 26 }} numberOfLines={2}>
                {card.name}
              </Txt>
              <Txt v="small">
                {[dist, card.town, card.courts ? `${card.courts} courts` : null, card.score ? `★ ${card.score.toFixed(1)} (${card.reviews})` : null]
                  .filter(Boolean)
                  .join(" · ")}
              </Txt>
            </View>
            <View style={{ flexDirection: "row", gap: 10 }}>
              <Button label="Open club" style={{ flex: 1 }} onPress={() => router.push({ pathname: "/club/[slug]", params: { slug: card.slug } })} />
              <Button
                kind="secondary"
                label="Directions"
                onPress={() => {
                  const ll = `${card.lat},${card.lng}`;
                  Linking.openURL(
                    Platform.OS === "ios"
                      ? `maps://?daddr=${ll}&q=${encodeURIComponent(card.name)}`
                      : `https://www.google.com/maps/dir/?api=1&destination=${ll}`,
                  ).catch(() => {});
                }}
              />
            </View>
          </Panel>
        </Animated.View>
      ) : !fix && !pins.loading ? (
        <Animated.View entering={rise()} style={[s.card, { bottom: TAB_SPACE + insets.bottom }]}>
          <Panel style={{ gap: 10 }}>
            <Kicker>Find clubs near you</Kicker>
            <Txt v="small">Turn on location to see your nearest hunt and check in when you scan.</Txt>
            <Button label="Use my location" onPress={askLocation} />
          </Panel>
        </Animated.View>
      ) : null}
    </View>
  );
}

const s = StyleSheet.create({
  top: { position: "absolute", left: 0, right: 0, paddingHorizontal: 16 },
  search: {
    height: 50,
    borderRadius: radius.md,
    backgroundColor: "rgba(14,14,14,0.94)",
    borderWidth: 1,
    borderColor: "rgba(249,249,249,0.12)",
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 14,
    gap: 10,
  },
  input: { flex: 1, color: colors.white, fontFamily: fonts.body, fontSize: 16, height: 50 },
  match: { paddingVertical: 10, paddingHorizontal: 10, borderRadius: 12 },
  locate: {
    position: "absolute",
    right: 16,
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: "rgba(14,14,14,0.94)",
    borderWidth: 1,
    borderColor: "rgba(249,249,249,0.14)",
    alignItems: "center",
    justifyContent: "center",
  },
  card: { position: "absolute", left: 12, right: 12 },
});
