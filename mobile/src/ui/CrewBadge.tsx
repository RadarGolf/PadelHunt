import { memo, useId } from "react";
import { View } from "react-native";
import Svg, { Circle, ClipPath, Defs, G, LinearGradient, Path, Stop, Text } from "react-native-svg";
import { bannerOf } from "@/lib/banners";
import { badgeAt, facets, FIELD, GOLD, grow, LOCKED, MIDDLE, mix, n2, outline, ROUND, SHAPES, starPath } from "@/lib/crew-badge";
import { fonts } from "@/theme";

/** The Crew's banner colour, hanging from its badge from the Ember one up. */
function Ribbon({ banner, long }: { banner: string | null | undefined; long: boolean }) {
  const [a, b, d] = bannerOf(banner);
  const c = [mix(a, b, 0.45), b, mix(b, d, 0.5)] as const;
  const y = long ? 100 : 90;
  return (
    <>
      {[-1, 1].map((s) => (
        <G key={s} transform={`rotate(${-s * 13} 0 20)`}>
          <Path d={`M${s * 4} 20L${s * 40} 20L${s * 40} ${y - 6}L${s * 22} ${y - 18}L${s * 4} ${y - 6}Z`} fill={c[1]} />
          <Path d={`M${s * 29} 20L${s * 40} 20L${s * 40} ${y - 6}L${s * 29} ${y - 13.3}Z`} fill={c[2]} />
        </G>
      ))}
      <Path d={`M-20 20L20 20L20 ${y}L0 ${y - 14}L-20 ${y}Z`} fill={c[0]} />
      <Path d={`M-20 20L-9 20L-9 ${y - 7.7}L-20 ${y}Z`} fill={c[1]} />
    </>
  );
}

function CrownOn({ y, k }: { y: number; k: number }) {
  return (
    <G transform={`translate(0 ${y}) scale(${k})`}>
      <Path d="M-21 12L-25 -9L-12 0L0 -17L12 0L25 -9L21 12Z" fill={GOLD[1]} stroke={GOLD[1]} strokeWidth={3} strokeLinejoin="round" />
      <Path d="M0 -17L12 0L25 -9L21 12L0 12Z" fill={GOLD[2]} stroke={GOLD[2]} strokeWidth={3} strokeLinejoin="round" />
      <Path d="M-21 6L21 6L20 13L-20 13Z" fill={GOLD[0]} />
      <Circle cx={-25} cy={-11} r={4} fill={GOLD[0]} />
      <Circle cx={25} cy={-11} r={4} fill={GOLD[1]} />
      <Circle cx={0} cy={-19} r={5} fill={GOLD[0]} />
    </G>
  );
}

const R = 66;
const on = (a: number) => `${n2(R * Math.sin(a))} ${n2(-R * Math.cos(a))}`;
/** Laurel, one leaf at a time up each side. */
function Laurel() {
  return (
    <>
      <Path d={`M${on(-2.75)}A${R} ${R} 0 0 1 ${on(-0.55)}M${on(2.75)}A${R} ${R} 0 0 0 ${on(0.55)}`} fill="none" stroke={GOLD[2]} strokeWidth={2.4} strokeLinecap="round" />
      {[-1, 1].flatMap((s) =>
        Array.from({ length: 8 }, (_, i) => {
          const a = s * (2.62 - i * 0.29);
          return (
            <G key={`${s}${i}`} transform={`translate(${on(a)}) rotate(${n2((a * 180) / Math.PI - s * 62)})`}>
              <Path d="M0 0Q-9 -11 0 -25Q9 -11 0 0Z" fill={s < 0 ? GOLD[1] : GOLD[2]} />
              <Path d={`M0 0Q${-9 * s} -11 0 -25Z`} fill={s < 0 ? GOLD[0] : GOLD[1]} />
            </G>
          );
        }),
      )}
    </>
  );
}

/** Wings for the last badge: three feathers a side. */
function Wings() {
  return (
    <>
      {[-1, 1].flatMap((s) =>
        ([[-30, 94, 9], [-9, 84, 9], [11, 70, 8]] as const).map(([y, w, h], i) => (
          <G key={`${s}${i}`}>
            <Path d={`M${s * 30} ${y + 10}L${s * w} ${y - 14}Q${s * (w + 2)} ${y + h} ${s * (w - 20)} ${y + h + 6}L${s * 30} ${y + 24}Z`} fill={s < 0 ? GOLD[i ? 1 : 0] : GOLD[i ? 2 : 1]} />
            <Path d={`M${s * 30} ${y + 17}L${s * (w - 6)} ${y + 1}Q${s * (w - 4)} ${y + h} ${s * (w - 20)} ${y + h + 6}L${s * 30} ${y + 24}Z`} fill={s < 0 ? GOLD[2] : GOLD[3]} />
          </G>
        )),
      )}
    </>
  );
}

const JEWELS = [[-42, -31], [42, -31], [0, 49]] as const;

/**
 * A Crew's badge, with the initials its captain picked. The shape and metal change every 3 Levels and a star
 * marks each Level between. `small` is for rows: no ribbon, wings or stars. `locked` is one still to come.
 */
