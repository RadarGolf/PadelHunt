import { router } from "expo-router";
import type { ReactNode } from "react";
import { Image, Pressable, StyleSheet, View } from "react-native";
import type { Court } from "@/lib/courts";
import type { ClubEvent } from "@/lib/events";
import { clock, gameWhen, weekday } from "@/lib/plan-words";
import { awayLine, courtWhen, eventWhy, friendsFree, goingLine, levelLine, priceLine } from "@/lib/when-words";
import { colors, fonts } from "@/theme";
import { ChevronRight } from "./club";
import { initialsOf, MetalCoin } from "./coin";
import { BoltIcon } from "./icons";
import { Txt, tap } from "./kit";
import { Ribbed } from "./light";
import { Hot, RoundIcon } from "./Page";
import { Faces, PhotoCard, SAND } from "./plan";
import { LitCard } from "./quest";


export const openCourt = (id: number) => router.push({ pathname: "/court/[id]", params: { id: String(id) } });
export const openEvent = (id: string) => router.push({ pathname: "/event/[id]", params: { id } });

/** A day on its own: "Sat 16". Hot when it's already in your calendar. */
export function DayTile({ day, hot, bare }: { day: string; hot?: boolean; bare?: boolean }) {
  const inside = (
    <>
      <Txt style={{ fontFamily: fonts.bodyMedium, fontSize: 13, lineHeight: 17, color: hot ? colors.white : SAND }}>{weekday(day, "short")}</Txt>
      <Txt style={{ fontFamily: fonts.bodySemi, fontSize: 20, lineHeight: 24 }}>{Number(day.slice(8))}</Txt>
    </>
  );
  return hot ? <Hot style={s.tile}>{inside}</Hot> : <View style={[s.tile, bare ? { width: 46 } : { backgroundColor: "#2A211E" }]}>{inside}</View>;
}

/** A club's photo in a row, with the day stamped on it when it matters. */
export function Thumb({ photo, name, slug, day, size = 90 }: { photo: string | null; name: string; slug: string; day?: string; size?: number }) {
  return (
    <View style={{ width: size, height: size, borderRadius: 18, overflow: "hidden", alignItems: "center", justifyContent: "center", backgroundColor: colors.panel2 }}>
      {photo ? (
        <Image source={{ uri: photo }} style={StyleSheet.absoluteFill} resizeMode="cover" alt="" />
      ) : (
        <>
          <Ribbed />
          {day ? null : <MetalCoin size={size * 0.55} tier={null} initials={initialsOf(name)} club={slug} />}
        </>
      )}
      {day ? (
        <View style={s.stamp}>
          <Txt style={{ fontFamily: fonts.bodySemi, fontSize: 12, lineHeight: 14, color: colors.black }}>{weekday(day, "short")}</Txt>
          <Txt style={{ fontFamily: fonts.bodyBold, fontSize: 16, lineHeight: 18, color: colors.black }}>{Number(day.slice(8))}</Txt>
        </View>
      ) : null}
    </View>
  );
}

function ListRow({ front, title, line, why, right, label, onPress }: { front: ReactNode; title: string; line: string; why: string | null; right?: ReactNode; label: string; onPress: () => void }) {
  return (
    <Pressable
      onPress={() => {
        tap();
        onPress();
      }}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [s.row, { transform: [{ scale: pressed ? 0.985 : 1 }] }]}
    >
      {front}
      <View style={{ flex: 1 }}>
        <Txt style={{ fontFamily: fonts.bodySemi, fontSize: 17, lineHeight: 22 }} numberOfLines={2}>
          {title}
        </Txt>
        <Txt style={{ fontSize: 14.5, color: SAND }} numberOfLines={1}>
          {line}
        </Txt>
        {why ? (
          <Txt style={{ fontFamily: fonts.bodySemi, fontSize: 14.5, marginTop: 3 }} numberOfLines={1}>
            {why}
          </Txt>
        ) : null}
      </View>
      {right}
    </Pressable>
  );
}

/** A court in the list. The first one gets its photo. */
export function CourtRow({ c, photo }: { c: Court; photo: string | null }) {
  const price = priceLine(c.price);
  const line = awayLine(c.club.name, c.metres);
  const why = c.friends.length ? friendsFree(c.friends.length) : !c.club.canScan ? null : c.bagged ? "You’ve bagged this one" : "New club for you";
  const title = `${clock(c.startsAt)}, ${c.minutes} minutes`;
  return <ListRow front={<Thumb photo={photo} name={c.club.name} slug={c.club.slug} />} title={title} line={line} why={why} right={price ? <Txt style={{ fontFamily: fonts.bodySemi, fontSize: 18 }}>{price}</Txt> : null} label={[title, line, why, price].filter(Boolean).join(". ")} onPress={() => openCourt(c.id)} />;
}
export function CourtCard({ c, photo }: { c: Court; photo: string | null }) {
  const price = priceLine(c.price);
  const when = `${clock(c.startsAt)} for ${c.minutes} minutes`;
  return (
    <PhotoCard photo={photo} height={222} label={[when, c.club.name, awayLine(c.club.town, c.metres), price, c.friends.length ? friendsFree(c.friends.length) : null].filter(Boolean).join(". ")} hint="Opens the court" onPress={() => openCourt(c.id)}>
      <View style={{ flexDirection: "row", alignItems: "flex-end", gap: 12 }}>
        <View style={{ flex: 1 }}>
          <Txt style={{ fontFamily: fonts.bodySemi, fontSize: 15 }}>{when}</Txt>
          <Txt v="title" style={{ marginTop: 3 }} numberOfLines={2}>
            {c.club.name}
          </Txt>
          <Txt style={{ fontSize: 15, marginTop: 2 }}>{awayLine(c.club.town, c.metres)}</Txt>
        </View>
        {price ? <Txt style={{ fontFamily: fonts.display, fontSize: 24, lineHeight: 28 }}>{price}</Txt> : null}
      </View>
      {c.friends.length ? (
        <View style={{ flexDirection: "row", alignItems: "center", gap: 10, marginTop: 12 }}>
          <Faces people={c.friends} size={32} ring="#1C0D08" max={3} />
          <Txt style={{ fontFamily: fonts.bodySemi, fontSize: 15 }}>{friendsFree(c.friends.length)}</Txt>
        </View>
      ) : null}
    </PhotoCard>
  );
}

