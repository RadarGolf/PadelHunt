import Svg, { Circle, Path, Rect } from "react-native-svg";

type P = { size?: number; color: string };
const base = (size: number, color: string) => ({
  width: size,
  height: size,
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: color,
  strokeWidth: 2,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
});

export const ClockIcon = ({ size = 19, color }: P) => (
  <Svg {...base(size, color)}>
    <Circle cx="12" cy="12" r="9" />
    <Path d="M12 7v5l3 2" />
  </Svg>
);
export const CupIcon = ({ size = 19, color }: P) => (
  <Svg {...base(size, color)}>
    <Path d="M8 22h8M12 15v7M5 2h14l-2 9a5 5 0 01-10 0z" />
  </Svg>
);
export const PinIcon = ({ size = 19, color }: P) => (
  <Svg {...base(size, color)}>
    <Path d="M12 22s7-6.2 7-12a7 7 0 10-14 0c0 5.8 7 12 7 12z" />
    <Circle cx="12" cy="10" r="2.5" />
  </Svg>
);
export const ChatIcon = ({ size = 19, color }: P) => (
  <Svg {...base(size, color)}>
    <Path d="M4 5h16v11H9l-5 4z" />
  </Svg>
);
export const GlobeIcon = ({ size = 18, color }: P) => (
  <Svg {...base(size, color)}>
    <Circle cx="12" cy="12" r="9" />
    <Path d="M3 12h18M12 3c2.5 2.8 3.5 5.8 3.5 9s-1 6.2-3.5 9c-2.5-2.8-3.5-5.8-3.5-9s1-6.2 3.5-9z" />
  </Svg>
);
export const InstaIcon = ({ size = 18, color }: P) => (
  <Svg {...base(size, color)}>
    <Rect x="3.5" y="3.5" width="17" height="17" rx="5" />
    <Circle cx="12" cy="12" r="4" />
    <Circle cx="17.3" cy="6.7" r="0.6" fill={color} />
  </Svg>
);
export const PhoneIcon = ({ size = 18, color }: P) => (
  <Svg {...base(size, color)}>
    <Path d="M5 4h4l2 5-2.5 1.5a11 11 0 005 5L15 13l5 2v4a2 2 0 01-2 2A16 16 0 013 6a2 2 0 012-2z" />
  </Svg>
);
export const GiftIcon = ({ size = 20, color }: P) => (
  <Svg {...base(size, color)}>
    <Rect x="3" y="8" width="18" height="13" rx="2" />
    <Path d="M12 8v13M3 12h18M12 8c-2-4-6-4-6-1s6 1 6 1 6 2 6-1-4-3-6 1" />
  </Svg>
);
export const NavIcon = ({ size = 22, color }: P) => (
  <Svg {...base(size, color)}>
    <Path d="M3 11l18-8-8 18-2-8z" />
  </Svg>
);
export const ScanFrameIcon = ({ size = 22, color }: P) => (
  <Svg {...base(size, color)}>
    <Path d="M4 8V5a1 1 0 011-1h3M16 4h3a1 1 0 011 1v3M20 16v3a1 1 0 01-1 1h-3M8 20H5a1 1 0 01-1-1v-3M8 12h8" />
  </Svg>
);
export const ShareIcon = ({ size = 20, color }: P) => (
  <Svg {...base(size, color)}>
    <Path d="M12 3v13M7 8l5-5 5 5M5 14v5a2 2 0 002 2h10a2 2 0 002-2v-5" />
  </Svg>
);
export const FlagIcon = ({ size = 15, color }: P) => (
  <Svg {...base(size, color)}>
    <Path d="M5 21V4M5 4h11l-2 4 2 4H5" />
  </Svg>
);
export const PlayIcon = ({ size = 22, color }: P) => (
  <Svg width={size} height={size} viewBox="0 0 24 24">
    <Path d="M7 4l13 8-13 8z" fill={color} />
  </Svg>
);
export const ArrowUpRight = ({ size = 16, color }: P) => (
  <Svg {...base(size, color)} strokeWidth={2.4}>
    <Path d="M7 17L17 7M8 7h9v9" />
  </Svg>
);
export const BellIcon = ({ size = 18, color }: P) => (
  <Svg {...base(size, color)}>
    <Path d="M18 8a6 6 0 10-12 0c0 7-3 9-3 9h18s-3-2-3-9M13.7 21a2 2 0 01-3.4 0" />
  </Svg>
);
export const PhotoIcon = ({ size = 18, color }: P) => (
  <Svg {...base(size, color)}>
    <Rect x="3" y="5" width="18" height="14" rx="2" />
    <Circle cx="9" cy="10" r="1.5" />
    <Path d="M21 16l-5-5-8 8" />
  </Svg>
);
