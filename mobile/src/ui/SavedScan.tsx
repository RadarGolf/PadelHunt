import { router } from "expo-router";
import { useEffect } from "react";
import { AppState, StyleSheet, View } from "react-native";
import { useUserId } from "@/lib/auth";
import { clearOutcome, sendSaved, useSavedScans } from "@/lib/saved-scans";
import { showReveal } from "@/lib/scanflow";
import { colors } from "@/theme";
import { initialsOf, MetalCoin } from "./coin";
import { ScanFrameIcon } from "./club-icons";
import { OpenRow } from "./plan";

/** Sends saved scans when the app opens, when someone signs in, and every half minute while any are waiting. */
export function SendSavedScans() {
  const uid = useUserId();
  const waiting = useSavedScans().waiting.length > 0;
  useEffect(() => {
    if (!uid || !waiting) return;
    sendSaved();
    const every = setInterval(sendSaved, 30_000);
    const sub = AppState.addEventListener("change", (s) => {
      if (s === "active") sendSaved();
    });
    return () => {
      clearInterval(every);
      sub.remove();
    };
  }, [uid, waiting]);
  return null;
}

/** On Home: a scan still on the phone, then what came of it. Nothing at all the rest of the time. */
export function SavedScanRow() {
  const uid = useUserId();
  const { waiting, outcome } = useSavedScans();
  const mine = waiting.filter((x) => x.uid === uid);
  if (outcome) {
    const { result, why, slug, club } = outcome;
    return (
      <OpenRow
        front={why ? <Disc /> : <MetalCoin size={44} tier={null} initials={initialsOf(club)} club={slug} />}
        title={why ? "Your saved scan didn’t count" : "Your scan came through"}
        line={why ?? (result ? "See what you won" : `${club} is counted`)}
        hint={result ? "Opens what you won" : "Clears this"}
        onPress={() => {
          clearOutcome();
          if (result) {
            showReveal(slug, result);
            router.push("/reveal");
          }
        }}
      />
    );
  }
  if (!mine.length) return null;
  return <OpenRow front={<Disc />} title={mine.length === 1 ? "Your scan is safe" : `${mine.length} scans are safe`} line="Waiting for signal. Tap to try now" hint="Tries to send it" onPress={sendSaved} />;
}

const Disc = () => (
  <View style={s.disc}>
    <ScanFrameIcon color={colors.sand} size={22} />
  </View>
);

const s = StyleSheet.create({ disc: { width: 44, height: 44, borderRadius: 22, backgroundColor: "#2A211E", alignItems: "center", justifyContent: "center" } });
