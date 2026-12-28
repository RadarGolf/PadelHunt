import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from "react-native";
import { useUserId } from "@/lib/auth";
import { getQuestPlan, type FreeDay, type PlanClub, type QuestPlan, type Visit } from "@/lib/courts";
import { getQuests, useLoad, type Pin, type Quest } from "@/lib/data";
import { clubPins, photoOf, useNear } from "@/lib/near";
import { planGame } from "@/lib/plan";
import { cap, planProblem, weekday } from "@/lib/plan-words";
import { inWords } from "@/lib/visit";
import { awayLine, byDay, clubWhy, shortDay, visitWhy } from "@/lib/when-words";
import { colors, fonts } from "@/theme";
import { QuestCoin, questMetal } from "@/ui/coin";
import { Button, ErrorNote, Loading, Txt, tap } from "@/ui/kit";
import { Lift } from "@/ui/Lift";
import { Page, Small } from "@/ui/Page";
import { ClubRow, RowButton, SAND, SOFT, Tick } from "@/ui/plan";
import { goalOf, noWidow } from "@/ui/quest";
import { DayTile, Thumb } from "@/ui/when";

/** Works out which clubs on which of your free days would finish a quest, for you to change and keep. */
export default function QuestPlanScreen() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const uid = useUserId();
  const near = useNear();
  const quest = useLoad(async () => (await getQuests()).find((q) => q.slug === slug) ?? null, [slug, uid]);
  const load = useLoad(() => (uid && near.ready ? getQuestPlan(slug, near.at) : Promise.resolve(null)), [slug, uid, near.ready, near.at?.lat, near.at?.lng]);
  const pins = useLoad(clubPins);
  const p = load.data;
  if (p?.result === "ok" && p.visits.length) return <Plan key={p.visits.map((v) => v.day + v.club.slug).join()} p={p} q={quest.data} pins={pins.data} />;
  if (load.error || !p)
    return (
      <Page title="Your plan" home="/quests">
        {load.error ? <ErrorNote message={load.error} onRetry={load.reload} /> : <Loading />}
      </Page>
    );
  const [says, button, go] =
    p.result === "no_days"
      ? (["Tell us when you can play, and we’ll fit the clubs around it.", "Pick my free days", () => router.push("/free-days")] as const)
      : p.result === "no_place"
        ? (["We need to know where you start from. Pick a home town, or turn on location.", "Pick a home town", () => router.push("/home-town")] as const)
        : p.result === "no_clubs"
          ? (["There aren’t enough clubs near you for this one yet.", "See the map", () => router.dismissTo("/map")] as const)
          : ([p.result === "done" ? "You’ve already finished this one." : "This quest can’t be planned. Just play, and it’ll fill up.", "Back to the quest", () => router.back()] as const);
  return (
    <Page title="Your plan" home="/quests" bar={<Button label={button} onPress={go} style={{ borderRadius: 28 }} />}>
      <Txt style={{ fontSize: 18, lineHeight: 26, color: SOFT, marginTop: 10 }}>{noWidow(says)}</Txt>
    </Page>
  );
}

