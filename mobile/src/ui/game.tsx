import { LinearGradient } from "expo-linear-gradient";
import * as Clipboard from "expo-clipboard";
import { useEffect, useMemo, useRef, useState, type ComponentRef } from "react";
import { FlatList, Image, Pressable, ScrollView, StyleSheet, TextInput, useWindowDimensions, View } from "react-native";
import type { FriendPick, Player } from "@/lib/plan";
import { addDays, callOf, cap, cleanLink, longDay, siteOf, timeLabel, TIMES, weekday } from "@/lib/plan-words";
import { inWords } from "@/lib/visit";
import { colors, fonts } from "@/theme";
import { Face } from "./club";
import { CheckIcon, Close, MinusIcon, PlusIcon, Search } from "./icons";
import { Button, Txt, tap } from "./kit";
import { Lift } from "./Lift";
import { Ribbed } from "./light";
import { PersonRow, RowButton, SAND, SearchBox, SOFT, Tick } from "./plan";
import { noWidow } from "./quest";

/** The photo at the top of a game, fading into the page. */
export function GamePhoto({ photo, height }: { photo: string | null; height: number }) {
  return (
    <View style={{ position: "absolute", left: 0, right: 0, top: 0, height, overflow: "hidden" }} pointerEvents="none">
      {photo ? <Image source={{ uri: photo }} style={StyleSheet.absoluteFill} resizeMode="cover" alt="" /> : <Ribbed />}
      <LinearGradient colors={["rgba(5,4,4,0.6)", "rgba(5,4,4,0.15)", colors.black]} locations={[0, 0.35, 0.97]} style={StyleSheet.absoluteFill} />
    </View>
  );
}

const WEEKS = 52;

/** Pick a day: this week first, and swipe for the ones after. */
export function DayPicker({ today, day, onPick, inset = 32 }: { today: string; day: string; onPick: (d: string) => void; /** What its page or card takes off the width of the screen. */ inset?: number }) {
  const width = useWindowDimensions().width - inset;
  const monday = addDays(today, -((new Date(`${today}T12:00:00Z`).getUTCDay() + 6) % 7));
  const weeks = useMemo(() => Array.from({ length: WEEKS }, (_, w) => Array.from({ length: 7 }, (_, i) => addDays(monday, w * 7 + i))), [monday]);
  const at = Math.max(0, weeks.findIndex((w) => w.includes(day)));
  const list = useRef<FlatList<string[]>>(null);
  // A game being changed can be weeks away: turn to its week once it's known.
  useEffect(() => {
    list.current?.scrollToIndex({ index: at, animated: false });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [at === 0]);
  return (
    <View>
      <Txt style={{ fontFamily: fonts.bodySemi, fontSize: 15, marginBottom: 9 }} accessibilityLiveRegion="polite">
        {longDay(day)}
      </Txt>
      <FlatList
        ref={list}
        data={weeks}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        initialScrollIndex={at}
        initialNumToRender={2}
        windowSize={3}
        getItemLayout={(_, i) => ({ length: width, offset: width * i, index: i })}
        keyExtractor={(w) => w[0]!}
        style={{ borderRadius: 26, backgroundColor: "rgba(26,19,17,0.92)" }}
        renderItem={({ item }) => (
          <View style={{ width, flexDirection: "row", gap: 4, padding: 6 }}>
            {item.map((d) => {
              const on = d === day;
              const gone = d < today;
              return (
                <Pressable
                  key={d}
                  disabled={gone}
                  onPress={() => {
                    tap();
                    onPick(d);
                  }}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: on, disabled: gone }}
                  accessibilityLabel={longDay(d)}
                  style={[s.day, on && { backgroundColor: colors.white }, gone && { opacity: 0.35 }]}
                >
                  <Txt style={{ fontFamily: fonts.bodyMedium, fontSize: 12.5, lineHeight: 16, color: on ? "#333" : "#CFC5BF" }}>{weekday(d, "short").slice(0, 1)}</Txt>
                  <Txt style={{ fontFamily: fonts.bodySemi, fontSize: 18, lineHeight: 23, color: on ? colors.black : colors.white }}>{Number(d.slice(8))}</Txt>
                </Pressable>
              );
            })}
          </View>
        )}
      />
    </View>
  );
}

