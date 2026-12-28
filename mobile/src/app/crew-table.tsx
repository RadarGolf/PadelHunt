import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useUserId } from "@/lib/auth";
import { useLoad } from "@/lib/data";
import { openHunter } from "@/lib/hunter";
import { answerCrewScore, dropCrewScore, getCrewTable, getRivals, type CrewMatch, type CrewTable, type Rivals } from "@/lib/league";
import { fixturesLine, headLine, leagueProblem, pairName, place, placeLine, rivalLine } from "@/lib/league-words";
import { openTab } from "@/lib/nav";
import { callOf } from "@/lib/plan-words";
import { shortDate, shortDay } from "@/lib/when-words";
import { colors, fonts } from "@/theme";
import { ChevronRight, Face, GlassButton, PinnedBar } from "@/ui/club";
import { ShareIcon } from "@/ui/icons";
import { Button, ErrorNote, Loading, Txt, tap } from "@/ui/kit";
import { Lift } from "@/ui/Lift";
import { Heat } from "@/ui/light";
import { BackGlass, Card, Label, Row, Rule, Small } from "@/ui/Page";
import { LineUp, RowButton, SAND, SOFT } from "@/ui/plan";
import { noWidow } from "@/ui/quest";
import { SharePreview, type Moment } from "@/ui/SharePicture";
import { Table } from "@/ui/table";

type Tab = "crew" | "rivals";

/** Who's top inside your crew, and your crew against the others you've played. */
export default function CrewTableScreen() {
  const params = useLocalSearchParams<{ show?: Tab }>();
  const insets = useSafeAreaInsets();
  const uid = useUserId();
  const [tab, setTab] = useState<Tab>(params.show === "rivals" ? "rivals" : "crew");
  const crew = useLoad(() => (uid ? getCrewTable() : Promise.resolve(null)), [uid]);
  const rivals = useLoad(() => (uid ? getRivals() : Promise.resolve(null)), [uid]);
  const [share, setShare] = useState<Moment | null>(null);
  const [later, setLater] = useState(false);
  const t = crew.data;
  const r = rivals.data;

  // Last season's end opens by itself, once.
  const ended = !!t?.ended;
  const showed = useRef(false);
  useEffect(() => {
    if (!ended || showed.current) return;
    showed.current = true;
    router.push("/season-end");
  }, [ended]);

  const me = t?.rows.find((x) => x.me);
  const us = r?.rows.find((x) => x.us);
  const started = !!t && (t.played > 0 || t.recent.length > 0);
  const moment: Moment | null =
    tab === "crew"
      ? me && t && t.played
        ? { kind: "place", place: place(me.rank), of: "Crew table", line: t.crew, sub: placeLine(t.rows) }
        : null
      : us && r && r.rows.length > 1
        ? { kind: "place", place: place(us.rank), of: "Rivals", line: us.name, sub: rivalLine(r.rows) }
        : null;
  const load = tab === "crew" ? crew : rivals;
  const none = !load.loading && !load.error && (tab === "crew" ? !t : !r);

  const bar = none ? (
    <Button label="Go to your crew" onPress={() => openTab("/crew")} style={{ borderRadius: 28 }} />
  ) : tab === "crew" ? (
    started ? (
      <Button label="Add a score" onPress={() => router.push("/crew-score")} style={{ borderRadius: 28 }} />
    ) : t ? (
      <>
        <Button label="Plan a crew game" onPress={() => router.push({ pathname: "/plan", params: { who: t.rows.filter((x) => !x.me).slice(0, 3).map((x) => x.handle).join(",") } })} style={{ borderRadius: 28 }} />
        <Button kind="secondary" label="Add a score" onPress={() => router.push("/crew-score")} style={{ borderRadius: 28 }} />
      </>
    ) : null
  ) : r?.captain ? (
    <Button label="Challenge a crew" onPress={() => router.push("/challenge")} style={{ borderRadius: 28 }} />
  ) : null;

  return (
    <View style={{ flex: 1, backgroundColor: colors.black }}>
      <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + (bar ? 190 : 40) }}>
        <Heat height={insets.top + 600} at={0.2} />
        <View style={{ paddingTop: insets.top + 74, paddingHorizontal: 16 }}>
          {load.error ? <ErrorNote message={load.error} onRetry={load.reload} /> : null}
          {load.loading && !load.data ? <Loading /> : null}
          {none ? (
            <Txt v="title" style={{ textAlign: "center", marginTop: 60 }}>
              {noWidow("Tables start with a crew. Make one, or join a friend’s.")}
            </Txt>
          ) : null}
          {tab === "crew" && t ? started ? <CrewView t={t} reload={crew.reload} /> : <Empty t={t} /> : null}
          {tab === "rivals" && r ? <RivalsView r={r} /> : null}
        </View>
      </ScrollView>
      <View pointerEvents="box-none" style={{ position: "absolute", top: insets.top + 10, left: 16, right: 16, flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
        <BackGlass to="/crew" />
        <Switch tab={tab} onPick={setTab} />
        {moment ? (
          <GlassButton label="Share the table" onPress={() => setShare(moment)}>
            <ShareIcon color={colors.white} />
          </GlassButton>
        ) : (
          <View style={{ width: 48 }} />
        )}
      </View>
      {bar ? (
        <PinnedBar>
          <View style={{ flex: 1, gap: 10 }}>{bar}</View>
        </PinnedBar>
      ) : null}
      {t?.toAnswer[0] ? (
        <AnswerLift
          key={t.toAnswer[0].id}
          m={t.toAnswer[0]}
          open={tab === "crew" && !later && !ended}
          onClose={() => setLater(true)}
          onDone={() => {
            crew.reload();
          }}
        />
      ) : null}
      {share ? <SharePreview moment={share} onClose={() => setShare(null)} /> : null}
    </View>
  );
}