/** An event in a list. At the club's own page the club is a given, so the time takes its place. */
export function EventRow({ e, photo, at = "list" }: { e: ClubEvent; photo: string | null; at?: "list" | "club" }) {
  const line = at === "club" ? `${clock(e.startsAt)}, ${levelLine(e.level).toLowerCase()}` : awayLine(e.club.name, e.metres);
  const why = eventWhy(e, at);
  return <ListRow front={<Thumb photo={photo} name={e.club.name} slug={e.club.slug} day={e.day} />} title={e.title} line={line} why={why} label={`${weekday(e.day)} ${Number(e.day.slice(8))}. ${[e.title, line, why].join(". ")}`} onPress={() => openEvent(e.id)} />;
}
export function EventCard({ e, photo, today }: { e: ClubEvent; photo: string | null; today: string }) {
  const going = goingLine(e.friends);
  const when = gameWhen(today, e.day, e.startsAt);
  return (
    <PhotoCard photo={photo} height={236} label={["Featured", e.title, when, e.club.name, going].filter(Boolean).join(". ")} hint="Opens the event" onPress={() => openEvent(e.id)}>
      <View style={s.badge}>
        <Txt style={{ fontFamily: fonts.bodySemi, fontSize: 14 }}>Featured</Txt>
      </View>
      <Txt style={{ fontFamily: fonts.bodySemi, fontSize: 15 }}>{when}</Txt>
      <Txt v="title" style={{ marginTop: 3 }} numberOfLines={2}>
        {e.title}
      </Txt>
      <Txt style={{ fontSize: 15, marginTop: 2 }}>{[e.club.name, e.club.town].filter(Boolean).join(", ")}</Txt>
      {going ? (
        <View style={{ flexDirection: "row", alignItems: "center", gap: 10, marginTop: 12 }}>
          <Faces people={e.friends} size={32} ring="#1C0D08" max={2} />
          <Txt style={{ fontFamily: fonts.bodySemi, fontSize: 15, flex: 1 }} numberOfLines={1}>
            {going}
          </Txt>
        </View>
      ) : null}
    </PhotoCard>
  );
}

/** Courts going soon, as one lit row. */
export function BoltRow({ title, line, onPress }: { title: string; line: string; onPress: () => void }) {
  return (
    <Pressable
      onPress={() => {
        tap();
        onPress();
      }}
      accessibilityRole="button"
      accessibilityLabel={`${title}. ${line}`}
      style={({ pressed }) => ({ transform: [{ scale: pressed ? 0.985 : 1 }] })}
    >
      <LitCard share={0.5} style={{ flexDirection: "row", alignItems: "center", gap: 14, minHeight: 78, paddingLeft: 16, paddingRight: 18, borderRadius: 26 }}>
        <RoundIcon hot>
          <BoltIcon color={colors.white} />
        </RoundIcon>
        <View style={{ flex: 1 }}>
          <Txt style={{ fontFamily: fonts.bodySemi, fontSize: 16.5 }} numberOfLines={1}>
            {title}
          </Txt>
          <Txt style={{ fontSize: 14.5, color: "#EBD9CD" }} numberOfLines={1}>
            {line}
          </Txt>
        </View>
        <ChevronRight color={colors.white} />
      </LitCard>
    </Pressable>
  );
}
export const courtBolt = (c: Court, today: string): [string, string] => {
  const when = courtWhen(c.startsAt, today);
  return [`Court free ${when.charAt(0).toLowerCase()}${when.slice(1)}`, [`${c.minutes} minutes`, priceLine(c.price)].filter(Boolean).join(", ")];
};

const s = StyleSheet.create({
  tile: { width: 50, height: 58, borderRadius: 18, alignItems: "center", justifyContent: "center" },
  stamp: { position: "absolute", left: 6, top: 6, minWidth: 35, paddingHorizontal: 5, paddingVertical: 3, borderRadius: 11, alignItems: "center", backgroundColor: colors.white },
  row: { flexDirection: "row", alignItems: "center", gap: 14, minHeight: 110, padding: 10, paddingRight: 16, borderRadius: 26, backgroundColor: colors.card },
  badge: { position: "absolute", right: 14, top: 14, height: 32, paddingHorizontal: 13, borderRadius: 16, justifyContent: "center", backgroundColor: "rgba(20,8,5,0.82)" },
});
