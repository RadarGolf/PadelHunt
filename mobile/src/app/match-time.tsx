import { router, useLocalSearchParams } from "expo-router";
import { useMemo, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { useUserId } from "@/lib/auth";
import { getMatch, getMatchFree, suggestTime, type Free } from "@/lib/compete";
import { againstLine, matchProblem, matchWhen, newForLine, pairName } from "@/lib/compete-words";
import { useLoad } from "@/lib/data";
import { clubPins, photoOf, useNear } from "@/lib/near";
import { addDays, addMonths, cap, clock, londonClock, londonIso, longDay, monthGrid, monthTitle, TIMES, weekday } from "@/lib/plan-words";
import { londonToday } from "@/lib/streak";
import { partOf, partTime } from "@/lib/when-words";
import { colors, fonts } from "@/theme";
import { ChevronRight } from "@/ui/club";
import { PairFaces, PickRow } from "@/ui/compete";
import { Stepper, TimePicker } from "@/ui/game";
import { CalendarIcon, ChevronLeft, ChevronOn } from "@/ui/icons";
import { Button, ErrorNote, Loading, Txt, tap } from "@/ui/kit";
import { Card, Label, Page, Row, Small } from "@/ui/Page";
import { RowButton, SAND } from "@/ui/plan";
import { DayTile, Thumb } from "@/ui/when";

const key = (f: Free) => `${f.day} ${f.part}`;

/** When and where: the times all four said they're free, or any day you like. */
export default function MatchTime() {
  const { id, club: chosen } = useLocalSearchParams<{ id: string; club?: string }>();
  const uid = useUserId();
  const today = londonToday();
  const load = useLoad(() => (uid ? Promise.all([getMatch(id), getMatchFree(id)]) : Promise.resolve(null)), [uid, id]);
  const pins = useLoad(clubPins);
  const near = useNear();
  const m = load.data?.[0] ?? null;
  const free = load.data?.[1] ?? null;
  const all = free?.all ?? [];
  const [slot, setSlot] = useState<string | null>(null);
  const [own, setOwn] = useState<boolean | null>(null);
  const [day, setDay] = useState<string | null>(null);
  const [time, setTime] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [wrong, setWrong] = useState<string | null>(null);

  // With nothing in common yet, go straight to the calendar.
  const choosing = own ?? !!(free && !all.length);
  const picked = all.find((f) => key(f) === slot) ?? all[0] ?? null;
  const was = m?.starts_at ? londonClock(m.starts_at) : null;
  const theDay = choosing ? (day ?? was?.day ?? addDays(today, 3)) : (picked?.day ?? today);
  const theTime = time ?? (choosing ? (was?.time ?? "19:00") : partTime(picked?.part ?? "evening"));
  const starts = londonIso(theDay, theTime);
  const slug = chosen ?? m?.club?.slug ?? near.homeClub?.slug ?? null;
  const club = pins.data?.find((p) => p.slug === slug) ?? null;
  const pick = () => router.push({ pathname: "/pick-club", params: { to: "/match-time", id } });

  const send = async () => {
    if (!club) return pick();
    setBusy(true);
    setWrong(null);
    const problem = matchProblem(await suggestTime(id, club.slug, starts).catch(() => "failed"));
    setBusy(false);
    if (problem) return setWrong(problem);
    tap("success");
    router.dismissTo({ pathname: "/match/[id]", params: { id } });
  };
  if (!m)
    return (
      <Page title="Pick a time" home="/compete">
        {load.error ? <ErrorNote message={load.error} onRetry={load.reload} /> : load.loading ? <Loading /> : <Txt style={{ color: SAND }}>This match isn’t yours to see.</Txt>}
      </Page>
    );
  const fresh = m.club?.slug === slug && m.club ? newForLine(m.club.new_for, m.club.new) : null;
  const where = (
    <>
      <Label>Where</Label>
      <Card style={{ paddingHorizontal: 10 }}>
        <Row front={club ? <Thumb photo={photoOf(pins.data, club.slug)} name={club.name} slug={club.slug} size={64} /> : <CalendarIcon color={SAND} />} title={club?.name ?? "Pick a club"} line={club ? [club.town, fresh?.toLowerCase()].filter(Boolean).join(", ") : "Anywhere you like"} right={<RowButton label={club ? "Change" : "Pick"} onPress={pick} />} />
      </Card>
    </>
  );
  const bar = <Button label={club ? `Suggest ${lower(matchWhen(starts, today))}` : "Pick a club"} busy={busy} onPress={send} style={{ borderRadius: 28 }} />;

  if (choosing)
    return (
      <Page title="Choose a time" home="/compete" said={wrong} bar={bar}>
        <Month today={today} day={theDay} free={all} onPick={setDay} />
        <Txt style={{ fontSize: 14.5, color: SAND, textAlign: "center", marginTop: 12 }}>{all.length ? "All four of you said you’re free" : "You haven’t all said when you’re free"}</Txt>
        <Card style={{ marginTop: 20 }}>
          <View style={{ flexDirection: "row", alignItems: "center", minHeight: 78 }}>
            <View style={{ flex: 1 }}>
              <Txt style={{ fontSize: 14.5, color: SAND }}>Start time</Txt>
              <Txt v="title">{clock(starts)}</Txt>
            </View>
            <TimeStep time={theTime} onChange={setTime} />
          </View>
        </Card>
        {free?.unsaid.length ? (
          <Card style={{ marginTop: 12 }}>
            <Row front={<PairFaces people={free.unsaid.slice(0, 2)} size={34} />} title={free.unsaid.length > 2 ? "Some of you haven’t said" : `${pairName(free.unsaid)} ${free.unsaid.length > 1 || free.unsaid[0]!.me ? "haven’t" : "hasn’t"} said`} line="We’ll ask if they can play" />
          </Card>
        ) : null}
        {where}
        {(free?.ours ?? []).some((f) => f.day === theDay && f.part === partOf(starts)) ? <Small>{`${pairName(m.us.players)} are free on ${weekday(theDay)} ${partOf(starts)}.`}</Small> : null}
        {all.length ? (
          <Pressable onPress={() => setOwn(false)} accessibilityRole="button" style={{ minHeight: 48, alignItems: "center", justifyContent: "center", marginTop: 10 }}>
            <Txt style={{ fontFamily: fonts.bodySemi }}>See when you’re all free</Txt>
          </Pressable>
        ) : null}
      </Page>
    );
  return (
    <Page title="Pick a time" sub={againstLine(m.us.players, m.them.players)} home="/compete" said={wrong} bar={bar}>
      <Label style={{ marginTop: 4 }}>When you’re all free</Label>
      <View style={{ gap: 10 }} accessibilityRole="radiogroup">
        {all.slice(0, 5).map((f) => (
          <PickRow
            key={key(f)}
            front={<DayTile day={f.day} bare />}
            title={cap(f.part)}
            line="All four are free"
            on={!!picked && key(picked) === key(f)}
            onPress={() => {
              setSlot(key(f));
              setTime(null);
            }}
          />
        ))}
        <PickRow
          role="button"
          front={
            <View style={{ width: 46, alignItems: "center" }}>
              <CalendarIcon color={colors.white} />
            </View>
          }
          title="Choose your own"
          line="Suggest any day and time"
          right={<ChevronRight color={SAND} />}
          onPress={() => setOwn(true)}
        />
      </View>
      <Label>What time</Label>
      <TimePicker key={picked ? key(picked) : ""} time={theTime} onPick={setTime} />
      {where}
      <Small>It’s set once all four of you say yes.</Small>
    </Page>
  );
}

const lower = (t: string) => t.replace(/^(Today|Tonight|Tomorrow)/, (x) => x.toLowerCase());

const TimeStep = ({ time, onChange }: { time: string; onChange: (t: string) => void }) => {
  const at = Math.max(0, TIMES.findIndex((t) => t >= time));
  return <Stepper value={at} min={0} max={TIMES.length - 1} onChange={(n) => onChange(TIMES[n]!)} label="start time" bare />;
};

/** One month at a time. A dot under the days all four are free. */
function Month({ today, day, free, onPick }: { today: string; day: string; free: Free[]; onPick: (d: string) => void }) {
  const [month, setMonth] = useState(day.slice(0, 7));
  const cells = useMemo(() => monthGrid(month), [month]);
  const good = new Set(free.map((f) => f.day));
  const first = today.slice(0, 7);
  const turn = (n: number, label: string, off: boolean) => (
    <Pressable
      disabled={off}
      onPress={() => {
        tap();
        setMonth(addMonths(month, n));
      }}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: off }}
      style={{ width: 44, height: 44, alignItems: "center", justifyContent: "center", opacity: off ? 0.35 : 1 }}
    >
      {n < 0 ? <ChevronLeft color={colors.white} size={20} /> : <ChevronOn color={colors.white} size={20} />}
    </Pressable>
  );
  return (
    <View style={{ borderRadius: 28, backgroundColor: colors.card, padding: 12, paddingTop: 8 }}>
      <View style={{ flexDirection: "row", alignItems: "center", paddingLeft: 8 }}>
        <Txt style={{ flex: 1, fontFamily: fonts.display, fontSize: 19 }} accessibilityRole="header">
          {monthTitle(month, today)}
        </Txt>
        {turn(-1, "The month before", month <= first)}
        {turn(1, "The next month", month >= addMonths(first, 5))}
      </View>
      <View style={{ flexDirection: "row", flexWrap: "wrap" }}>
        {["M", "T", "W", "T", "F", "S", "S"].map((d, i) => (
          <Txt key={`h${i}`} style={[s.cell, { height: 26, textAlign: "center", fontSize: 13, color: SAND }]}>
            {d}
          </Txt>
        ))}
        {cells.map((d, i) => {
          if (!d) return <View key={`e${i}`} style={s.cell} />;
          const gone = d < today;
          const on = d === day;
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
              accessibilityLabel={`${longDay(d)}${good.has(d) ? ", all four of you are free" : ""}`}
              style={s.cell}
            >
              <View style={[s.day, on && { backgroundColor: colors.white }]}>
                <Txt style={{ fontFamily: fonts.bodySemi, fontSize: 16.5, color: on ? colors.black : gone ? "#7C726C" : colors.white }}>{Number(d.slice(8))}</Txt>
              </View>
              {good.has(d) ? <View style={s.dot} /> : null}
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  cell: { width: `${100 / 7}%`, height: 46, alignItems: "center", justifyContent: "center" },
  day: { width: 42, height: 42, borderRadius: 21, alignItems: "center", justifyContent: "center" },
  dot: { position: "absolute", bottom: 3, width: 5, height: 5, borderRadius: 3, backgroundColor: colors.orangeHot },
});
