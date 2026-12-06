import { useMemo, useState } from "react";
import { Pressable, StyleSheet, View, type LayoutChangeEvent } from "react-native";
import Svg, { Line } from "react-native-svg";
import { colors } from "@/theme";
import { PinMark } from "./PinMark";
import { UK, visiblePins, type ClubMapProps, type Region } from "./clubmap-types";

/** Web preview only (the real app uses native maps): pins on a dark grid, no tiles. */
export function ClubMap({ pins, collected, selected, onSelect, focus }: ClubMapProps) {
  const region: Region = focus ?? UK;
  const [size, setSize] = useState({ w: 400, h: 800 });
  const shown = useMemo(() => visiblePins(pins, region, collected, selected, 200), [pins, region, collected, selected]);
  const x = (lng: number) => ((lng - (region.longitude - region.longitudeDelta / 2)) / region.longitudeDelta) * size.w;
  const y = (lat: number) => ((region.latitude + region.latitudeDelta / 2 - lat) / region.latitudeDelta) * size.h;
  return (
    <View
      style={[StyleSheet.absoluteFill, { backgroundColor: "#0b0b0b", overflow: "hidden" }]}
      onLayout={(e: LayoutChangeEvent) => setSize({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}
    >
      <Pressable style={StyleSheet.absoluteFill} onPress={() => onSelect(null)} accessibilityLabel="Map" />
      <Svg width={size.w} height={size.h} style={{ position: "absolute" }} pointerEvents="none">
        {Array.from({ length: 14 }, (_, i) => (
          <Line key={`v${i}`} x1={(i * size.w) / 13} y1={0} x2={(i * size.w) / 13 + 40} y2={size.h} stroke={colors.greyDark} strokeOpacity={0.5} strokeWidth={i % 4 ? 1 : 3} />
        ))}
        {Array.from({ length: 24 }, (_, i) => (
          <Line key={`h${i}`} x1={0} y1={(i * size.h) / 23} x2={size.w} y2={(i * size.h) / 23 - 30} stroke={colors.greyDark} strokeOpacity={0.5} strokeWidth={i % 5 ? 1 : 3} />
        ))}
      </Svg>
      {shown.map((p) => (
        <Pressable
          key={p.id}
          accessibilityLabel={p.name}
          onPress={() => onSelect(p)}
          style={{ position: "absolute", left: x(p.lng) - 15, top: y(p.lat) - 15, width: 30, height: 30, alignItems: "center", justifyContent: "center" }}
        >
          <PinMark kind={collected.has(p.id) ? "bagged" : p.partner ? "partner" : "other"} selected={p.id === selected} />
        </Pressable>
      ))}
    </View>
  );
}
