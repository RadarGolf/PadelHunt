import { useEffect, useMemo, useRef, useState } from "react";
import MapView, { Marker, PROVIDER_DEFAULT, type MapMarker } from "react-native-maps";
import { Platform, StyleSheet } from "react-native";
import type { Pin } from "@/lib/data";
import { cityCounts, visibleCities, type CityLabel } from "@/lib/cities";
import { CityMark } from "./CityMark";
import { darkMapStyle } from "./mapStyle";
import { PinMark } from "./PinMark";
import { pinKind, UK, visiblePins, type ClubMapProps, type PinKind, type Region } from "./clubmap-types";

export function ClubMap({ pins, collected, tiers, selected, onSelect, focus, onRegion, bottomInset, showUser }: ClubMapProps) {
  const ref = useRef<MapView>(null);
  const [region, setRegion] = useState<Region>(focus ?? UK);
  useEffect(() => {
    if (focus) ref.current?.animateToRegion(focus, 650);
  }, [focus]);
  const [size, setSize] = useState({ w: 400, h: 850 });
  const shown = useMemo(() => visiblePins(pins, region, collected, selected), [pins, region, collected, selected]);
  const counts = useMemo(() => cityCounts(pins), [pins]);
  const cities = useMemo(() => visibleCities(region, size.w, size.h), [region, size]);
  return (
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
          key={`${p.id}-${p.id === selected ? "s" : ""}-${pinKind(p, collected)}`}
          pin={p}
          kind={pinKind(p, collected)}
          tier={tiers.get(p.id) ?? null}
          selected={p.id === selected}
          onPress={() => onSelect(p)}
        />
      ))}
    </MapView>
  );
}

/**
 * Android shows a picture of each custom marker, and takes it as soon as the marker's first layer is laid
 * out: a club pin frozen then is only its faint outer halo. So keep the picture live while everything
 * lays out and loads, take a last one, then freeze it so panning stays smooth.
 */
function useSettled(live = true) {
  const ref = useRef<MapMarker>(null);
  const [track, setTrack] = useState(live);
  useEffect(() => {
    if (!live) return;
    const t = setTimeout(() => {
      ref.current?.redraw();
      setTrack(false);
    }, 800);
    return () => clearTimeout(t);
  }, [live]);
  return { ref, tracksViewChanges: track };
}

/** A club's pin. The chosen one shows its coin. Plain grey dots are a single layer, so they can freeze at once. */
function ClubMarker({ pin, kind, tier, selected, onPress }: { pin: Pin; kind: PinKind; tier: "bronze" | "silver" | "gold" | null; selected: boolean; onPress: () => void }) {
  const settled = useSettled(selected || kind !== "other");
  return (
    <Marker
      {...settled}
      coordinate={{ latitude: pin.lat, longitude: pin.lng }}
      onPress={onPress}
      anchor={{ x: 0.5, y: 0.5 }}
      zIndex={selected ? 2 : 1}
      accessibilityLabel={pin.name}
    >
      <PinMark kind={kind} selected={selected} name={pin.name} tier={tier} />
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
