import { LinearGradient } from "expo-linear-gradient";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { Pressable, StyleSheet, useWindowDimensions, View } from "react-native";
import Animated from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAuth } from "@/lib/auth";
import { defaultLook, getWardrobe } from "@/lib/character";
import { getCrownWin, monthName, useLoad, type CrownWin } from "@/lib/data";
import { inWords } from "@/lib/visit";
import { colors, fonts } from "@/theme";
import { CHAR_RATIO, Character } from "@/ui/Character";
import { GoldFlood } from "@/ui/flood";
import { Close } from "@/ui/icons";
import { Button, ErrorNote, Loading, Txt, tap } from "@/ui/kit";
import { Settle, fade, rise } from "@/ui/motion";
import { Crown } from "@/ui/podium";
import { noWidow } from "@/ui/quest";
import { SharePreview } from "@/ui/SharePicture";
import { Ticket } from "@/ui/Ticket";

/** "You won the December Crown": shown once after the month ends, from the map or a push. */
export default function CrownWinScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();
  const win = useLoad(() => getCrownWin(Number(id)), [id]);
  const w = win.data;
  const [sharing, setSharing] = useState(false);
  useEffect(() => {
    if (w) tap("success");
  }, [w]);
  const close = () => (router.canGoBack() ? router.back() : router.replace("/home"));

  return (
    <View style={{ flex: 1, backgroundColor: "#120A02" }}>
      {w ? (
        <Animated.View entering={fade(0, 700)} style={StyleSheet.absoluteFill}>
          <GoldFlood />
        </Animated.View>
      ) : null}
      {w ? (
        <Won w={w} onShare={() => setSharing(true)} />
      ) : (
        <View style={{ flex: 1, justifyContent: "center", padding: 20 }}>
          {win.error ? (
            <ErrorNote message={win.error} onRetry={win.reload} />
          ) : win.loading ? (
            <Loading />
          ) : (
            <Txt style={{ textAlign: "center" }}>That Crown couldn&apos;t be found.</Txt>
          )}
        </View>
      )}
      <Pressable onPress={close} accessibilityRole="button" accessibilityLabel="Close" style={[s.close, { top: insets.top + 8 }]}>
        <Close color={colors.white} size={22} />
      </Pressable>
      {w && sharing ? <SharePreview moment={{ kind: "crown", month: monthName(w.month), club: w.club, visits: w.visits, margin: w.margin }} onClose={() => setSharing(false)} /> : null}
    </View>
  );
}

function Won({ w, onShare }: { w: CrownWin; onShare: () => void }) {
  const insets = useSafeAreaInsets();
  const { height: H } = useWindowDimensions();
  const { session } = useAuth();
  const uid = session?.user.id;
  const wardrobe = useLoad(() => (uid ? getWardrobe(uid).catch(() => null) : Promise.resolve(null)), [uid]);
  const look = wardrobe.data ? defaultLook(wardrobe.data) : null;
  const month = monthName(w.month);
  /** The words sit on their own dark, however tall they are. */
  const [foot, setFoot] = useState(340);
  const waiting = !!w.prize && !w.prize_given_at;
  const facts = `${w.visits} visits to ${w.club}${w.runner_up ? `,\n${inWords(w.margin)} more than @${w.runner_up}` : ""}`;
  const hunterH = Math.min(H * 0.46, 420);

  return (
    <View style={{ flex: 1, paddingTop: insets.top + 24, paddingBottom: insets.bottom + 20, paddingHorizontal: 16 }}>
      <View style={{ flex: 1, alignItems: "center", justifyContent: "flex-end" }}>
        <Settle delay={350}>
          <Crown size={H * 0.1} />
        </Settle>
        <View style={{ height: hunterH, marginTop: -hunterH * 0.03, flexShrink: 1, overflow: "hidden" }}>
          {wardrobe.data && look ? (
            <Settle delay={120} duration={700}>
              <Character wardrobe={wardrobe.data} look={{ ...look, expression: "neutral" }} width={hunterH / CHAR_RATIO} />
            </Settle>
          ) : null}
        </View>
      </View>
      <LinearGradient
        pointerEvents="none"
        colors={["rgba(26,15,3,0)", "rgba(26,15,3,0.92)", "#120A02"]}
        locations={[0, 0.3, 1]}
        style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: foot + insets.bottom + 90 }}
      />
      <View onLayout={(e) => setFoot(Math.round(e.nativeEvent.layout.height))}>
        <Animated.View entering={rise(300, 700)} style={{ alignItems: "center" }}>
          <Txt
            v="win"
            accessibilityRole="header"
            style={{ fontSize: 31, lineHeight: 37, letterSpacing: -1.6, textAlign: "center" }}
            adjustsFontSizeToFit
            numberOfLines={2}
          >{`${month}\nCrown`}</Txt>
          <Txt style={{ fontFamily: fonts.bodyMedium, fontSize: 18, lineHeight: 25, textAlign: "center", marginTop: 8 }}>{facts}</Txt>
          {w.wins_here > 1 ? <Txt style={{ fontSize: 16, textAlign: "center", marginTop: 4 }}>{`That's ${w.wins_here} Crowns here`}</Txt> : null}
        </Animated.View>
        <Animated.View entering={rise(420, 700)} style={{ flexDirection: H < 720 ? "row" : "column", flexWrap: H < 720 ? "wrap" : "nowrap", gap: 10, marginTop: 18 }}>
          {w.prize ? (
            <View style={{ width: "100%" }}>
              <Ticket
                title={w.prize.title}
                from={noWidow(
                  w.prize_given_at
                    ? "The club has given you this"
                    : `Show it at the desk${w.prize_until ? ` by ${new Date(w.prize_until).toLocaleDateString("en-GB", { day: "numeric", month: "long" })}` : ""}`,
                )}
              />
            </View>
          ) : null}
          <Button style={H < 720 ? { flex: 1 } : undefined} label={waiting ? "Open my pass" : "Share it"} onPress={() => (waiting ? router.replace("/passes") : onShare())} />
          <Button
            kind="secondary"
            label={waiting ? "Share it" : "See the board"}
            style={[{ backgroundColor: "rgba(255,235,190,0.14)" }, H < 720 && { flex: 1 }]}
            onPress={() => (waiting ? onShare() : router.replace(`/club/${w.slug}/crown` as never))}
          />
        </Animated.View>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  close: {
    position: "absolute",
    right: 16,
    zIndex: 3,
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: "rgba(40,22,4,0.72)",
    alignItems: "center",
    justifyContent: "center",
  },
});
