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
export const ShopIcon = ({ size = 24, color }: P) => (
  <Svg {...base(size, color)}>
    <Path d="M5.5 8h13l1.2 11.2a1.6 1.6 0 0 1-1.6 1.8H5.9a1.6 1.6 0 0 1-1.6-1.8L5.5 8Z" />
    <Path d="M8.5 11V7a3.5 3.5 0 0 1 7 0v4" />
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
export const GearIcon = ({ size = 22, color }: P) => (
  <Svg {...base(size, color)}>
    <Path d="M10.3 3.6 10.8 2.5h2.4l.5 1.1.4 1.6 1.7.7 1.5-.9 1.1-.4 1.7 1.7-.4 1.1-.9 1.5.7 1.7 1.6.4 1.1.5v2.4l-1.1.5-1.6.4-.7 1.7.9 1.5.4 1.1-1.7 1.7-1.1-.4-1.5-.9-1.7.7-.4 1.6-.5 1.1h-2.4l-.5-1.1-.4-1.6-1.7-.7-1.5.9-1.1.4-1.7-1.7.4-1.1.9-1.5-.7-1.7-1.6-.4-1.1-.5v-2.4l1.1-.5 1.6-.4.7-1.7-.9-1.5-.4-1.1 1.7-1.7 1.1.4 1.5.9 1.7-.7.4-1.6Z" strokeWidth={1.7} />
    <Circle cx="12" cy="12.1" r="3.1" strokeWidth={1.7} />
  </Svg>
);
export const HangerIcon = ({ size = 22, color }: P) => (
  <Svg {...base(size, color)}>
    <Path d="M9.6 6.4a2.4 2.4 0 1 1 3.4 2.2c-.7.3-1 .8-1 1.5v.5" />
    <Path d="M12 10.6 3.4 16.4A1.4 1.4 0 0 0 4.2 19h15.6a1.4 1.4 0 0 0 .8-2.6L12 10.6Z" />
  </Svg>
);
export const CheckIcon = ({ size = 20, color }: P) => (
  <Svg {...base(size, color)} strokeWidth={2.6}>
    <Path d="M5 12.5 10 17.5 19.5 7" />
  </Svg>
);
export const ShuffleIcon = ({ size = 22, color }: P) => (
  <Svg {...base(size, color)}>
    <Path d="M17 3l4 4-4 4M3 17h3.5c1.5 0 2.7-.8 3.5-2l4-6c.8-1.2 2-2 3.5-2H21M17 13l4 4-4 4M3 7h3.5c1.3 0 2.4.6 3.2 1.5M14 15.5c.8.9 2 1.5 3.3 1.5H21" />
  </Svg>
);
export const MoreIcon = ({ size = 22, color }: P) => (
  <Svg width={size} height={size} viewBox="0 0 24 24">
    <Circle cx="5" cy="12" r="1.9" fill={color} />
    <Circle cx="12" cy="12" r="1.9" fill={color} />
    <Circle cx="19" cy="12" r="1.9" fill={color} />
  </Svg>
);
export const HomeIcon = ({ size = 24, color }: P) => (
  <Svg {...base(size, color)}>
    <Path d="M4 11.2 12 4l8 7.2V19a1.5 1.5 0 0 1-1.5 1.500h-13A1.5 1.5 0 0 1 4 19v-7.800Z" />
    <Path d="M9.5 20.500V14h5v6.5" />
  </Svg>
);
export const CalendarIcon = ({ size = 22, color }: P) => (
  <Svg {...base(size, color)}>
    <Rect x="4" y="5" width="16" height="15.5" rx="3" />
    <Path d="M4 10h16M8.5 3v4M15.5 3v4" />
  </Svg>
);
export const PenIcon = ({ size = 22, color }: P) => (
  <Svg {...base(size, color)}>
    <Path d="M5 19l.8-3.600L16.2 5a1.8 1.8 0 0 1 2.6 0l.2.200a1.8 1.8 0 0 1 0 2.600L8.6 18.2 5 19Z" />
  </Svg>
);
export const ChevronOn = ({ size = 24, color }: P) => (
  <Svg {...base(size, color)}>
    <Path d="m9 5 7 7-7 7" />
  </Svg>
);
export const PlusIcon = ({ size = 22, color }: P) => (
  <Svg {...base(size, color)}>
    <Path d="M12 5v14M5 12h14" />
  </Svg>
);
export const MinusIcon = ({ size = 22, color }: P) => (
  <Svg {...base(size, color)}>
    <Path d="M5 12h14" />
  </Svg>
);
export const LinkIcon = ({ size = 21, color }: P) => (
  <Svg {...base(size, color)}>
    <Path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" />
  </Svg>
);
/** Sends a picture out of the app. */
export const ShareIcon = ({ size = 20, color }: P) => (
  <Svg {...base(size, color)}>
    <Path d="M12 15V3M7 8l5-5 5 5M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7" />
  </Svg>
);
/** Leaves the app for a website. */
export const OutIcon = ({ size = 20, color }: P) => (
  <Svg {...base(size, color)}>
    <Path d="M14 5h5v5M19 5l-8 8M10 6H7a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h9a2 2 0 0 0 2-2v-3" />
  </Svg>
);
/** Something happening now: a court that's just come free. */
export const BoltIcon = ({ size = 22, color }: P) => (
  <Svg {...base(size, color)}>
    <Path d="M13 3 5 14h6l-1 7 8-11h-6l1-7Z" />
  </Svg>
);

export const TrophyIcon = ({ size = 24, color }: P) => (
  <Svg {...base(size, color)}>
    <Path d="M8 4h8v6a4 4 0 0 1-8 0V4ZM8 6H4.5v1.5A3.500 3.500 0 0 0 8 11M16 6h3.500v1.500A3.500 3.500 0 0 1 16 11M12 14v4M8.500 20h7" />
  </Svg>
);
export const InfoIcon = ({ size = 22, color }: P) => (
  <Svg {...base(size, color)}>
    <Circle cx="12" cy="12" r="8.500" />
    <Path d="M12 11v5M12 7.800v.2" />
  </Svg>
);
