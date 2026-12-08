import { useVideoPlayer, VideoView } from "expo-video";
import { View } from "react-native";
import { colors, radius } from "@/theme";

/** A Gold club's video, paused until the player taps play (system controls, full screen allowed). */
export function ClubVideo({ uri, name }: { uri: string; name: string }) {
  const player = useVideoPlayer(uri, (p) => {
    p.loop = false;
    p.muted = false;
  });
  return (
    <View
      accessible
      accessibilityLabel={`Video of ${name}`}
      style={{ borderRadius: radius.lg, overflow: "hidden", backgroundColor: colors.panel2, aspectRatio: 16 / 9 }}
    >
      <VideoView player={player} style={{ width: "100%", height: "100%" }} nativeControls contentFit="cover" />
    </View>
  );
}