function Switch({ tab, onPick }: { tab: Tab; onPick: (t: Tab) => void }) {
  return (
    <View style={s.track} accessibilityRole="tablist">
      {(["crew", "rivals"] as const).map((t) => (
        <Pressable
          key={t}
          onPress={() => {
            tap();
            onPick(t);
          }}
          accessibilityRole="tab"
          accessibilityState={{ selected: t === tab }}
          style={[s.seg, t === tab && { backgroundColor: colors.white }]}
        >
          <Txt style={{ fontFamily: fonts.bodySemi, fontSize: 15.5, color: t === tab ? colors.black : colors.white }}>{t === "crew" ? "Crew" : "Rivals"}</Txt>
        </Pressable>
      ))}
    </View>
  );
}

function Big({ rank, line, ends }: { rank: number; line: string | null; ends: string }) {
  return (
    <View style={{ alignItems: "center", marginBottom: 22 }}>
      <Txt style={{ fontFamily: fonts.display, fontSize: 66, lineHeight: 74, letterSpacing: -3 }} accessibilityRole="header">
        {place(rank)}
      </Txt>
      {line ? <Txt style={{ fontFamily: fonts.bodySemi, fontSize: 17, marginTop: 4 }}>{line}</Txt> : null}
      <Txt style={{ fontSize: 15, color: SOFT }}>{`Season ends ${shortDay(ends)}`}</Txt>
    </View>
  );
}

const TILES = [
  ["3", "for a win"],
  ["1", "for a draw"],
  ["0", "for a loss"],
] as const;
const Tiles = () => (
  <View style={{ flexDirection: "row", gap: 10, marginTop: 28 }}>
    {TILES.map(([n, l]) => (
      <View key={n} style={{ flex: 1, alignItems: "center" }} accessible accessibilityLabel={`${n} points ${l}`}>
        <Txt style={{ fontFamily: fonts.display, fontSize: 36, lineHeight: 42 }}>{n}</Txt>
        <Txt style={{ fontSize: 15, color: SOFT }}>{l}</Txt>
      </View>
    ))}
  </View>
);

const Empty = ({ t }: { t: CrewTable }) => (
  <View style={{ alignItems: "center" }}>
    <LineUp people={t.rows} height={290} tappable={false} />
    <Txt v="display" style={{ fontSize: 30, lineHeight: 35, marginTop: 18, textAlign: "center" }} accessibilityRole="header">
      Who’s best in your crew?
    </Txt>
    <Txt style={{ color: SOFT, textAlign: "center", marginTop: 10, maxWidth: 270 }}>{noWidow("Play each other, add the score and your table starts here.")}</Txt>
    <Tiles />
  </View>
);

