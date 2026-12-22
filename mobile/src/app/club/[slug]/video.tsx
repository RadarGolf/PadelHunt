import { useVideoPlayer, VideoView } from "expo-video";
import { useLocalSearchParams } from "expo-router";
import { Pressable, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { getClub, useLoad } from "@/lib/data";
import { backToClub } from "@/ui/club";
import { Close } from "@/ui/icons";
import { Loading } from "@/ui/kit";
import { colors } from "@/theme";

/** A Gold club's tour video, full screen with sound and controls. */
export default function VideoScreen() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const club = useLoad(() => getClub(slug), [slug]);
  const uri = club.data?.plan === "gold" ? club.data.video?.uri : null;
  return (
    <View style={{ flex: 1, backgroundColor: colors.black, justifyContent: "center" }}>
      {uri ? <Player uri={uri} /> : club.loading ? <Loading /> : null}
      <CloseButton slug={slug} />
    </View>
  );
}

function Player({ uri }: { uri: string }) {
  const player = useVideoPlayer(uri, (p) => {
    p.muted = false;
    p.loop = false;
    p.play();
  });
  return <VideoView player={player} style={StyleSheet.absoluteFill} contentFit="contain" nativeControls />;
}

function CloseButton({ slug }: { slug: string }) {
  const insets = useSafeAreaInsets();
  return (
    <Pressable
      onPress={() => backToClub(slug)}
      accessibilityRole="button"
      accessibilityLabel="Close video"
      hitSlop={8}
      style={{
        position: "absolute",
        top: insets.top + 8,
        right: 16,
        width: 44,
        height: 44,
        borderRadius: 22,
        backgroundColor: "rgba(0,0,0,0.6)",
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <Close color={colors.white} size={22} />
    </Pressable>
  );
}