export const CrewBadge = memo(function CrewBadge({ level, initials, banner, size = 40, small, locked }: { level: number; initials: string; banner?: string | null; size?: number; small?: boolean; locked?: boolean }) {
  const id = `cb${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  const { look, stars } = badgeAt(level);
  const { shape } = look;
  const p = SHAPES[shape];
  const r = ROUND[shape];
  const c = locked ? LOCKED : look.c;
  const plate = (!locked && look.plate) || c;
  const inner = outline(grow(p, 0.8), r * 0.75);
  const field = FIELD[shape];
  const full = !small && !locked;
  const shine = look.name === "Silver" && !locked ? 2.3 : 1;
  const showStars = full && stars > 0;
  const fs = ([40, 34, 26][Math.min(3, Math.max(1, initials.length)) - 1] ?? 26) * (field && field < 35 ? 0.92 : 1) * (showStars ? 0.9 : 1);
  const mid = (MIDDLE[shape] ?? 0) - (showStars ? 6 : 0);
  const starAt = (MIDDLE[shape] ?? 0) + 22;
  const dark = look.ink !== "#FFFFFF" && !look.plate && look.name !== "Iron";
  const [x, y, w, h] = full ? [-105, -102, 210, 210] : look.crown && !locked ? [-78, -92, 156, 156] : [-65, -65, 130, 130];
  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ width: size, height: size }}>
      <Svg width={size} height={size} viewBox={`${x} ${y} ${w} ${h}`}>
        <Defs>
          <ClipPath id={`${id}o`}><Path d={outline(p, r)} /></ClipPath>
          <ClipPath id={`${id}i`}><Path d={inner} /></ClipPath>
          <LinearGradient id={`${id}p`} x1="0" y1="0" x2="0.5" y2="1">
            <Stop offset="0" stopColor={plate[1]} />
            <Stop offset="1" stopColor={mix(plate[1], plate[2], 0.75)} />
          </LinearGradient>
          <LinearGradient id={`${id}f`} x1="0" y1="0" x2="0.35" y2="1">
            <Stop offset="0" stopColor={mix(plate[1], plate[2], 0.7)} />
            <Stop offset="1" stopColor={mix(plate[0], plate[1], look.plate ? 1 : 0.75)} />
          </LinearGradient>
        </Defs>
        {full && look.ribbon ? <Ribbon banner={banner} long={look.ribbon === "long"} /> : null}
        {full && look.laurel ? <Laurel /> : null}
        {full && look.wings ? <Wings /> : null}
        <Path d={outline(p, r)} transform="translate(0 5)" fill={c[3]} />
        <G clipPath={`url(#${id}o)`}>
          {facets(grow(p, 1.02), 0.8, c).map((q, i) => <Path key={i} d={q.d} fill={q.fill} stroke={q.fill} strokeWidth={0.4} />)}
        </G>
        <Path d={inner} fill={`url(#${id}p)`} stroke={look.plate && !locked ? GOLD[0] : c[3]} strokeWidth={look.plate ? 1.6 : 1.2} strokeOpacity={look.plate ? 1 : 0.55} />
        <G clipPath={`url(#${id}i)`}>
          {field ? (
            <>
              <Circle cx={0} cy={MIDDLE[shape] ?? 0} r={field} fill={`url(#${id}f)`} />
              <Circle cx={0} cy={MIDDLE[shape] ?? 0} r={field - 1} fill="none" stroke={plate[3]} strokeOpacity={0.5} strokeWidth={2} />
              <Path d={`M${-field} ${MIDDLE[shape] ?? 0}A${field} ${field} 0 0 0 ${field} ${MIDDLE[shape] ?? 0}`} fill="none" stroke={plate[0]} strokeOpacity={0.75} strokeWidth={1.6} />
            </>
          ) : (
            <Path d={outline(grow(p, 0.66), r * 0.6)} fill={`url(#${id}f)`} stroke={plate[3]} strokeOpacity={0.45} strokeWidth={1.6} />
          )}
          <Path d="M-70 10L-14 -70L8 -70L-62 32Z" fill="#fff" opacity={0.17 * shine} />
          <Path d="M-62 40L18 -74L24 -74L-56 42Z" fill="#fff" opacity={0.14 * shine} />
        </G>
        {look.wings && !locked
          ? JEWELS.map(([a, b]) => (
              <G key={a}>
                <Path d={`M${a} ${b - 5}L${a + 4} ${b}L${a} ${b + 5}L${a - 4} ${b}Z`} fill="#F16001" />
                <Path d={`M${a} ${b - 5}L${a + 4} ${b}L${a} ${b}Z`} fill="#FFB27A" />
              </G>
            ))
          : null}
        {look.crown && !locked ? <CrownOn y={look.wings ? -66 : -61} k={look.wings ? 1.15 : 0.95} /> : null}
        {showStars
          ? Array.from({ length: stars }, (_, i) => {
              const at = (i - (stars - 1) / 2) * 15;
              return (
                <G key={i}>
                  <Path d={starPath(at, starAt + 1.2, 7)} fill={look.lip} />
                  <Path d={starPath(at, starAt, 7)} fill={dark ? look.ink : GOLD[0]} />
                </G>
              );
            })
          : null}
        {locked
          ? null
          : ([[1.5, look.lip, 0.9], [0, look.ink, 1]] as const).map(([dy, colour, o]) => (
              <Text key={dy} x={0} y={mid + fs * 0.355 + dy} textAnchor="middle" fontFamily={fonts.bodyBold} fontSize={fs} letterSpacing={-fs * 0.03} fill={colour} opacity={o}>
                {initials}
              </Text>
            ))}
      </Svg>
    </View>
  );
});