const TIME_W = 68;
const GAP = 7;

/** Pick a start time, on the hour or the half. */
export function TimePicker({ time, onPick, inset = 32 }: { time: string; onPick: (t: string) => void; inset?: number }) {
  const width = useWindowDimensions().width - inset;
  const side = inset === 32 ? 16 : 10;
  const start = Math.max(0, TIMES.indexOf(time) * (TIME_W + GAP) - (width - TIME_W) / 2);
  const list = useRef<ComponentRef<typeof ScrollView>>(null);
  const placed = useRef(false);
  // A time that's already set can be off the edge, or not on the half hour at all.
  const times = TIMES.includes(time) ? TIMES : [...TIMES, time].sort();
  return (
    <ScrollView
      ref={list}
      horizontal
      showsHorizontalScrollIndicator={false}
      onContentSizeChange={() => {
        if (!placed.current) list.current?.scrollTo({ x: start, animated: false });
        placed.current = true;
      }}
      style={{ marginHorizontal: -side }}
      contentContainerStyle={{ gap: GAP, paddingHorizontal: side }}
      accessibilityRole="radiogroup"
      accessibilityLabel="Start time"
    >
      {times.map((t) => {
        const on = t === time;
        return (
          <Pressable
            key={t}
            onPress={() => {
              tap();
              onPick(t);
            }}
            accessibilityRole="radio"
            accessibilityState={{ checked: on }}
            accessibilityLabel={`${timeLabel(t)}${/m$/.test(timeLabel(t)) ? "" : Number(t.slice(0, 2)) < 12 ? "am" : "pm"}`}
            style={[s.time, on && { backgroundColor: colors.white }]}
          >
            <Txt style={{ fontFamily: fonts.bodySemi, fontSize: 15, color: on ? colors.black : colors.white }}>{timeLabel(t)}</Txt>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

/** Friends as faces: tap to invite. The last one opens the whole list. */
export function FacePicker({ people, picked, onToggle, onMore }: { people: Player[]; picked: Set<string>; onToggle: (handle: string) => void; onMore: () => void }) {
  return (
    <View style={{ flexDirection: "row", justifyContent: people.length > 3 ? "space-between" : "flex-start", gap: people.length > 3 ? 0 : 14 }}>
      {people.map((p) => {
        const on = picked.has(p.handle);
        return (
          <Pressable
            key={p.handle}
            onPress={() => {
              tap();
              onToggle(p.handle);
            }}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: on }}
            accessibilityLabel={callOf(p)}
            style={{ width: 64, alignItems: "center" }}
          >
            <View>
              <Face handle={p.handle} head={p.head} size={56} ground="#7A3216" style={{ opacity: on ? 1 : 0.45 }} />
              {on ? (
                <View style={{ position: "absolute", right: -3, bottom: -3 }}>
                  <Tick size={22} />
                </View>
              ) : null}
            </View>
            <Txt style={s.faceName} numberOfLines={1}>
              {callOf(p)}
            </Txt>
          </Pressable>
        );
      })}
      <Pressable
        onPress={() => {
          tap();
          onMore();
        }}
        accessibilityRole="button"
        accessibilityLabel="Search your friends"
        style={{ width: 64, alignItems: "center" }}
      >
        <View style={s.more}>
          <Search color={colors.white} size={22} />
        </View>
        <Txt style={s.faceName}>Search</Txt>
      </Pressable>
    </View>
  );
}

export function Stepper({ value, min, max, onChange, label, bare }: { value: number; min: number; max: number; onChange: (n: number) => void; label: string; /** Just the two buttons, for a time shown somewhere else. */ bare?: boolean }) {
  const btn = (to: number, says: string, icon: "minus" | "plus") => {
    const off = to < min || to > max;
    return (
      <Pressable
        disabled={off}
        onPress={() => {
          tap();
          onChange(to);
        }}
        accessibilityRole="button"
        accessibilityLabel={says}
        accessibilityState={{ disabled: off }}
        style={({ pressed }) => [s.step, { opacity: off ? 0.4 : pressed ? 0.75 : 1 }]}
      >
        {icon === "minus" ? <MinusIcon color={colors.white} size={20} /> : <PlusIcon color={colors.white} size={20} />}
      </Pressable>
    );
  };
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
      {btn(value - 1, `${bare ? "Earlier" : "Fewer"} ${label}`, "minus")}
      {bare ? null : (
        <Txt style={{ fontFamily: fonts.bodySemi, fontSize: 20, width: 26, textAlign: "center" }} accessibilityLiveRegion="polite">
          {value}
        </Txt>
      )}
      {btn(value + 1, `${bare ? "Later" : "More"} ${label}`, "plus")}
    </View>
  );
}

/** Everyone you could invite, with a search. */
export function FriendsLift({ open, title, people, picked, onToggle, onClose, onDone, done, busy, empty }: { open: boolean; title: string; people: FriendPick[]; picked: Set<string>; onToggle: (handle: string) => void; onClose: () => void; onDone?: () => void; done: string; busy?: boolean; empty: string }) {
  const { height } = useWindowDimensions();
  const [q, setQ] = useState("");
  const t = q.trim().toLowerCase().replace(/^@/, "");
  const shown = people.filter((p) => !t || p.handle.toLowerCase().includes(t) || (p.name ?? "").toLowerCase().includes(t));
  return (
    <Lift open={open} onClose={onClose} onDone={onDone} title={title} done={done} busy={busy} tall>
      {people.length ? (
        <>
          <SearchBox value={q} onChange={setQ} label="Search your friends" />
          <ScrollView style={{ maxHeight: height * 0.4, marginVertical: 10 }} keyboardShouldPersistTaps="handled">
            {shown.map((p) => {
              const on = picked.has(p.handle);
              return (
                <PersonRow key={p.handle} handle={p.handle} head={p.head} name={p.name} line={p.mate ? "In your Crew" : `@${p.handle}`}>
                  <RowButton label={on ? "Added" : "Add"} says={`${on ? "Take off" : "Add"} ${callOf(p)}`} lit={!on} onPress={() => onToggle(p.handle)} />
                </PersonRow>
              );
            })}
            {shown.length ? null : <Txt style={{ color: SOFT, textAlign: "center", paddingVertical: 20 }}>No friends by that name</Txt>}
          </ScrollView>
        </>
      ) : (
        <Txt style={s.lead}>{noWidow(empty)}</Txt>
      )}
    </Lift>
  );
}

/** Paste the booking link. Whole shared messages work too: the link is picked out of them. */
export function LinkLift({ open, link, onClose, onSave }: { open: boolean; link: string | null; onClose: () => void; onSave: (link: string | null) => void }) {
  const [typed, setTyped] = useState<string | null>(null);
  const text = typed ?? link ?? "";
  const clean = cleanLink(text);
  const shut = () => {
    setTyped(null);
    onClose();
  };
  const paste = async () => {
    const got = await Clipboard.getStringAsync().catch(() => "");
    if (got) setTyped(cleanLink(got) ?? got);
  };
  return (
    <Lift open={open} onClose={shut} title={link ? "Your booking link" : "Add the booking link"} done="Not now" quiet>
      <Txt style={s.lead}>{noWidow("Copy it from Playtomic or any booking site.")}</Txt>
      <View style={s.linkBox}>
        <TextInput
          value={text}
          // A whole message can be pasted; what stays in the box is just the link.
          onChangeText={(v) => setTyped(/\s/.test(v.trim()) ? (cleanLink(v) ?? v) : v)}
          placeholder="Paste the link here"
          placeholderTextColor="#8C827C"
          selectionColor={colors.orangeHot}
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="url"
          accessibilityLabel="Booking link"
          style={s.linkText}
        />
        {text ? (
          <Pressable onPress={() => setTyped("")} accessibilityRole="button" accessibilityLabel="Clear the link" style={s.clear}>
            <Close color={SAND} size={20} />
          </Pressable>
        ) : (
          <RowButton label="Paste" onPress={paste} />
        )}
      </View>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginTop: 12, marginBottom: 20, minHeight: 22 }} accessibilityLiveRegion="polite">
        {clean ? <CheckIcon color={SOFT} size={18} /> : null}
        <Txt style={{ fontSize: 15, color: SOFT, flex: 1 }}>{clean ? `This opens ${siteOf(clean)}` : text.trim() ? "That doesn’t look like a web link yet" : "They always start with https"}</Txt>
      </View>
      {/* An emptied box takes the link off the game. */}
      <Button
        label={link && !text.trim() ? "Take it off" : link ? "Save it" : "Add it"}
        disabled={!clean && !(link && !text.trim())}
        onPress={() => {
          onSave(clean);
          setTyped(null);
        }}
        style={{ borderRadius: 28 }}
      />
    </Lift>
  );
}

/** A line to everyone who's invited. */
export function NoteLift({ open, note, onClose, onSave }: { open: boolean; note: string; onClose: () => void; onSave: (note: string) => void }) {
  const [typed, setTyped] = useState<string | null>(null);
  const text = typed ?? note;
  return (
    <Lift
      open={open}
      onClose={() => {
        setTyped(null);
        onClose();
      }}
      title="Add a note"
      done="Save it"
      onDone={() => {
        onSave(text.trim().replace(/\s+/g, " "));
        setTyped(null);
      }}
    >
      <Txt style={s.lead}>Everyone you invite can read it.</Txt>
      <TextInput
        value={text}
        onChangeText={setTyped}
        placeholder="Who’s bringing the balls?"
        placeholderTextColor="#8C827C"
        selectionColor={colors.orangeHot}
        multiline
        maxLength={200}
        accessibilityLabel="Note"
        style={s.note}
      />
    </Lift>
  );
}

/** "Plan it and invite two". */
export const planLabel = (n: number) => (n ? `Plan it and invite ${n > 8 ? n : inWords(n)}` : "Plan it");
export const inviteLabel = (n: number) => (n ? `${cap("invite")} ${n > 8 ? n : inWords(n)}` : "Close");

const s = StyleSheet.create({
  day: { flex: 1, height: 62, borderRadius: 20, alignItems: "center", justifyContent: "center" },
  time: { width: TIME_W, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center", backgroundColor: "#2A211E" },
  faceName: { fontFamily: fonts.bodyMedium, fontSize: 14, marginTop: 7, textAlign: "center" },
  more: { width: 56, height: 56, borderRadius: 28, alignItems: "center", justifyContent: "center", backgroundColor: "#2A211E" },
  step: { width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center", backgroundColor: "#2A211E" },
  lead: { fontSize: 16, lineHeight: 23, color: SOFT, marginTop: -8, marginBottom: 16 },
  linkBox: { flexDirection: "row", alignItems: "center", gap: 8, height: 60, paddingLeft: 18, paddingRight: 8, borderRadius: 20, borderWidth: 2, borderColor: colors.white, backgroundColor: "#0C0807" },
  linkText: { flex: 1, minWidth: 0, height: 56, color: colors.white, fontFamily: fonts.body, fontSize: 17, outlineWidth: 0 },
  clear: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  note: { minHeight: 96, padding: 16, marginBottom: 14, borderRadius: 20, borderWidth: 2, borderColor: colors.white, backgroundColor: "#0C0807", color: colors.white, fontFamily: fonts.body, fontSize: 17, textAlignVertical: "top", outlineWidth: 0 },
});
