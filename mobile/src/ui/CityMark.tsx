import { StyleSheet, Text, View } from "react-native";
import { colors, fonts } from "@/theme";

/** City label for the zoomed-out map: name plus how many clubs are around it. Tapping it zooms in. */
export function CityMark({ name, clubs }: { name: string; clubs: number }) {
  return (
    <View style={s.wrap}>
      <Text style={s.name} numberOfLines={1}>
        {name.toUpperCase()}
      </Text>
      {clubs > 0 ? (
        <View style={s.pill}>
          <Text style={s.count}>
            {clubs} {clubs === 1 ? "club" : "clubs"}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

const s = StyleSheet.create({
  wrap: { alignItems: "center", paddingHorizontal: 4, paddingVertical: 2 },
  name: {
    color: colors.white,
    fontFamily: fonts.bodyBold,
    fontSize: 12,
    lineHeight: 15,
    letterSpacing: 1,
    textShadowColor: colors.black,
    textShadowRadius: 4,
  },
  pill: {
    marginTop: 3,
    paddingHorizontal: 7,
    paddingVertical: 1,
    borderRadius: 999,
    backgroundColor: "rgba(232,80,2,0.18)",
    borderWidth: 1,
    borderColor: colors.orange,
  },
  count: { color: colors.white, fontFamily: fonts.monoMedium, fontSize: 10, lineHeight: 14 },
});
