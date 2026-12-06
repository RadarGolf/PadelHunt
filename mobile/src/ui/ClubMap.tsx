import { useEffect, useMemo, useRef, useState } from "react";
import MapView, { Marker, PROVIDER_DEFAULT } from "react-native-maps";
import { Platform, StyleSheet } from "react-native";
import { darkMapStyle } from "./mapStyle";
import { PinMark } from "./PinMark";
import { UK, visiblePins, type ClubMapProps, type Region } from "./clubmap-types";

export function ClubMap({ pins, collected, selected, onSelect, focus, onRegion, bottomInset, showUser }: ClubMapProps) {
  const ref = useRef<MapView>(null);
  const [region, setRegion] = useState<Region>(focus ?? UK);
  useEffect(() => {
    if (focus) ref.current?.animateToRegion(focus, 650);
  }, [focus]);
  const shown = useMemo(() => visiblePins(pins, region, collected, selected), [pins, region, collected, selected]);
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
      mapPadding={{ top: 120, right: 0, bottom: bottomInset, left: 0 }}
      onRegionChangeComplete={(r) => {
        setRegion(r);
        onRegion?.(r);
      }}
      onPress={(e) => {
        if (e.nativeEvent.action !== "marker-press") onSelect(null);
      }}
    >
      {shown.map((p) => (
        <Marker
          key={`${p.id}-${p.id === selected ? "s" : ""}-${collected.has(p.id) ? "b" : ""}`}
          coordinate={{ latitude: p.lat, longitude: p.lng }}
          onPress={() => onSelect(p)}
          tracksViewChanges={false}
          anchor={{ x: 0.5, y: 0.5 }}
          accessibilityLabel={p.name}
        >
          <PinMark kind={collected.has(p.id) ? "bagged" : p.partner ? "partner" : "other"} selected={p.id === selected} />
        </Marker>
      ))}
    </MapView>
  );
}
