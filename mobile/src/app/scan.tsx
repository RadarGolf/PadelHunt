import { CameraView, useCameraPermissions } from "expo-camera";
import { router } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { Linking, Pressable, StyleSheet, useWindowDimensions, View } from "react-native";
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { parseStandQr } from "@/lib/qr";
import { describeScan, scanTrouble, type ScanMessage } from "@/lib/scan-result";
import { collect } from "@/lib/scanflow";
import { askLocation, useAtClub } from "@/lib/where";
import { count } from "@/lib/usage";
import { colors } from "@/theme";
import { Close } from "@/ui/icons";
import { Txt, tap } from "@/ui/kit";
import { Lift } from "@/ui/Lift";
import { Glass, Halo } from "@/ui/light";
import { EASE, fade } from "@/ui/motion";
import { noWidow } from "@/ui/quest";
import { ScanTrouble } from "@/ui/ScanTrouble";
import { VIEW_H, VIEW_W, Viewfinder } from "@/ui/Viewfinder";

const WRONG: ScanMessage = { tone: "error", title: "That's not our code", body: "Look for the stand with the PadelHunt logo. It's usually on the front desk." };

export default function ScanScreen() {
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const [perm, ask] = useCameraPermissions();
  const atClub = useAtClub();
  const [busy, setBusy] = useState(false);
  const [trouble, setTrouble] = useState<ScanMessage | null>(null);
  const locked = useRef(false);
  const snap = useSharedValue(0);

  useEffect(() => {
    askLocation();
    count("scan_open");
  }, []);
  const noCamera = !!perm && !perm.granted && !perm.canAskAgain;
  useEffect(() => {
    if (noCamera) count("scan_camera_off");
  }, [noCamera]);

  const close = useCallback(() => (router.canGoBack() ? router.back() : router.replace("/home")), []);

  // The corners close in on the stand and it lights up behind them.
  const corners = useAnimatedStyle(() => ({ transform: [{ scale: 1 - snap.value * 0.14 }] }));
  const flare = useAnimatedStyle(() => ({ opacity: snap.value, transform: [{ scale: 0.8 + snap.value * 0.2 }] }));

  const explain = (msg: ScanMessage) => {
    snap.set(withTiming(0, { duration: 260, easing: EASE }));
    setBusy(false);
    setTrouble(msg);
  };
  const again = () => {
    setTrouble(null);
    // A moment to move the phone, so the same code isn't read again before the panel has gone.
    setTimeout(() => {
      locked.current = false;
    }, 700);
  };

  const onCode = async ({ data }: { data: string }) => {
    if (locked.current) return;
    locked.current = true;
    const stand = parseStandQr(data);
    if (!stand) {
      tap("light");
      count("scan_wrong_code");
      explain(WRONG);
      return;
    }
    tap("medium");
    setBusy(true);
    snap.set(withTiming(1, { duration: 320, easing: EASE }));
    try {
      const result = await collect(stand.slug, stand.code, true);
      if (result) {
        const why = scanTrouble(result);
        if (why) count(why);
        explain(describeScan(result));
      }
    } catch {
      count("scan_failed");
      explain({ tone: "error", title: "That didn't go through", body: "Check your signal, then scan the stand again." });
    }
  };

  if (!perm) return <View style={s.fill} />;

  const titleTop = insets.top + 60;
  const frameTop = Math.min(titleTop + 114, height - insets.bottom - VIEW_H - 110);

  return (
    <View style={s.fill}>
      {perm.granted ? (
        <CameraView style={StyleSheet.absoluteFill} facing="back" barcodeScannerSettings={{ barcodeTypes: ["qr"] }} onBarcodeScanned={busy || trouble ? undefined : onCode} />
      ) : null}
      <View style={[StyleSheet.absoluteFill, { backgroundColor: perm.granted ? "rgba(5,4,4,0.42)" : colors.black }]} pointerEvents="none" />

      <View pointerEvents="none" style={[s.frame, { top: frameTop }]}>
        <Animated.View style={[{ position: "absolute", left: -90, top: -70 }, flare]}>
          <Halo width={VIEW_W + 180} height={VIEW_H + 140} />
        </Animated.View>
        <Animated.View style={corners}>
          <Viewfinder opacity={perm.granted ? 1 : 0.5} />
        </Animated.View>
      </View>

      {perm.granted ? (
        <>
          <Txt v="display" accessibilityRole="header" numberOfLines={2} adjustsFontSizeToFit style={[s.words, { top: titleTop, height: 80 }]}>
            {atClub ? `You're at\n${atClub.name}` : "Scan the stand\nat the desk"}
          </Txt>
          <Animated.View key={busy ? "busy" : "look"} entering={fade(0, 260)} style={[s.words, { top: frameTop + VIEW_H + 26 }]}>
            <Txt accessibilityLiveRegion="polite" style={{ fontSize: 17, lineHeight: 24, textAlign: "center" }}>{busy ? "Bagging it…" : "Point at the stand on the desk"}</Txt>
          </Animated.View>
        </>
      ) : null}

      <Pressable onPress={close} accessibilityRole="button" accessibilityLabel="Close the scanner" hitSlop={8} style={[s.close, { top: insets.top + 8 }]}>
        <Glass radius={23} style={s.closeIn}>
          <Close color={colors.white} size={22} />
        </Glass>
      </Pressable>

      <Lift
        open={!perm.granted}
        onClose={close}
        onDone={() => (perm.canAskAgain ? ask() : Linking.openSettings().catch(() => {}))}
        title={"PadelHunt needs\nyour camera"}
        done={perm.canAskAgain ? "Turn on camera" : "Open Settings"}
      >
        <Txt style={{ fontSize: 17, lineHeight: 24, color: "#E3D8D1", marginTop: -8, marginBottom: 18 }}>{noWidow("It's only used to read the stand. Nothing is recorded.")}</Txt>
      </Lift>
      <ScanTrouble msg={trouble} onRetry={again} onLeave={close} />
    </View>
  );
}

const s = StyleSheet.create({
  fill: { flex: 1, backgroundColor: colors.black },
  frame: { position: "absolute", left: "50%", marginLeft: -VIEW_W / 2, width: VIEW_W, height: VIEW_H },
  words: { position: "absolute", left: 24, right: 24, textAlign: "center", alignItems: "center" },
  close: { position: "absolute", right: 16, zIndex: 3 },
  closeIn: { width: 46, height: 46, alignItems: "center", justifyContent: "center" },
});