function Plan({ p, q, pins }: { p: Extract<QuestPlan, { result: "ok" }>; q: Quest | null; pins: Pin[] | null }) {
  const [visits, setVisits] = useState(p.visits);
  const [day, setDay] = useState<number | null>(null);
  const [swap, setSwap] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [wrong, setWrong] = useState<string | null>(null);
  const [added, setAdded] = useState<Set<string>>(new Set());
  const fresh = visits.filter((v) => !v.game_id && !added.has(v.day));
  const finish = p.finish ? visits.map((v) => v.day).sort().at(-1)! : null;
  const step = p.step && p.step !== "gold" ? cap(p.step) : p.step === "gold" ? "Gold" : null;
  const clubs = new Set(visits.map((v) => v.club.slug)).size;
  const total = visits.reduce((n, v) => n + (v.club.metres ?? 0), 0);
  const far = Math.round((2 * total) / 1609.344);
  const change = (i: number, to: Partial<Visit>) => setVisits((now) => now.map((v, n) => (n === i ? { ...v, ...to } : v)).sort((a, b) => a.starts_at.localeCompare(b.starts_at)));

  const add = async () => {
    setBusy(true);
    setWrong(null);
    const done = new Set(added);
    try {
      for (const v of fresh) {
        const r = await planGame({ club: v.club.slug, startsAt: v.starts_at, spots: 4, friendsCanSee: true, note: "", link: null }, []);
        const problem = planProblem(r.result);
        if (problem) return setWrong(problem);
        done.add(v.day);
      }
      tap("success");
      router.dismissTo("/calendar");
    } catch {
      setWrong(planProblem("failed"));
    } finally {
      // Whatever went in stays in, so a second try never adds a game twice.
      setAdded(done);
      setBusy(false);
    }
  };

  return (
    <>
      <Page
        title="Your plan"
        home="/quests"
        said={wrong}
        bar={fresh.length ? <Button label={fresh.length === 1 ? "Add the game to my calendar" : `Add ${inWords(fresh.length)} games to my calendar`} busy={busy} onPress={add} style={{ borderRadius: 28 }} /> : <Button label="See my calendar" onPress={() => router.dismissTo("/calendar")} style={{ borderRadius: 28 }} />}
      >
        <View style={{ flexDirection: "row", alignItems: "center", gap: 16, marginBottom: 20 }}>
          {q ? <QuestCoin slug={q.slug} metal={p.step ?? questMetal(q)} size={58} label={String(goalOf(q))} /> : <View style={{ width: 58, height: 58 }} />}
          <View style={{ flex: 1 }}>
            <Txt style={{ fontFamily: fonts.bodySemi, fontSize: 18 }}>{finish ? `${step ?? "Finished"} by ${shortDay(finish)}` : `Takes you to ${p.to} of ${p.target}`}</Txt>
            <Txt style={{ color: SOFT, fontSize: 15 }}>{`${cap(inWords(clubs))} ${clubs === 1 ? "club" : "clubs"}${total ? `, about ${far} ${far === 1 ? "mile" : "miles"} in all` : ""}`}</Txt>
          </View>
        </View>
        <View style={{ gap: 12 }}>
          {visits.map((v, i) => (
            <View key={`${v.day}${v.club.slug}`} style={{ flexDirection: "row", gap: 12 }}>
              <DayTile day={v.day} hot={!!v.game_id} />
              <View style={s.card}>
                <Pressable
                  onPress={() => {
                    tap();
                    if (v.game_id) router.push({ pathname: "/game/[id]", params: { id: v.game_id } });
                    else router.push({ pathname: "/club/[slug]", params: { slug: v.club.slug } });
                  }}
                  accessibilityRole="button"
                  accessibilityLabel={[v.club.name, awayLine(v.club.town, v.club.metres), visitWhy(v)].filter(Boolean).join(". ")}
                  style={{ flexDirection: "row", alignItems: "center", gap: 12 }}
                >
                  <Thumb photo={photoOf(pins, v.club.slug)} name={v.club.name} size={68} />
                  <View style={{ flex: 1 }}>
                    <Txt style={{ fontFamily: fonts.bodySemi, fontSize: 17 }} numberOfLines={2}>
                      {v.club.name}
                    </Txt>
                    <Txt style={{ fontSize: 14.5, color: SAND }} numberOfLines={1}>
                      {awayLine(v.club.town, v.club.metres)}
                    </Txt>
                    {visitWhy(v) ? <Txt style={{ fontFamily: fonts.bodySemi, fontSize: 14.5, marginTop: 2 }}>{visitWhy(v)}</Txt> : null}
                  </View>
                </Pressable>
                {v.game_id || added.has(v.day) ? null : (
                  <View style={{ flexDirection: "row", gap: 8, marginTop: 10 }}>
                    <View style={{ flex: 1 }}>
                      <RowButton label="Change day" says={`Change the day for ${v.club.name}`} onPress={() => setDay(i)} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <RowButton label="Swap club" says={`Swap ${v.club.name}`} onPress={() => setSwap(i)} />
                    </View>
                  </View>
                )}
              </View>
            </View>
          ))}
        </View>
        <Small left>These are only plans, so book each court with the club. You earn the XP when you scan in.</Small>
      </Page>
      <DayLift key={`d${day}`} v={day == null ? null : visits[day]!} days={p.days.filter((d) => (!finish || d.day <= finish) && !visits.some((v, n) => n !== day && v.day === d.day))} finish={finish} step={step} onClose={() => setDay(null)} onPick={(d) => { change(day!, { day: d.day, part: d.part, starts_at: d.starts_at, friends: d.friends }); setDay(null); }} />
      <SwapLift key={`s${swap}`} v={swap == null ? null : visits[swap]!} clubs={p.clubs.filter((c) => !visits.some((v) => v.club.slug === c.slug)).slice(0, 8)} step={step} pins={pins} onClose={() => setSwap(null)} onPick={(club) => { change(swap!, { club }); setSwap(null); }} />
    </>
  );
}

