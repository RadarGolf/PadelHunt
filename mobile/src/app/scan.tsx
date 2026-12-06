import { CameraView, useCameraPermissions } from "expo-camera";
import { router } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, Platform, Pressable, StyleSheet, View } from "react-native";
import Animated, { FadeIn, useAnimatedStyle, useSharedValue, withSequence, withSpring, withTiming, Easing, withRepeat } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { parseStandQr } from "@/lib/qr";
import { collect } from "@/lib/scanflow";
import { askLocation, useAtClub } from "@/lib/where";
import { Close } from "@/ui/icons";
import { Button, Kicker, Panel, Txt, tap } from "@/ui/kit";
import { colors, fonts } from "@/theme";

const FRAME = 250;

export default function ScanScreen() {
  const insets = useSafeAreaInsets();
  const [perm, ask] = useCameraPermissions();
  const atClub = useAtClub();
  const [status, setStatus] = useState<"look" | "lock" | "busy" | "bad">("look");
  const [help, setHelp] = useState(false);
  const locked = useRef(false);
  const snap = useSharedValue(0);
  const laser = useSharedValue(0);

  useEffect(() => {
    askLocation();
    laser.set(withRepeat(withTiming(1, { duration: 1800, easing: Easing.inOut(Easing.quad) }), -1, true));
  }, [laser]);

  const corners = useAnimatedStyle(() => ({ transform: [{ scale: 1 - snap.value * 0.12 }] }));
  const beam = useAnimatedStyle(() => ({ transform: [{ translateY: laser.value * (FRAME - 4) }], opacity: 1 - snap.value }));

  const onCode = async ({ data }: { data: string }) => {
    if (locked.current) return;
    const stand = parseStandQr(data);
    if (!stand) {
      if (status !== "bad") {
        setStatus("bad");
        setTimeout(() => setStatus("look"), 2200);
      }
      return;
    }
    locked.current = true;
    setStatus("lock");
    tap("medium");
    snap.set(withSequence(withSpring(1, { damping: 14 }), withTiming(1)));
    setTimeout(() => setStatus("busy"), 260);
    try {
      await collect(stand.slug, stand.code);
    } catch {
      locked.current = false;
      setStatus("look");
      snap.set(withTiming(0));
    }
  };

  const close = () => (router.canGoBack() ? router.back() : router.replace("/map"));

  if (!perm) return <View style={s.fill} />;

  return (
    <View style={s.fill}>
      {perm.granted ? (
        <CameraView
          style={StyleSheet.absoluteFill}
          facing="back"
          barcodeScannerSettings={{ barcodeTypes: ["qr"] }}
          onBarcodeScanned={status === "look" || status === "bad" ? onCode : undefined}
        />
      ) : null}
      <View style={[StyleSheet.absoluteFill, { backgroundColor: perm.granted ? "rgba(0,0,0,0.35)" : colors.black }]} pointerEvents="none" />

      <View style={[s.top, { paddingTop: insets.top + 8 }]}>
        <Kicker style={{ color: colors.white }}>{atClub ? `You're at ${atClub.name}` : "Scanner"}</Kicker>
        <Pressable onPress={close} accessibilityRole="button" accessibilityLabel="Close scanner" hitSlop={14} style={s.close}>
          <Close color={colors.white} />
        </Pressable>
      </View>

      {perm.granted ? (
        <View style={s.center} pointerEvents="none">
          <Animated.View style={[{ width: FRAME, height: FRAME }, corners]}>
            {(["tl", "tr", "bl", "br"] as const).map((c) => (
              <View key={c} style={[s.corner, s[c], status === "lock" || status === "busy" ? s.cornerOn : null]} />
            ))}
            <Animated.View style={[s.laser, beam]} />
          </Animated.View>
          <Animated.View key={status} entering={FadeIn} style={{ marginTop: 28, alignItems: "center", gap: 8 }}>
            {status === "busy" ? <ActivityIndicator color={colors.orange} /> : null}
            <Txt v="h2" style={{ textAlign: "center" }}>
              {status === "busy" ? "Bagging it…" : status === "lock" ? "Got it" : status === "bad" ? "That's not a PadelHunt stand" : "Point at the club's QR stand"}
            </Txt>
            {status === "look" ? <Txt v="small" style={{ color: colors.white }}>It&apos;s on the desk or by the courts.</Txt> : null}
          </Animated.View>
        </View>
      ) : (
        <View style={[s.center, { paddingHorizontal: 24, gap: 14 }]}>
          <Txt v="title" style={{ textAlign: "center" }}>
            Let PadelHunt use the camera
          </Txt>
          <Txt v="small" style={{ textAlign: "center" }}>
            It&apos;s only used to read the club&apos;s QR stand. Nothing is recorded.
          </Txt>
          <Button label={perm.canAskAgain ? "Turn on camera" : "Open Settings"} style={{ alignSelf: "stretch" }} onPress={ask} />
        </View>
      )}

      <View style={[s.bottom, { paddingBottom: insets.bottom + 16 }]}>
        {help ? (
          <Panel style={{ gap: 8 }}>
            <Txt v="h2">Trouble scanning?</Txt>
            <Txt v="small">Hold steady about a hand&apos;s length away and make sure the whole code is in the frame.</Txt>
            <Txt v="small">
              If your location is off, the app gives you a short code to show at the desk so staff can confirm your visit.
            </Txt>
            {Platform.OS !== "web" ? null : <Txt v="small">Scanning works best in the phone app.</Txt>}
          </Panel>
        ) : (
          <Pressable onPress={() => setHelp(true)} accessibilityRole="button" style={{ alignSelf: "center", padding: 10 }}>
            <Txt style={{ fontFamily: fonts.bodySemi, color: colors.white, textDecorationLine: "underline" }}>Trouble?</Txt>
          </Pressable>
        )}
      </View>
    </View>
  );
}

const C = 46;
const s = StyleSheet.create({
  fill: { flex: 1, backgroundColor: colors.black },
  top: { position: "absolute", top: 0, left: 0, right: 0, flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingHorizontal: 20, zIndex: 2 },
  close: { width: 44, height: 44, borderRadius: 22, backgroundColor: "rgba(0,0,0,0.5)", alignItems: "center", justifyContent: "center" },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  corner: { position: "absolute", width: C, height: C, borderColor: "rgba(249,249,249,0.85)" },
  cornerOn: { borderColor: colors.orange },
  tl: { top: 0, left: 0, borderTopWidth: 4, borderLeftWidth: 4, borderTopLeftRadius: 18 },
  tr: { top: 0, right: 0, borderTopWidth: 4, borderRightWidth: 4, borderTopRightRadius: 18 },
  bl: { bottom: 0, left: 0, borderBottomWidth: 4, borderLeftWidth: 4, borderBottomLeftRadius: 18 },
  br: { bottom: 0, right: 0, borderBottomWidth: 4, borderRightWidth: 4, borderBottomRightRadius: 18 },
  laser: { position: "absolute", left: 12, right: 12, top: 0, height: 3, borderRadius: 2, backgroundColor: colors.orange, shadowColor: colors.orange, shadowOpacity: 0.9, shadowRadius: 10 },
  bottom: { position: "absolute", left: 16, right: 16, bottom: 0 },
});
