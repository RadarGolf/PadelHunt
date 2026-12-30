import { useNavigation } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import MapView, { Marker, PROVIDER_DEFAULT, type MapMarker } from "react-native-maps";
import { Platform, StyleSheet } from "react-native";
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";
import type { Pin } from "@/lib/data";
import { cityCounts, visibleCities, type CityLabel } from "@/lib/cities";
import { CityMark } from "./CityMark";
import { darkMapStyle, LAND } from "./mapStyle";
import { noteKey, noteWords, PinMark } from "./PinMark";
import { pinKind, UK, visiblePins, type ClubMapProps, type PinKind, type PinNote, type Region } from "./clubmap-types";

export function ClubMap({ pins, collected, tiers, notes, selected, onSelect, focus, onRegion, bottomInset, showUser }: ClubMapProps) {
  const ref = useRef<MapView>(null);
  const [region, setRegion] = useState<Region>(focus ?? UK);
  useEffect(() => {
    if (focus) ref.current?.animateToRegion(focus, 650);
  }, [focus]);
  const cover = useCover();
  const [size, setSize] = useState({ w: 400, h: 850 });
  const shown = useMemo(() => visiblePins(pins, region, collected, selected, notes), [pins, region, collected, selected, notes]);
  const counts = useMemo(() => cityCounts(pins), [pins]);
  const cities = useMemo(() => visibleCities(region, size.w, size.h), [region, size]);
  return (
    <>
      <MapView
        ref={ref}
        provider={PROVIDER_DEFAULT}
        style={StyleSheet.absoluteFill}
        initialRegion={focus ?? UK}
        /* On Android a colour scheme overrides our own black style, so only iOS gets it. */
        userInterfaceStyle={Platform.OS === "ios" ? "dark" : undefined}
        customMapStyle={Platform.OS === "android" ? darkMapStyle : undefined}
        showsUserLocation={showUser}
        showsMyLocationButton={false}
        showsPointsOfInterests={false}
        showsCompass={false}
        toolbarEnabled={false}
        pitchEnabled={false}
        onMapReady={cover.onMapReady}
        onMapLoaded={cover.onMapLoaded}
        onLayout={(e) => setSize({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}
        mapPadding={{ top: 120, right: 0, bottom: bottomInset, left: 0 }}
        onRegionChangeComplete={(r) => {
          setRegion(r);
          onRegion?.(r);
        }}
        onPress={(e) => {
          if (e.nativeEvent.action !== "marker-press") onSelect(null);
        }}
      >
        {cities.map((c) => (
          <CityMarker
            key={`${c.name}-${counts.get(c.name) ?? 0}-${c.above ? "a" : "b"}`}
            city={c}
            clubs={counts.get(c.name) ?? 0}
            onPress={() => ref.current?.animateToRegion({ latitude: c.lat, longitude: c.lng, latitudeDelta: 0.6, longitudeDelta: 0.6 }, 650)}
          />
        ))}
        {shown.map((p) => (
          <ClubMarker
            key={`${p.id}-${p.id === selected ? "s" : ""}-${pinKind(p, collected)}-${noteKey(notes?.get(p.id))}`}
            pin={p}
            kind={pinKind(p, collected)}
            tier={tiers.get(p.id) ?? null}
            note={notes?.get(p.id)}
            selected={p.id === selected}
            onPress={() => onSelect(p)}
          />
        ))}
      </MapView>
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: LAND }, cover.style]} />
    </>
  );
}

/** How long to wait for Google to say the map is drawn, e.g. with no signal, before showing it anyway. */
const GIVE_UP = 2500;
/** After coming back, how long Android has to start reloading the map. If it doesn't, the map never left. */
const STILL_THERE = 400;
/** A page opening over the map has finished moving by now, so the map can go dark unseen. */
const OUT_OF_SIGHT = 700;
/** Pages the map stays on screen behind. */
const SEE_THROUGH = ["quest/[slug]", "coin", "item/[id]"];

