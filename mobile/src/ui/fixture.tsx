import { LinearGradient } from "expo-linear-gradient";
import { useState } from "react";
import { StyleSheet, useWindowDimensions, View } from "react-native";
import type { CrewCard } from "@/lib/league";
import { clock, londonClock, londonIso } from "@/lib/plan-words";
import { londonToday } from "@/lib/streak";
import { shortDate } from "@/lib/when-words";
import { colors, fonts } from "@/theme";
import { DayPicker, TimePicker } from "./game";
import { Txt } from "./kit";
import { Card, Row } from "./Page";
import { ART, Hunter } from "./podium";
import { RowButton } from "./plan";
import { Thumb } from "./when";

/** Two crews facing off: yours in the light, theirs in the sand. Two hunters a side, everyone the same size. */
export function Versus({ us, them, top }: { us: CrewCard; them: CrewCard; top: number }) {
  const { width: W } = useWindowDimensions();
  const h = Math.min(330, W * 0.78);
  const tall = top + 88 + h;
  const spots = [0.16, 0.37, 0.635, 0.845];
  const people = [us.people[0], us.people[1], them.people[0], them.people[1]];
  // One hunter from a crew stands in the middle of their half.
  if (!people[1]) spots[0] = 0.26;
  if (!people[3]) spots[2] = 0.75;
  return (
    <View style={{ height: tall + 34 }}>
      <View style={{ position: "absolute", left: 0, top: 0, width: W / 2, height: tall, overflow: "hidden" }}>
        <LinearGradient colors={["#F16001", "#D23501", "#8F0A01"]} start={{ x: 0, y: 0 }} end={{ x: 0.9, y: 1 }} style={StyleSheet.absoluteFill} />
      </View>
      <View style={{ position: "absolute", left: W / 2, top: 0, width: W / 2, height: tall }}>
        <LinearGradient colors={["#B3A394", "#9A8A7C", "#5C5048"]} start={{ x: 1, y: 0 }} end={{ x: 0, y: 1 }} style={StyleSheet.absoluteFill} />
      </View>
      <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        {people.map((p, i) => (p ? <View key={`${i}${p.handle}`} style={{ position: "absolute", top: top + 70, left: W * spots[i]! - (h * ART) / 2 }}><Hunter handle={p.handle} full={p.full} height={h} /></View> : null))}
      </View>
      <LinearGradient pointerEvents="none" colors={["rgba(5,4,4,0)", colors.black]} style={{ position: "absolute", left: 0, right: 0, top: tall - 150, height: 151 }} />
      <View style={{ position: "absolute", left: 10, right: 10, bottom: 0, minHeight: 60, flexDirection: "row", alignItems: "center" }} accessible accessibilityRole="header" accessibilityLabel={`${us.name} against ${them.name}`}>
        <Txt style={s.name} numberOfLines={2}>
          {us.name}
        </Txt>
        <Txt v="win" style={{ width: 52, textAlign: "center", fontSize: 17, color: "#FFB27A" }}>
          vs
        </Txt>
        <Txt style={s.name} numberOfLines={2}>
          {them.name}
        </Txt>
      </View>
    </View>
  );
}

/** A fixture's date that can be changed: tap Change and the days and times open underneath. */
export function DateCard({ over, name, photo, iso, line, onClub, onWhen, clubLocked }: { over?: string; name: string | null; photo: string | null; iso: string | null; /** Shown in place of the date while nothing can change. */ line?: string; onClub?: () => void; onWhen?: (iso: string) => void; clubLocked?: boolean }) {
  const [open, setOpen] = useState(false);
  const at = iso ? londonClock(iso) : null;
  const when = iso ? `${shortDate(at!.day)} at ${clock(iso)}` : "Pick a day and a time";
  return (
    <Card style={{ paddingHorizontal: 10, paddingVertical: 2 }}>
      <Row
        front={<Thumb photo={photo} name={name ?? "?"} size={68} />}
        title={name ?? "Pick your home club"}
        line={[over, line ?? when].filter(Boolean).join("\n")}
        right={onWhen ? <RowButton label={open ? "Done" : iso ? "Change" : "Pick"} says={`Change the date at ${name ?? "home"}`} onPress={() => setOpen(!open)} /> : null}
      />
      {open && at && onWhen ? (
        <View style={{ gap: 14, paddingBottom: 14 }}>
          <DayPicker today={londonToday()} day={at.day} inset={52} onPick={(d) => onWhen(londonIso(d, at.time))} />
          <TimePicker time={at.time} inset={52} onPick={(t) => onWhen(londonIso(at.day, t))} />
          {clubLocked || !onClub ? null : <RowButton label="Pick a different club" onPress={onClub} />}
        </View>
      ) : null}
    </Card>
  );
}

const s = StyleSheet.create({
  name: { flex: 1, textAlign: "center", fontFamily: fonts.display, fontSize: 21, lineHeight: 25, letterSpacing: -0.5 },
});
