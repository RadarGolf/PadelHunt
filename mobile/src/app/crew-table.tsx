import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { Pressable, View } from "react-native";
import { useUserId } from "@/lib/auth";
import { getCrewBoard, getRivals, type CrewBoard, type Rival } from "@/lib/compete";
import { Count, gapLine, matchWhen, place, placeLine } from "@/lib/compete-words";
import { useLoad } from "@/lib/data";
import { openTab } from "@/lib/nav";
import { londonToday } from "@/lib/streak";
import { colors, fonts } from "@/theme";
import { ChevronRight, Face } from "@/ui/club";
import { CrewBadge } from "@/ui/CrewBadge";
import { Board, HeatPage, MatchRow, PairCard, ShareGlass, Split, Switch, Versus } from "@/ui/compete";
import { FriendsIcon, TrophyIcon } from "@/ui/icons";
import { Button, ErrorNote, Loading, Txt, tap } from "@/ui/kit";
import { Card, Label, Row, Rule } from "@/ui/Page";
import { LineUp, SAND, SOFT } from "@/ui/plan";
import { noWidow } from "@/ui/quest";
import { SharePreview, type Moment } from "@/ui/SharePicture";

type Tab = "crew" | "rivals";
const TABS = [["crew", "Crew"], ["rivals", "Rivals"]] as const;

/** Who's best inside your Crew, and every Rival you've got. */
export default function CrewTableScreen() {
  const params = useLocalSearchParams<{ show?: Tab }>();
  const uid = useUserId();
  const [tab, setTab] = useState<Tab>(params.show === "rivals" ? "rivals" : "crew");
  const board = useLoad(() => (uid ? getCrewBoard() : Promise.resolve(null)), [uid]);
  const rivals = useLoad(() => (uid ? getRivals() : Promise.resolve(null)), [uid]);
  const [share, setShare] = useState<Moment | null>(null);
  const b = board.data;
  const r = rivals.data;

  // Coming back from a match, the numbers may have moved.
  const again = useRef(false);
  const { reload: reloadBoard } = board;
  const { reload: reloadRivals } = rivals;
  useFocusEffect(
    useCallback(() => {
      if (again.current) {
        reloadBoard();
        reloadRivals();
      }
      again.current = true;
    }, [reloadBoard, reloadRivals]),
  );
  // Last Season's end opens by itself, once.
  const ended = !!b?.ended;
  const showed = useRef(false);
  useEffect(() => {
    if (!ended || showed.current) return;
    showed.current = true;
    router.push("/season-end");
  }, [ended]);

  const load = tab === "crew" ? board : rivals;
  const none = !board.loading && !board.error && !b;
  const me = b?.rows.find((x) => x.me);
  const top = r?.[0];
  const moment: Moment | null =
    tab === "crew"
      ? me && b?.played
        ? { kind: "place", place: place(me.rank), of: "Crew table", line: b.crew.name, sub: placeLine(b.rows) }
        : null
      : top && b
        ? { kind: "fixture", us: b.crew.name, them: top.crew.name, score: [top.ours, top.theirs], people: b.rows.slice(0, 3) }
        : null;

  return (
    <>
      <HeatPage
        home="/crew"
        mid={<Switch options={TABS} value={tab} onPick={setTab} />}
        right={moment ? <ShareGlass label="Share the table" onPress={() => setShare(moment)} /> : undefined}
        bar={
          none ? (
            <Button label="Start a Crew" onPress={() => openTab("/crew")} style={{ borderRadius: 28 }} />
          ) : tab === "crew" ? (
            <Button label="Start a Crew Match" onPress={() => router.push("/start-match")} style={{ borderRadius: 28 }} />
          ) : (
            <Button label={r?.length ? "Challenge a new Crew" : "Challenge a Crew"} onPress={() => router.push("/challenge")} style={{ borderRadius: 28 }} />
          )
        }
      >
        {load.error ? <ErrorNote message={load.error} onRetry={load.reload} /> : null}
        {load.loading && !load.data ? <Loading /> : null}
        {none ? (
          <Txt v="title" style={{ textAlign: "center", marginTop: 60 }}>
            {noWidow("Tables start with a Crew")}
          </Txt>
        ) : tab === "crew" ? (
          b ? b.played ? <CrewView b={b} /> : <Empty b={b} /> : null
        ) : r && b ? (
          r.length ? <RivalsView r={r} /> : <NoRival b={b} />
        ) : null}
      </HeatPage>
      {share ? <SharePreview moment={share} onClose={() => setShare(null)} /> : null}
    </>
  );
}

const TILES = [["3", "for a win"], ["1", "for a draw"], ["0", "for a loss"]] as const;

/** Before the first score: your Crew, and what a match is worth. */
const Empty = ({ b }: { b: CrewBoard }) => (
  <View style={{ alignItems: "center" }}>
    <LineUp people={b.rows} height={280} tappable={false} />
    <Txt v="display" style={{ fontSize: 30, lineHeight: 35, marginTop: 18, textAlign: "center" }} accessibilityRole="header">
      Who’s best in your Crew?
    </Txt>
    <Txt style={{ color: SOFT, textAlign: "center", marginTop: 8 }}>{"Play each other, add the score\nand your table starts here."}</Txt>
    <View style={{ flexDirection: "row", gap: 10, marginTop: 30 }}>
      {TILES.map(([n, l]) => (
        <View key={n} style={{ flex: 1, alignItems: "center" }} accessible accessibilityLabel={`${n} points ${l}`}>
          <Txt style={{ fontFamily: fonts.display, fontSize: 34, lineHeight: 40 }}>{n}</Txt>
          <Txt style={{ fontSize: 15, color: SOFT }}>{l}</Txt>
        </View>
      ))}
    </View>
    {b.recent.length ? <Recent b={b} /> : null}
  </View>
);