/** Keeps the last thing shown while the panel slides away. */
function useHeld<T>(v: T | null): T | null {
  const [held, setHeld] = useState(v);
  if (v && v !== held) setHeld(v);
  return v ?? held;
}

function DayLift({ v, days, finish, step, onClose, onPick }: { v: Visit | null; days: FreeDay[]; finish: string | null; step: string | null; onClose: () => void; onPick: (d: FreeDay) => void }) {
  const held = useHeld(v);
  const { height } = useWindowDimensions();
  const [at, setAt] = useState(v?.day ?? "");
  const rows = byDay(days);
  const chosen = rows.find((r) => r.day === at) ?? null;
  return (
    <Lift
      open={!!v}
      onClose={onClose}
      title="Pick another day"
      done="Add more free days"
      quiet
      tall
      onDone={() => {
        onClose();
        router.push("/free-days");
      }}
    >
      <Txt style={{ color: SOFT, marginTop: -12, marginBottom: 16 }}>{held ? `For ${[held.club.name, held.club.town].filter(Boolean).join(" in ")}` : ""}</Txt>
      <ScrollView style={{ maxHeight: height * 0.42 }} contentContainerStyle={{ gap: 10 }}>
        {rows.map((r) => (
          <Pressable
            key={r.day}
            onPress={() => {
              tap();
              setAt(r.day);
            }}
            accessibilityRole="radio"
            accessibilityState={{ checked: at === r.day }}
            accessibilityLabel={`${weekday(r.day)} ${shortDay(r.day)}. ${r.label}. ${r.line}`}
            style={[s.pick, at === r.day && { borderColor: colors.white }]}
          >
            <DayTile day={r.day} bare />
            <View style={{ flex: 1 }}>
              <Txt style={{ fontFamily: fonts.bodySemi, fontSize: 16.5 }}>{r.label}</Txt>
              <Txt style={{ fontSize: 14.5, color: SAND }}>{r.line}</Txt>
            </View>
            {at === r.day ? <Tick size={28} /> : null}
          </Pressable>
        ))}
      </ScrollView>
      <Txt style={{ fontSize: 14.5, color: SAND, marginTop: 14, marginBottom: 14 }}>{noWidow(finish ? `Any day up to ${shortDay(finish)} keeps you on track${step ? ` for ${step}` : ""}.` : "Any of these days works.")}</Txt>
      <Button label={chosen ? `Use ${weekday(chosen.day)}` : "Pick a day"} disabled={!chosen} onPress={() => chosen && onPick(chosen.slots[0]!)} style={{ borderRadius: 28 }} />
    </Lift>
  );
}

function SwapLift({ v, clubs, step, pins, onClose, onPick }: { v: Visit | null; clubs: PlanClub[]; step: string | null; pins: Pin[] | null; onClose: () => void; onPick: (c: PlanClub) => void }) {
  const held = useHeld(v);
  const { height } = useWindowDimensions();
  const [at, setAt] = useState<string | null>(null);
  const chosen = clubs.find((c) => c.slug === at) ?? null;
  const name = held?.club.name ?? "";
  return (
    <Lift open={!!v} onClose={onClose} title={`Swap ${name}`} done={`Keep ${name}`} quiet tall>
      <Txt style={{ color: SOFT, marginTop: -12, marginBottom: 16 }}>{noWidow(clubs.length ? `These all count towards ${step ?? "it"}.` : "There’s nowhere else near you that would count.")}</Txt>
      <ScrollView style={{ maxHeight: height * 0.46, marginBottom: 14 }} contentContainerStyle={{ gap: 10 }}>
        {clubs.map((c) => (
          <ClubRow key={c.slug} name={c.name} photo={photoOf(pins, c.slug)} line={awayLine(c.town, c.metres)} why={clubWhy(c)} picked={at === c.slug} onPress={() => setAt(c.slug)} />
        ))}
      </ScrollView>
      {clubs.length ? <Button label={chosen ? `Swap to ${chosen.name}` : "Pick a club"} disabled={!chosen} onPress={() => chosen && onPick(chosen)} style={{ borderRadius: 28 }} /> : null}
    </Lift>
  );
}

const s = StyleSheet.create({
  card: { flex: 1, borderRadius: 26, padding: 10, backgroundColor: colors.card },
  pick: { flexDirection: "row", alignItems: "center", gap: 10, minHeight: 74, paddingLeft: 14, paddingRight: 16, borderRadius: 26, borderWidth: 2, borderColor: "transparent", backgroundColor: "rgba(255,255,255,0.05)" },
});