const setsLine = (m: CrewMatch) => m.sets.map(([a, b]) => `${a}-${b}`).join(", ");

function CrewView({ t, reload }: { t: CrewTable; reload: () => void }) {
  const me = t.rows.find((x) => x.me);
  const [mine, setMine] = useState<CrewMatch | null>(null);
  const [busy, setBusy] = useState(false);
  const drop = async () => {
    setBusy(true);
    await dropCrewScore(mine!.id).catch(() => false);
    setBusy(false);
    setMine(null);
    reload();
  };
  return (
    <>
      {me ? <Big rank={me.rank} line={t.played ? placeLine(t.rows) : "Waiting for the first score"} ends={t.season.ends} /> : null}
      <Table who="Hunter" rows={t.rows.map((r) => ({ key: r.handle, rank: r.rank, name: callOf(r), head: r.head, ours: r.me, w: r.w, d: r.d, l: r.l, pts: r.pts, onPress: r.me ? undefined : () => openHunter(r.handle) }))} />
      <Small>Win with your partner and you both get 3. A draw is 1 each and a loss is 0.</Small>
      {t.recent.length ? (
        <>
          <Label>Latest scores</Label>
          <Card>
            {t.recent.slice(0, 6).map((m, i) => {
              const [first, verb, second] = m.result === "lost" ? [m.them, "beat", m.us] : [m.us, m.result === "won" ? "beat" : "drew with", m.them];
              const wait = !m.counts;
              return (
                <View key={m.id}>
                  {i ? <Rule /> : null}
                  <Row
                    title={`${pairName(first)} ${verb} ${pairName(second).replace(/^You/, "you")}`}
                    line={`${setsLine(m)}, ${shortDate(m.day)}`}
                    right={wait ? <Txt style={{ fontSize: 14.5, color: SAND }}>Waiting</Txt> : null}
                    onPress={wait && m.mine ? () => setMine(m) : undefined}
                    hint="Take this score back"
                  />
                </View>
              );
            })}
          </Card>
        </>
      ) : null}
      <Lift open={!!mine} onClose={() => setMine(null)} title="Waiting for them" done="Leave it" quiet>
        <Txt style={{ color: SOFT, marginTop: -8, marginBottom: 18 }}>{noWidow("It counts once they agree, or a day after you sent it. If you got it wrong, take it back and add it again.")}</Txt>
        <Button label="Take it back" busy={busy} onPress={drop} style={{ borderRadius: 28 }} />
      </Lift>
    </>
  );
}

function RivalsView({ r }: { r: Rivals }) {
  const us = r.rows.find((x) => x.us);
  const played = r.rows.length > 1;
  return (
    <>
      {played && us ? (
        <>
          <Big rank={us.rank} line={rivalLine(r.rows)} ends={r.season.ends} />
          <Table who="Crew" rows={r.rows.map((x) => ({ key: String(x.id), rank: x.rank, name: x.name, head: x.face?.head ?? null, ours: x.us, w: x.w, d: x.d, l: x.l, pts: x.pts }))} />
        </>
      ) : (
        <View style={{ alignItems: "center", paddingTop: 60, paddingBottom: 30 }}>
          <Txt v="display" style={{ fontSize: 30, lineHeight: 35, textAlign: "center" }} accessibilityRole="header">
            Find your rivals
          </Txt>
          <Txt style={{ color: SOFT, textAlign: "center", marginTop: 10, maxWidth: 290 }}>{noWidow("Play another crew and your table starts here. Every match is worth points.")}</Txt>
          <Tiles />
        </View>
      )}
      {r.heads.length ? (
        <>
          <Label>Head to head</Label>
          <Card>
            {r.heads.map((h, i) => (
              <View key={h.crew.id}>
                {i ? <Rule /> : null}
                <Row
                  front={<Face handle={h.crew.name} head={h.crew.people[0]?.head} size={46} ground="#7A3216" />}
                  title={h.crew.name}
                  line={headLine(h.us, h.them)}
                  right={r.captain ? <RowButton label="Rematch" says={`Challenge ${h.crew.name} again`} onPress={() => router.push({ pathname: "/challenge", params: { crew: String(h.crew.id) } })} /> : null}
                />
              </View>
            ))}
          </Card>
        </>
      ) : null}
      <Card style={{ marginTop: 14 }}>
        <Row title="Fixtures" line={fixturesLine(r.coming, r.toAnswer)} right={<ChevronRight color={SAND} />} onPress={() => router.push("/fixtures")} />
      </Card>
      {r.captain ? null : <Small>Your captain sends the challenges, so tell them who you want to play.</Small>}
    </>
  );
}

