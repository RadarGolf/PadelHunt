import Svg, { Path } from "react-native-svg";

export const VIEW_W = 290;
export const VIEW_H = 330;

/** The four corners that find the stand. */
export function Viewfinder({ opacity = 1, scale = 1 }: { opacity?: number; scale?: number }) {
  return (
    <Svg width={VIEW_W * scale} height={VIEW_H * scale} viewBox={`0 0 ${VIEW_W} ${VIEW_H}`} fill="none">
      <Path
        d="M4 70V44A40 40 0 0 1 44 4h26M220 4h26a40 40 0 0 1 40 40v26M286 260v26a40 40 0 0 1-40 40h-26M70 326H44a40 40 0 0 1-40-40v-26"
        stroke="#F9F9F9"
        strokeOpacity={opacity}
        strokeWidth={7}
        strokeLinecap="round"
      />
    </Svg>
  );
}