const Recent = ({ b }: { b: CrewBoard }) => (
  <View style={{ alignSelf: "stretch" }}>
    <Label>Latest matches</Label>
    <View style={{ gap: 8 }}>
      {b.recent.slice(0, 5).map((m) => (
        <MatchRow key={m.id} m={m} today={londonToday()} />
      ))}
    </View>
  </View>
);

function CrewView({ b }: { b: CrewBoard }) {
  const me = b.rows.find((x) => x.me);
  const line = placeLine(b.rows);
  const faded = b.rows.some((r) => r.form.some((f) => !f.counts));
  return (
    <>
      {me ? (
        <View style={{ alignItems: "center", marginBottom: 20 }}>
          <Txt style={{ fontFamily: fonts.display, fontSize: 64, lineHeight: 72, letterSpacing: -3 }} accessibilityRole="header">
            {me.played ? place(me.rank) : "Not in yet"}
          </Txt>
          {me.played && line ? <Txt style={{ fontFamily: fonts.bodySemi, fontSize: 17, marginTop: 2 }}>{line}</Txt> : null}
          <Txt style={{ fontSize: 15, color: SOFT }}>Best six from your last 10</Txt>
        </View>
      ) : null}
      <Board rows={b.rows} after={(r) => `${r.played} played`} onPick={(r) => (r.me ? router.push("/crew-record") : router.push({ pathname: "/head/[handle]", params: { handle: r.handle } }))} />
      {faded ? <Txt style={{ fontSize: 15, color: SAND, textAlign: "center", marginTop: 18 }}>Faded results don’t count.</Txt> : null}
      {b.recent.length ? <Recent b={b} /> : null}
    </>
  );
}

function RivalsView({ r }: { r: Rival[] }) {
  const today = londonToday();
  return (
    <>
      <View style={{ alignItems: "center", marginBottom: 20 }}>
        <Txt v="display" style={{ fontSize: 30, lineHeight: 35 }} accessibilityRole="header">
          {Count(r.length, "Rival")}
        </Txt>
        <Txt style={{ fontSize: 15, color: SOFT }}>Your Crew’s points come first</Txt>
      </View>
      <View style={{ gap: 10 }}>
        {r.map((x) => {
          const line = x.next ? `Next match ${lowerDay(matchWhen(x.next, today))}` : x.played ? `${Count(x.played, "match", "matches")} played` : "No matches yet";
          return (
            <Pressable
              key={x.crew.id}
              onPress={() => {
                tap();
                router.push({ pathname: "/rival/[id]", params: { id: String(x.crew.id) } });
              }}
              accessibilityRole="button"
              accessibilityLabel={`${x.crew.name}. ${line}. ${x.ours} to ${x.theirs}. ${gapLine(x.ours, x.theirs)}`}
              style={({ pressed }) => ({ borderRadius: 28, backgroundColor: "#1C1210", padding: 16, paddingBottom: 18, transform: [{ scale: pressed ? 0.985 : 1 }] })}
            >
              <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
                <Face handle={x.crew.name} head={x.crew.people[0]?.head} size={42} ground="#7A3216" />
                <View style={{ flex: 1 }}>
                  <Txt style={{ fontFamily: fonts.bodySemi, fontSize: 16.5 }} numberOfLines={1}>
                    {x.crew.name}
                  </Txt>
                  <Txt style={{ fontSize: 14.5, color: SAND }}>{line}</Txt>
                </View>
                <CrewBadge level={x.crew.level} initials={x.crew.initials} size={40} small />
                <ChevronRight color={SAND} />
              </View>
              <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: 6, marginBottom: 8 }}>
                <Versus us={x.ours} them={x.theirs} size={30} />
                <Txt style={{ fontFamily: fonts.bodySemi, fontSize: 15 }}>{gapLine(x.ours, x.theirs)}</Txt>
              </View>
              <Split bare us={x.ours} them={x.theirs} />
            </Pressable>
          );
        })}
      </View>
    </>
  );
}
/** "Next match today at 7pm", but "Thursday" keeps its capital. */
const lowerDay = (t: string) => t.replace(/^(Today|Tonight|Tomorrow)/, (x) => x.toLowerCase());

/** No Rivals yet: two of you, and an empty place to fill. */
function NoRival({ b }: { b: CrewBoard }) {
  const two = [...b.rows].sort((a, c) => Number(c.me) - Number(a.me)).slice(0, 2);
  return (
    <View style={{ marginTop: 14 }}>
      <View style={{ flexDirection: "row", gap: 10 }}>
        <PairCard crew={b.crew.name} people={two} name={two.length > 1 ? `You and ${two[1]!.name?.split(/\s+/)[0] ?? two[1]!.handle}` : "You"} />
        <PairCard empty crew="" people={[]} name="Your first Rival" />
      </View>
      <Txt v="display" style={{ fontSize: 28, lineHeight: 33, marginTop: 44, textAlign: "center" }} accessibilityRole="header">
        Who are you taking on?
      </Txt>
      <Txt style={{ color: SOFT, textAlign: "center", marginTop: 8, marginBottom: 44 }}>{"Play another Crew once\nand they become a Rival."}</Txt>
      <Card>
        <Row front={<FriendsIcon color={colors.white} size={22} />} title="Every Rival has their own table" line="Only matches between you two count" />
        <Rule />
        <Row front={<TrophyIcon color={colors.white} size={22} />} title="Three points for a win" line="One for a draw" />
      </Card>
    </View>
  );
}