const WHY = { won: "So you win, 3 points each.", lost: "So they win, 3 points each.", draw: "So it’s a draw, 1 point each." } as const;

/** Someone added a score with you on the other side of the net. */
function AnswerLift({ m, open, onClose, onDone }: { m: CrewMatch; open: boolean; onClose: () => void; onDone: () => void }) {
  const [busy, setBusy] = useState(false);
  const [wrong, setWrong] = useState<string | null>(null);
  const by = [...m.them, ...m.us].find((p) => p.handle === m.added_by);
  const pts = (won: boolean) => (m.result === "draw" ? "1 point" : won ? "3 points" : "0 points");
  const yes = async () => {
    setBusy(true);
    const problem = leagueProblem(await answerCrewScore(m.id).catch(() => "failed"));
    setBusy(false);
    if (problem) return setWrong(problem);
    tap("success");
    onDone();
  };
  const level = m.sets.filter(([a, b]) => a > b).length;
  const why = m.result === "draw" && level === 1 && m.sets.length === 2 ? "One set each, so it’s a draw." : WHY[m.result];
  return (
    <Lift
      open={open}
      onClose={onClose}
      title="A score to check"
      head={
        <View style={{ flexDirection: "row", alignItems: "center", gap: 13, marginBottom: 16 }}>
          {by ? <Face handle={by.handle} head={by.head} size={48} ground="#7A3216" /> : null}
          <View style={{ flex: 1 }}>
            <Txt v="title" accessibilityRole="header">{`${by ? callOf(by) : "They"} added a score`}</Txt>
            <Txt style={{ fontSize: 15 }}>{`${shortDate(m.day)}, ${m.club.name}`}</Txt>
          </View>
        </View>
      }
      done="Fix the score"
      quiet
      onDone={() => {
        onClose();
        router.push({ pathname: "/crew-score", params: { match: String(m.id) } });
      }}
    >
      <View style={s.score}>
        {([[m.them, 1, m.result === "lost"], [m.us, 0, m.result === "won"]] as const).map(([p, side, won], i) => (
          <View key={side}>
            {i ? <Rule /> : null}
            <View style={{ flexDirection: "row", alignItems: "center", minHeight: 60 }} accessible accessibilityLabel={`${pairName(p)}, ${m.sets.map((x) => x[side]).join(", ")}. ${pts(won)}`}>
              <Txt style={{ flex: 1, fontFamily: fonts.bodySemi, fontSize: 16 }} numberOfLines={2}>
                {pairName(p)}
              </Txt>
              {m.sets.map((x, n) => (
                <Txt key={n} style={{ width: 32, textAlign: "center", fontFamily: fonts.bodySemi, fontSize: 20 }}>
                  {x[side]}
                </Txt>
              ))}
              <Txt style={{ width: 72, textAlign: "right", fontFamily: fonts.bodySemi, fontSize: 14.5 }}>{pts(won)}</Txt>
            </View>
          </View>
        ))}
      </View>
      <Txt style={{ fontSize: 14.5, lineHeight: 21, color: SAND, marginTop: 12, marginBottom: 16 }}>{noWidow(`${why} We’ll count it tomorrow if nobody objects.`)}</Txt>
      {wrong ? <Txt accessibilityRole="alert" style={{ textAlign: "center", marginBottom: 12 }}>{noWidow(wrong)}</Txt> : null}
      <Button label="That’s right" busy={busy} onPress={yes} style={{ borderRadius: 28 }} />
    </Lift>
  );
}

const s = StyleSheet.create({
  track: { flexDirection: "row", padding: 4, borderRadius: 27, backgroundColor: "rgba(40,14,4,0.72)" },
  seg: { height: 44, paddingHorizontal: 20, borderRadius: 22, alignItems: "center", justifyContent: "center" },
  score: { borderRadius: 24, paddingHorizontal: 16, backgroundColor: "rgba(255,255,255,0.06)" },
});
