import { router } from "expo-router";
import { View } from "react-native";
import Animated, { FadeInDown, ZoomIn } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { setPrefs } from "@/lib/prefs";
import { GlassCoin } from "@/ui/coin";
import { Glow, Rays, useBob } from "@/ui/fx";
import { Button, Kicker, Txt, tap } from "@/ui/kit";
import { colors } from "@/theme";

/** End of the Rookie hunt. One way out: straight to the map (Sam, 5 Dec). */
export default function TourDone() {
  const insets = useSafeAreaInsets();
  const bob = useBob(1.4);
  return (
    <View style={{ flex: 1, backgroundColor: colors.black, paddingTop: insets.top + 40, paddingBottom: insets.bottom + 20, paddingHorizontal: 20 }}>
      <View style={{ flex: 1, alignItems: "center", justifyContent: "center" }}>
        <Rays size={600} opacity={0.2} />
        <Glow size={360} opacity={0.45} />
        <Animated.View entering={ZoomIn.springify().damping(14)} style={bob}>
          <GlassCoin size={190} label="5" ticks />
        </Animated.View>
      </View>
      <Animated.View entering={FadeInDown.delay(300)} style={{ gap: 10 }}>
        <Kicker>Rookie hunt complete</Kicker>
        <Txt v="display">You know your way round.</Txt>
        <Txt style={{ color: colors.grey }}>Now for the real thing. Your first coin is waiting at a partner club near you.</Txt>
        <Button
          label="Find your first coin"
          onPress={async () => {
            tap("success");
            await setPrefs({ tourDone: true });
            router.replace("/map");
          }}
        />
      </Animated.View>
    </View>
  );
}
