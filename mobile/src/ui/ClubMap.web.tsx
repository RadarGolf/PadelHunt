import { useMemo, useState } from "react";
import { Pressable, StyleSheet, View, type LayoutChangeEvent } from "react-native";
import Svg, { Path } from "react-native-svg";
import { colors } from "@/theme";
import { cityCounts, visibleCities } from "@/lib/cities";
import { UK_MAP_UNITS, UK_PATH } from "@/lib/ukmap";
import { CityMark } from "./CityMark";
import { noteWords, PinMark } from "./PinMark";
import { pinKind, UK, visiblePins, type ClubMapProps, type Region } from "./clubmap-types";

/** Web preview only (the real app uses native maps): pins and city labels on the UK coastline, no tiles. */
export function ClubMap({ pins, collected, tiers, notes, selected, onSelect, focus }: ClubMapProps) {
  const [size, setSize] = useState({ w: 400, h: 800 });
  const base = focus ?? UK;
  // Like a real map, the screen's shape decides how much longitude fits across.
  const region: Region = useMemo(
    () => ({ ...base, longitudeDelta: (base.latitudeDelta * size.w) / size.h / Math.cos((base.latitude * Math.PI) / 180) }),
    [base, size],
  );
  const shown = useMemo(() => visiblePins(pins, region, collected, selected, notes, 200), [pins, region, collected, selected, notes]);
  const counts = useMemo(() => cityCounts(pins), [pins]);
  const cities = useMemo(() => visibleCities(region, size.w, size.h), [region, size]);
  const x = (lng: number) => ((lng - (region.longitude - region.longitudeDelta / 2)) / region.longitudeDelta) * size.w;
  const y = (lat: number) => ((region.latitude + region.latitudeDelta / 2 - lat) / region.latitudeDelta) * size.h;
  const lngMin = region.longitude - region.longitudeDelta / 2;
  const latMax = region.latitude + region.latitudeDelta / 2;
  const coast = `translate(${((UK_MAP_UNITS.lng0 - lngMin) / region.longitudeDelta) * size.w} ${((latMax - UK_MAP_UNITS.lat1) / region.latitudeDelta) * size.h}) scale(${size.w / (region.longitudeDelta * UK_MAP_UNITS.perLng)} ${size.h / (region.latitudeDelta * UK_MAP_UNITS.perLat)})`;
  return (
    <View
      style={[StyleSheet.absoluteFill, { backgroundColor: "#0b0b0b", overflow: "hidden" }]}
      onLayout={(e: LayoutChangeEvent) => setSize({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}
    >
      <Pressable style={StyleSheet.absoluteFill} onPress={() => onSelect(null)} accessibilityLabel="Map" />
      <Svg width={size.w} height={size.h} style={{ position: "absolute" }} pointerEvents="none">
        <Path d={UK_PATH} transform={coast} fill="#0a0a0a" stroke={colors.greyDark} strokeWidth={0.4} />
      </Svg>
      {cities.map((c) => (
        <View key={c.name} pointerEvents="none" style={{ position: "absolute", left: x(c.lng) - 60, top: y(c.lat) - (c.above ? 38 : 0), height: 38, justifyContent: c.above ? "flex-end" : "flex-start", width: 120, alignItems: "center" }}>
          <CityMark name={c.name} clubs={counts.get(c.name) ?? 0} />
        </View>
      ))}
      {shown.map((p) => (
        <Pressable
          key={p.id}
          accessibilityLabel={noteWords(notes?.get(p.id), p.name)}
          onPress={() => onSelect(p)}
          style={{ position: "absolute", left: x(p.lng) - 15, top: y(p.lat) - 15, width: 30, height: 30, alignItems: "center", justifyContent: "center" }}
        >
          <PinMark kind={pinKind(p, collected)} selected={p.id === selected} name={p.name} slug={p.slug} tier={tiers.get(p.id) ?? null} note={notes?.get(p.id)} />
        </Pressable>
      ))}
    </View>
  );
}
