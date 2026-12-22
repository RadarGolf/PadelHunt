import Svg, { Circle, Path, Rect } from "react-native-svg";

type P = { size?: number; color: string };
const base = (size: number, color: string) => ({
  width: size,
  height: size,
  viewBox: "0 0 24 24",
  fill: "none" as const,
  stroke: color,
  strokeWidth: 2,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
});

export const MapIcon = ({ size = 24, color }: P) => (
  <Svg {...base(size, color)}>
    <Path d="M9 4 3 6v14l6-2 6 2 6-2V4l-6 2-6-2Z" />
    <Path d="M9 4v14M15 6v14" />
  </Svg>
);
export const QuestsIcon = ({ size = 24, color }: P) => (
  <Svg {...base(size, color)}>
    <Circle cx="12" cy="9" r="6" />
    <Path d="M8.5 14 7 22l5-3 5 3-1.5-8" />
  </Svg>
);
export const FriendsIcon = ({ size = 24, color }: P) => (
  <Svg {...base(size, color)}>
    <Circle cx="9" cy="8" r="3.5" />
    <Path d="M2.5 20c.8-3.6 3.4-5.5 6.5-5.5s5.7 1.9 6.5 5.5" />
    <Circle cx="17" cy="9" r="2.6" />
    <Path d="M16.5 14.2c2.6.2 4.4 1.9 5 4.8" />
  </Svg>
);
export const MeIcon = ({ size = 24, color }: P) => (
  <Svg {...base(size, color)}>
    <Circle cx="12" cy="8" r="4" />
    <Path d="M4 21c1-4.3 4.2-6.5 8-6.5s7 2.2 8 6.5" />
  </Svg>
);
export const ScanIcon = ({ size = 28, color }: P) => (
  <Svg {...base(size, color)} strokeWidth={2.4}>
    <Path d="M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3" />
    <Rect x="8" y="8" width="8" height="8" rx="1.5" />
  </Svg>
);
export const ChevronLeft = ({ size = 24, color }: P) => (
  <Svg {...base(size, color)}>
    <Path d="m15 5-7 7 7 7" />
  </Svg>
);
export const Close = ({ size = 24, color }: P) => (
  <Svg {...base(size, color)}>
    <Path d="M6 6l12 12M18 6 6 18" />
  </Svg>
);
export const Search = ({ size = 20, color }: P) => (
  <Svg {...base(size, color)}>
    <Circle cx="11" cy="11" r="7" />
    <Path d="m20 20-3.5-3.5" />
  </Svg>
);
export const Locate = ({ size = 22, color }: P) => (
  <Svg {...base(size, color)}>
    <Path d="M12 2v3M12 19v3M2 12h3M19 12h3" />
    <Circle cx="12" cy="12" r="6" />
    <Circle cx="12" cy="12" r="2" fill={color} />
  </Svg>
);
export const CrownIcon = ({ size = 20, color }: P) => (
  <Svg {...base(size, color)}>
    <Path d="M3 8l4.5 4L12 5l4.5 7L21 8l-2 11H5L3 8Z" fill={color} fillOpacity={0.18} />
    <Path d="M5 19h14" />
  </Svg>
);
export const FilterIcon = ({ size = 22, color }: P) => (
  <Svg {...base(size, color)}>
    <Path d="M4 7h9M19 7h1M4 17h1M11 17h9" />
    <Circle cx="16" cy="7" r="2.6" />
    <Circle cx="8" cy="17" r="2.6" />
  </Svg>
);
export const ListIcon = ({ size = 20, color }: P) => (
  <Svg {...base(size, color)}>
    <Path d="M9 6h11M9 12h11M9 18h11" />
    <Circle cx="4.5" cy="6" r="1" fill={color} />
    <Circle cx="4.5" cy="12" r="1" fill={color} />
    <Circle cx="4.5" cy="18" r="1" fill={color} />
  </Svg>
);
export const PlaceIcon = ({ size = 20, color }: P) => (
  <Svg {...base(size, color)}>
    <Path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21Z" />
    <Circle cx="12" cy="9.5" r="2.5" />
  </Svg>
);
export const LockIcon = ({ size = 18, color }: P) => (
  <Svg {...base(size, color)}>
    <Rect x="5" y="11" width="14" height="10" rx="2" />
    <Path d="M8 11V8a4 4 0 0 1 8 0v3" />
  </Svg>
);
export const HeartIcon = ({ size = 22, color, filled }: P & { filled?: boolean }) => (
  <Svg {...base(size, color)} fill={filled ? color : "none"}>
    <Path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10Z" />
  </Svg>
);
