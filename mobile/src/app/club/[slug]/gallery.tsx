import { router } from "expo-router";
import { useState } from "react";
import { FlatList, Image, Modal, Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { Club } from "@/lib/data";
import { GOLD } from "@/ui/club";
import { PlayIcon } from "@/ui/club-icons";
import { ClubPage } from "@/ui/club-page";
import { Close } from "@/ui/icons";
import { Txt } from "@/ui/kit";
import { colors, fonts, radius } from "@/theme";

/** All of a club's photos (and its tour video on Gold), three to a row. Tap a photo for full screen. */
export default function GalleryScreen() {
  return <ClubPage plan>{(c) => <Gallery c={c} />}</ClubPage>;
}

function Gallery({ c }: { c: Club }) {
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const [open, setOpen] = useState<number | null>(null);
  const gap = 4;
  const tile = (width - 32 - gap * 2) / 3;
  const gold = c.plan === "gold";

  return (
    <>
      <FlatList
        data={c.photos}
        numColumns={3}
        keyExtractor={(p) => p.uri}
        columnWrapperStyle={{ gap }}
        contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: insets.bottom + 24, gap }}
        ListHeaderComponent={
          <View style={{ gap: 14, marginBottom: 10, marginTop: 10 }}>
            <Txt accessibilityRole="header" v="title">Photos{c.video ? " and video" : ""}</Txt>
            {c.video && gold ? (
              <Pressable accessibilityRole="button" accessibilityLabel={`Play the ${c.name} club tour`} onPress={() => router.push(`/club/${c.slug}/video` as never)}
                style={{ height: 200, borderRadius: radius.lg, overflow: "hidden", borderWidth: 1.5, borderColor: GOLD, backgroundColor: colors.panel2 }}>
                {c.photos[0] ? <Image source={{ uri: c.photos[0].uri }} style={StyleSheet.absoluteFill} blurRadius={6} accessibilityIgnoresInvertColors /> : null}
                <View style={[StyleSheet.absoluteFill, { backgroundColor: "rgba(0,0,0,0.45)", alignItems: "center", justifyContent: "center", gap: 10 }]}>
                  <View style={{ width: 64, height: 64, borderRadius: 32, backgroundColor: GOLD, alignItems: "center", justifyContent: "center" }}>
                    <PlayIcon size={26} color="#1D1404" />
                  </View>
                  <Txt style={{ fontFamily: fonts.bodyBold }}>
                    Club tour{c.video.seconds ? ` · ${Math.floor(c.video.seconds / 60)}:${String(Math.round(c.video.seconds % 60)).padStart(2, "0")}` : ""}
                  </Txt>
                </View>
              </Pressable>
            ) : null}
            <Txt v="mono">{c.photos.length} {c.photos.length === 1 ? "photo" : "photos"}</Txt>
          </View>
        }
        renderItem={({ item, index }) => (
          <Pressable accessibilityRole="imagebutton" accessibilityLabel={`Photo ${index + 1} of ${c.photos.length}, open full screen`} onPress={() => setOpen(index)}>
            <Image source={{ uri: item.uri }} style={{ width: tile, height: tile, borderRadius: 8, backgroundColor: colors.panel2 }} />
          </Pressable>
        )}
      />
      <Modal visible={open != null} animationType="fade" onRequestClose={() => setOpen(null)} supportedOrientations={["portrait"]}>
        <View style={{ flex: 1, backgroundColor: colors.black }}>
          <ScrollView horizontal pagingEnabled showsHorizontalScrollIndicator={false} contentOffset={{ x: (open ?? 0) * width, y: 0 }}>
            {c.photos.map((p, i) => (
              <Image key={p.uri} source={{ uri: p.uri }} style={{ width, height: "100%" }} resizeMode="contain" accessibilityLabel={`${c.name}, photo ${i + 1} of ${c.photos.length}`} />
            ))}
          </ScrollView>
          <Pressable onPress={() => setOpen(null)} accessibilityRole="button" accessibilityLabel="Close photo" style={[s.close, { top: insets.top + 8 }]}>
            <Close color={colors.white} size={22} />
          </Pressable>
        </View>
      </Modal>
    </>
  );
}

const s = StyleSheet.create({
  close: { position: "absolute", right: 16, width: 44, height: 44, borderRadius: 22, backgroundColor: "rgba(0,0,0,0.6)", borderWidth: 1, borderColor: "rgba(249,249,249,0.2)", alignItems: "center", justifyContent: "center" },
});
