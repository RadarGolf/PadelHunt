import { useLocalSearchParams, router } from "expo-router";
import { useEffect, useRef } from "react";
import { ActivityIndicator, View } from "react-native";
import { collect } from "@/lib/scanflow";
import { Txt } from "@/ui/kit";
import { colors } from "@/theme";

/** A stand scanned with the phone's own camera opens the app here (universal / app link). */
export default function StandLink() {
  const { slug, code } = useLocalSearchParams<{ slug: string; code: string }>();
  const done = useRef(false);
  useEffect(() => {
    if (done.current) return;
    done.current = true;
    if (!/^[a-z0-9-]{1,120}$/.test(slug ?? "") || !/^[A-Za-z0-9_-]{12,64}$/.test(code ?? "")) {
      router.replace("/home");
      return;
    }
    collect(slug, code).catch(() => router.replace("/home"));
  }, [slug, code]);
  return (
    <View style={{ flex: 1, backgroundColor: colors.black, alignItems: "center", justifyContent: "center", gap: 12 }}>
      <ActivityIndicator color={colors.orange} />
      <Txt v="h2">Bagging it…</Txt>
    </View>
  );
}
