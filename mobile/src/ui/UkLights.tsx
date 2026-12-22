import { memo, useId, useMemo } from "react";
import Svg, { Defs, Path, RadialGradient, Stop } from "react-native-svg";
import type { Pin } from "@/lib/data";
import { UK_MAP, UK_PATH, UK_TOWNS, inUkBox, ukPoint } from "@/lib/ukmap";

/** A round dot as path data, so hundreds of clubs draw as a handful of shapes. */
const dot = (x: number, y: number, r: number) => `M${(x - r).toFixed(1)} ${y.toFixed(1)}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0`;

/** A steady number between 0 and 1 for each club, so its light never changes. */
const steady = (seed: number) => ((seed * 2654435761) % 1000) / 1000;

export type UkView = { x: number; y: number; w: number; h: number };
const WHOLE: UkView = { x: 0, y: 0, w: UK_MAP.width, h: UK_MAP.height };

/** The UK with a light for every club. Partner clubs burn brighter. `view` draws just that part of the map. */
export const UkLights = memo(function UkLights({ pins, width, height, view = WHOLE }: { pins: Pin[] | null; width: number; height: number; view?: UkView }) {
  const id = `uk${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  const lights = useMemo(() => {
    const out = { glow: "", lit: "", dim: "", mid: "", soft: "" };
    const list = pins?.length
      ? pins.filter((p) => inUkBox(p.lat, p.lng)).map((p) => ({ at: ukPoint(p.lat, p.lng), partner: p.partner, seed: Number(p.id) }))
      : UK_TOWNS.map(([lat, lng], i) => ({ at: ukPoint(lat, lng), partner: i % 4 === 0, seed: i }));
    for (const { at, partner, seed } of list) {
      const h = steady(seed);
      if (partner) {
        out.glow += dot(at[0], at[1], 5);
        out.lit += dot(at[0], at[1], 2);
      } else out[h < 0.4 ? "dim" : h < 0.75 ? "mid" : "soft"] += dot(at[0], at[1], h < 0.3 ? 0.6 : h < 0.8 ? 0.8 : 1);
    }
    return out;
  }, [pins]);
  return (
    <Svg width={width} height={height} viewBox={`${view.x} ${view.y} ${view.w} ${view.h}`} preserveAspectRatio="none">
      <Defs>
        <RadialGradient id={id} gradientUnits="userSpaceOnUse" cx={172} cy={250} fx={172} fy={250} r={290}>
          <Stop offset="0" stopColor="#A8370C" />
          <Stop offset="1" stopColor="#35140A" />
        </RadialGradient>
      </Defs>
      <Path d={UK_PATH} fill={`url(#${id})`} stroke="#D96A2C" strokeOpacity={0.5} strokeWidth={0.5} />
      <Path d={lights.dim} fill="#D9C3AB" opacity={0.45} />
      <Path d={lights.mid} fill="#D9C3AB" opacity={0.65} />
      <Path d={lights.soft} fill="#D9C3AB" opacity={0.85} />
      <Path d={lights.glow} fill="#FF8A3D" opacity={0.28} />
      <Path d={lights.lit} fill="#FFC08A" />
    </Svg>
  );
});
