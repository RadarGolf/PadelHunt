import { useEffect, useState } from "react";
import { StyleSheet, View } from "react-native";
import Animated from "react-native-reanimated";
import Svg, { Path } from "react-native-svg";
import { supabase } from "@/lib/supabase";
import { cleanName, unfinishedName, validName } from "@/lib/username";
import { colors } from "@/theme";
import { fade } from "./motion";

type Mark = "waiting" | "free" | "taken" | "invalid";

/** Whether the username being typed is free, a moment after typing stops. */
function useNameMark(typed: string): Mark {
  const name = cleanName(typed);
  const [answer, setAnswer] = useState<{ name: string; free: boolean } | null>(null);
  useEffect(() => {
    if (!validName(name)) return;
    let live = true;
    const t = setTimeout(async () => {
      // No signal: no mark. Saving still checks.
      const { data, error } = await supabase.rpc("username_free", { name });
      if (live && !error) setAnswer({ name, free: data });
    }, 300);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [name]);
  if (unfinishedName(name)) return "waiting";
  if (!validName(name)) return "invalid";
  // An answer about an earlier name says nothing about this one.
  if (answer?.name !== name) return "waiting";
  return answer.free ? "free" : "taken";
}

const words: Record<Mark, string> = { waiting: "", free: "Username is free", taken: "Username is taken", invalid: "Username can't use that" };

/** Sits beside a username box: an empty ring, then a tick or a cross. The ring keeps its place so the box never moves. */
export function NameMark({ typed }: { typed: string }) {
  const mark = useNameMark(typed);
  const good = mark === "free";
  return (
    <View style={s.slot} accessible={mark !== "waiting"} accessibilityLabel={words[mark]} accessibilityLiveRegion="polite">
      {mark === "waiting" ? (
        <View style={s.ring} />
      ) : (
        <Animated.View key={good ? "tick" : "cross"} entering={fade(0, 160)} style={[s.disc, { backgroundColor: good ? colors.success : colors.white }]}>
          <Svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke={colors.black} strokeWidth={3.4} strokeLinecap="round" strokeLinejoin="round">
            <Path d={good ? "m5 12.5 4.8 4.8L19 7.5" : "M6 6l12 12M18 6 6 18"} />
          </Svg>
        </Animated.View>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  slot: { width: 32, height: 32 },
  ring: { width: 32, height: 32, borderRadius: 16, borderWidth: 2, borderColor: "rgba(255,255,255,0.22)" },
  disc: { width: 32, height: 32, borderRadius: 16, alignItems: "center", justifyContent: "center" },
});