/**
 * Google draws an empty map in white before our black style loads, and does it again each time Android puts
 * the map back on screen (after a club page, say). A black cover hides that and fades once the map is drawn.
 * Only Android needs it: Apple's map starts dark.
 */
function useCover() {
  const on = Platform.OS === "android";
  const cover = useSharedValue(on ? 1 : 0);
  const down = useRef(on);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const after = useCallback((ms: number, go: () => void) => {
    clearTimeout(timer.current);
    timer.current = setTimeout(go, ms);
  }, []);
  const lift = useCallback(() => {
    clearTimeout(timer.current);
    down.current = false;
    cover.set(withTiming(0, { duration: 260 }));
  }, [cover]);
  const drop = useCallback(() => {
    clearTimeout(timer.current);
    down.current = true;
    cover.set(1);
  }, [cover]);
  const onMapReady = useCallback(() => {
    if (!on) return;
    drop();
    after(GIVE_UP, lift);
  }, [after, drop, lift, on]);
  // The pages that open over the tabs belong to the navigator above them.
  const above = useNavigation().getParent();
  useEffect(() => {
    if (!on) return;
    after(GIVE_UP, lift);
    const hidden = () => {
      const routes = above?.getState()?.routes ?? [];
      const next = routes[routes.findIndex((r) => r.name === "(tabs)") + 1];
      if (next && !SEE_THROUGH.includes(next.name)) drop();
    };
    const subs = [
      above?.addListener("blur", () => after(OUT_OF_SIGHT, hidden)),
      above?.addListener("focus", () => (down.current ? after(STILL_THERE, lift) : clearTimeout(timer.current))),
    ];
    return () => {
      clearTimeout(timer.current);
      subs.forEach((off) => off?.());
    };
  }, [above, after, drop, lift, on]);
  const style = useAnimatedStyle(() => ({ opacity: cover.value }));
  return { style, onMapReady, onMapLoaded: lift };
}

/**
 * Android shows a picture of each custom marker, and takes it as soon as the marker's first layer is laid
 * out: a club pin frozen then is only its faint outer halo. So keep the picture live while everything
 * lays out and loads, take a last one, then freeze it so panning stays smooth.
 */
function useSettled(live = true, ms = 800) {
  const ref = useRef<MapMarker>(null);
  const [track, setTrack] = useState(live);
  useEffect(() => {
    if (!live) return;
    const t = setTimeout(() => {
      ref.current?.redraw();
      setTrack(false);
    }, ms);
    return () => clearTimeout(t);
  }, [live, ms]);
  return { ref, tracksViewChanges: track };
}

/** A club's pin. The chosen one shows its coin. Plain grey dots are a single layer, so they can freeze at once. */
function ClubMarker({ pin, kind, tier, note, selected, onPress }: { pin: Pin; kind: PinKind; tier: "bronze" | "silver" | "gold" | null; note?: PinNote; selected: boolean; onPress: () => void }) {
  // A friend's face and a club's own coin come over the network, so those pins wait longer before they freeze.
  const settled = useSettled(selected || !!note || kind !== "other", selected || note?.kind === "friend" ? 3000 : 800);
  return (
    <Marker
      {...settled}
      coordinate={{ latitude: pin.lat, longitude: pin.lng }}
      onPress={onPress}
      anchor={{ x: 0.5, y: 0.5 }}
      zIndex={selected ? 3 : note ? 2 : 1}
      accessibilityLabel={noteWords(note, pin.name)}
    >
      <PinMark kind={kind} selected={selected} name={pin.name} slug={pin.slug} tier={tier} note={note} />
    </Marker>
  );
}

function CityMarker({ city, clubs, onPress }: { city: CityLabel; clubs: number; onPress: () => void }) {
  const settled = useSettled();
  return (
    <Marker
      {...settled}
      coordinate={{ latitude: city.lat, longitude: city.lng }}
      onPress={onPress}
      anchor={{ x: 0.5, y: city.above ? 1 : 0 }}
      zIndex={-1}
      accessibilityLabel={`${city.name}, ${clubs} clubs. Zoom in`}
    >
      <CityMark name={city.name} clubs={clubs} />
    </Marker>
  );
}
