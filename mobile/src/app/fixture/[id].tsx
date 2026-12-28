import { router, useLocalSearchParams } from "expo-router";
import { useState, type ReactNode } from "react";
import { Linking, Pressable, ScrollView, Share, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useUserId } from "@/lib/auth";
import { useLoad } from "@/lib/data";
import { answerChallenge, askCrewToFixture, cancelFixture, getFixture, joinFixture, scoreFixture, type Fixture, type FixtureDate } from "@/lib/league";
import { courtsLine, leagueProblem } from "@/lib/league-words";
import { clubPins, photoOf, useNear } from "@/lib/near";
import { useNow } from "@/lib/now";
import { addDays, cap, clock, firstPick, londonClock, londonIso } from "@/lib/plan-words";
import { resultWords } from "@/lib/share-words";
import { londonToday } from "@/lib/streak";
import { countClub } from "@/lib/usage";
import { inWords } from "@/lib/visit";
import { shortDate, shortDay } from "@/lib/when-words";
import { colors, fonts } from "@/theme";
import { Face, GlassButton, PinnedBar } from "@/ui/club";
import { DateCard, Versus } from "@/ui/fixture";
import { ShareIcon } from "@/ui/icons";
import { Button, ErrorNote, Loading, Txt, tap } from "@/ui/kit";
import { Lift } from "@/ui/Lift";
import { Heat } from "@/ui/light";
import { BackGlass, Card, Page, Row, Rule, Small } from "@/ui/Page";
import { Faces, LineUp, RowButton, SAND, SOFT } from "@/ui/plan";
import { noWidow } from "@/ui/quest";
import { SharePreview } from "@/ui/SharePicture";
import { Thumb } from "@/ui/when";

const dayOf = (d: FixtureDate) => (d.startsAt ? londonClock(d.startsAt).day : null);
const COURT = ["Court one", "Court two", "Court three", "Court four"];

/** One match against another crew, from the challenge to the final score. */
export default function FixtureScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const uid = useUserId();
  const load = useLoad(() => (uid ? getFixture(id) : Promise.resolve(null)), [id, uid]);
  const f = load.data;
  if (!f)
    return (
      <Page title="Fixture" home="/fixtures">
        {load.error ? <ErrorNote message={load.error} onRetry={load.reload} /> : load.loading ? <Loading /> : <Txt style={{ color: SOFT }}>{noWidow("This fixture isn’t your crew’s, or it’s been called off.")}</Txt>}
      </Page>
    );
  if (f.status === "on" && f.dates.every((d) => d.points && d.counts)) return <FullTime f={f} />;
  if (f.status === "asked") return <Challenge key={f.dates.map((d) => d.startsAt).join()} f={f} reload={load.reload} />;
  return <On f={f} reload={load.reload} />;
}

function Stage({ f, right, bar, said, children }: { f: Fixture; right?: ReactNode; bar?: ReactNode; said?: string | null; children: ReactNode }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={{ flex: 1, backgroundColor: colors.black }}>
      <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + (bar ? 190 : 40) }}>
        <Versus us={f.us} them={f.them} top={insets.top} />
        <View style={{ paddingHorizontal: 16, paddingTop: 24, gap: 10 }}>{children}</View>
      </ScrollView>
      <View pointerEvents="box-none" style={{ position: "absolute", top: insets.top + 10, left: 16, right: 16, flexDirection: "row", justifyContent: "space-between" }}>
        <BackGlass to="/fixtures" />
        {right}
      </View>
      {bar || said ? (
        <PinnedBar>
          <View style={{ flex: 1, gap: 10 }}>
            {said ? (
              <Txt accessibilityRole="alert" style={{ textAlign: "center" }}>
                {noWidow(said)}
              </Txt>
            ) : null}
            {bar}
          </View>
        </PinnedBar>
      ) : null}
    </View>
  );
}

/** Asked, and waiting for one of the captains. */
function Challenge({ f, reload }: { f: Fixture; reload: () => void }) {
  const params = useLocalSearchParams<{ club?: string }>();
  const pins = useLoad(clubPins);
  const near = useNear();
  const today = londonToday();
  const mine = f.dates.find((d) => d.home) ?? null;
  const theirs = f.dates.find((d) => !d.home) ?? null;
  const decide = f.ourTurn && f.captain;
  const slug = params.club ?? mine?.club?.slug ?? near.homeClub?.slug ?? null;
  const club = pins.data?.find((p) => p.slug === slug) ?? null;
  // Two weeks after their date, unless there's one already.
  const [home, setHome] = useState(() => mine?.startsAt ?? londonIso(theirs?.startsAt ? addDays(dayOf(theirs)!, 14) : addDays(firstPick(today), 14), "14:00"));
  const [away, setAway] = useState(theirs?.startsAt ?? null);
  const [other, setOther] = useState(false);
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<string | null>(null);
  const pick = () => router.push({ pathname: "/pick-club", params: { to: "/fixture/[id]", id: f.id } });

  const run = async (go: () => Promise<string>) => {
    setBusy(true);
    setSaid(null);
    const r = await go().catch(() => "failed");
    setBusy(false);
    const problem = leagueProblem(r);
    if (problem) return setSaid(problem);
    tap("success");
    if (r === "declined" || r === "off") return router.canGoBack() ? router.back() : router.replace("/fixtures");
    setOther(false);
    reload();
  };
  const ours = mine ? { club: slug ?? undefined, startsAt: home } : undefined;
  const answer = (a: "accept" | "decline" | "dates") => {
    if (a !== "decline" && mine && !slug) return pick();
    run(() => answerChallenge(f.id, a, a === "decline" ? undefined : ours, a === "dates" && away && away !== theirs?.startsAt ? away : undefined));
  };

  const need = f.courts * 2;
  const courts = `${cap(inWords(f.courts))} ${f.courts === 1 ? "court" : "courts"}${f.twoDates ? " each time" : ""}, so you need ${inWords(need)} players.`;
  // Only worth saying while the dates are the ones they've marked against.
  const free = f.dates.every((d) => d.startsAt) && f.bothFree ? ` ${cap(inWords(f.bothFree))} of your crew ${f.bothFree === 1 ? "is" : "are"} free${f.twoDates ? " on both dates" : ""}.` : "";
  const bar = decide ? (
    other ? (
      <>
        <Button label="Send other dates" busy={busy} onPress={() => answer("dates")} style={{ borderRadius: 28 }} />
        <Button kind="secondary" label="Keep their dates" disabled={busy} onPress={() => setOther(false)} style={{ borderRadius: 28 }} />
      </>
    ) : (
      <>
        <Button label="Accept the challenge" busy={busy} onPress={() => answer("accept")} style={{ borderRadius: 28 }} />
        <View style={{ flexDirection: "row", gap: 10 }}>
          <Button kind="secondary" label="Other dates" disabled={busy} onPress={() => setOther(true)} style={{ flex: 1, borderRadius: 28 }} />
          <Button kind="secondary" label="Not this time" disabled={busy} onPress={() => answer("decline")} style={{ flex: 1, borderRadius: 28 }} />
        </View>
      </>
    )
  ) : f.captain ? (
    <Button kind="secondary" label="Take it back" busy={busy} onPress={() => run(() => cancelFixture(f.id))} style={{ borderRadius: 28 }} />
  ) : undefined;

  return (
    <Stage f={f} bar={bar} said={said}>
      {theirs ? (
        <DateCard
          over={theirs.startsAt ? "Away, they book this one" : "Away, their choice"}
          name={theirs.club?.name ?? "Their home club"}
          photo={theirs.club ? photoOf(pins.data, theirs.club.slug) : null}
          iso={decide && other ? away : theirs.startsAt}
          line={theirs.startsAt ? undefined : "They’ll pick the date"}
          onWhen={decide && other && theirs.startsAt ? setAway : undefined}
          clubLocked
        />
      ) : null}
      {mine ? (
        <DateCard
          over={decide && !mine.startsAt ? "Home, your choice" : "Home, you book this one"}
          name={decide ? (club?.name ?? mine.club?.name ?? null) : (mine.club?.name ?? "Your home club")}
          photo={slug ? photoOf(pins.data, slug) : null}
          iso={decide ? home : mine.startsAt}
          onClub={pick}
          onWhen={decide ? setHome : undefined}
        />
      ) : null}
      <Small left>{f.ourTurn ? (decide ? `${courts}${free}` : "Your captain decides on this one.") : `Waiting for ${f.them.name} to answer.`}</Small>
    </Stage>
  );
}

/** It's happening: who's in, who books, and the score when it's played. */
function On({ f, reload }: { f: Fixture; reload: () => void }) {
  const pins = useLoad(clubPins);
  const now = useNow();
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<string | null>(null);
  const [off, setOff] = useState(false);
  const [later, setLater] = useState(false);
  const on = f.status === "on";
  const need = f.courts * 2;
  const next = f.dates.find((d) => !d.points && d.startsAt && Date.parse(d.startsAt) > now) ?? null;
  const toScore = f.dates.find((d) => !d.points && d.startsAt && Date.parse(d.startsAt) <= now) ?? null;
  const check = f.captain ? f.dates.find((d) => d.weAnswer) : undefined;
  const room = next ? need - next.players.length : 0;

  const run = async (go: () => Promise<string>) => {
    setBusy(true);
    setSaid(null);
    const problem = leagueProblem(await go().catch(() => "failed"));
    setBusy(false);
    if (problem) setSaid(problem);
    else tap("success");
    reload();
  };
  const askCrew = async () => {
    setBusy(true);
    const n = await askCrewToFixture(next!.id).catch(() => null);
    setBusy(false);
    setSaid(n == null ? "Couldn’t ask them. Try again." : n ? `Asked ${inWords(n)} of your crew.` : "Everyone in your crew’s already been asked.");
  };
  const share = () =>
    Share.share({ message: `${f.us.name} against ${f.them.name}\n${f.dates.filter((d) => d.startsAt).map((d) => `${shortDate(dayOf(d)!)}, ${clock(d.startsAt!)}, ${d.club?.name ?? ""}`).join("\n")}` }).catch(() => {});

  return (
    <>
      <Stage
        f={f}
        said={said}
        right={
          on ? (
            <GlassButton label="Share the fixture" onPress={share}>
              <ShareIcon color={colors.white} />
            </GlassButton>
          ) : null
        }
        bar={
          on && f.captain && toScore ? (
            <Button label="Add the score" onPress={() => router.push({ pathname: "/fixture-score", params: { id: f.id, date: String(toScore.id) } })} style={{ borderRadius: 28 }} />
          ) : on && next && !next.coming && room > 0 ? (
            <Button label="I’m in" busy={busy} onPress={() => run(() => joinFixture(next.id, true))} style={{ borderRadius: 28 }} />
          ) : undefined
        }
      >
        {on ? null : <Txt style={{ color: SOFT, textAlign: "center", marginBottom: 8 }}>{f.status === "off" ? "This one’s been called off." : "This challenge wasn’t taken up."}</Txt>}
        {f.dates.map((d) => {
          const at = d.startsAt!;
          const past = Date.parse(at) <= now;
          return (
            <Card key={d.id} style={{ paddingHorizontal: 10, paddingVertical: 2 }}>
              <Row
                front={<Thumb photo={d.club ? photoOf(pins.data, d.club.slug) : null} name={d.club?.name ?? "?"} size={68} />}
                title={d.club?.name ?? "Club to pick"}
                line={`${d.home ? "Home" : "Away"}, ${at ? `${shortDate(dayOf(d)!)}\n${clock(at)}, ` : ""}${d.home ? `${inWords(f.courts)} ${f.courts === 1 ? "court" : "courts"}` : d.club?.new && !d.points ? "a new club for you" : (d.club?.town ?? "")}`}
                right={
                  d.points ? (
                    <View style={{ alignItems: "flex-end", paddingRight: 8 }}>
                      <Txt style={{ fontFamily: fonts.bodySemi, fontSize: 18 }}>{`${d.points[0]} to ${d.points[1]}`}</Txt>
                      {d.counts ? null : <Txt style={{ fontSize: 13.5, color: SAND }}>Not agreed yet</Txt>}
                    </View>
                  ) : past || !on ? null : d.home ? (
                    d.club?.bookingUrl ? (
                      <RowButton
                        label="Book"
                        says={`Book at ${d.club.name}`}
                        onPress={() => {
                          countClub("club_book", d.club!.slug);
                          Linking.openURL(d.club!.bookingUrl!).catch(() => {});
                        }}
                      />
                    ) : (
                      <Txt style={s.side}>You book this</Txt>
                    )
                  ) : (
                    <Txt style={s.side}>Their side books this</Txt>
                  )
                }
                onPress={d.club ? () => router.push({ pathname: "/club/[slug]", params: { slug: d.club!.slug } }) : undefined}
                hint="Opens the club"
              />
            </Card>
          );
        })}
        {on && next ? (
          <Card>
            <Row
              front={next.players.length ? <Faces people={next.players} size={36} ring={colors.card} max={3} /> : null}
              title={next.players.length ? `${cap(inWords(next.players.length))} ${next.players.length === 1 ? "is" : "are"} in` : "Nobody’s in yet"}
              line={`${room > 0 ? (room === 1 ? "Room for one more" : `Room for ${inWords(room)} more`) : "That’s everyone you need"}${f.dates.length > 1 ? ` on ${shortDay(dayOf(next)!)}` : ""}`}
              right={room > 0 && next.coming ? <RowButton label="Ask crew" lit busy={busy} onPress={askCrew} /> : null}
            />
          </Card>
        ) : null}
        {on && next?.coming ? <Quiet label="I can’t make it" onPress={() => run(() => joinFixture(next.id, false))} /> : null}
        {on && f.captain && !f.dates.some((d) => d.points) ? <Quiet label="Call the fixture off" onPress={() => setOff(true)} /> : null}
      </Stage>
      {check ? <AgreeLift f={f} d={check} open={!later} onClose={() => setLater(true)} onDone={reload} /> : null}
      <Lift open={off} onClose={() => setOff(false)} title="Call it off?" done="Keep the fixture">
        <Txt style={{ fontSize: 17, lineHeight: 24, color: SOFT, marginTop: -6, marginBottom: 18 }}>{noWidow("Both crews will be told. If a court’s booked, you’ll need to cancel that yourself.")}</Txt>
        <Button
          kind="secondary"
          label="Call it off"
          busy={busy}
          onPress={async () => {
            await run(() => cancelFixture(f.id));
            setOff(false);
          }}
          style={{ borderRadius: 28 }}
        />
      </Lift>
    </>
  );
}

const Quiet = ({ label, onPress }: { label: string; onPress: () => void }) => (
  <Pressable onPress={onPress} accessibilityRole="button" style={({ pressed }) => ({ height: 46, alignItems: "center", justifyContent: "center", opacity: pressed ? 0.7 : 1 })}>
    <Txt style={{ fontFamily: fonts.bodyMedium, color: "#D5C9C2" }}>{label}</Txt>
  </Pressable>
);

const SAYS = { 3: "You won", 1: "You drew", 0: "You lost" } as const;

/** Their captain has sent a score. */
function AgreeLift({ f, d, open, onClose, onDone }: { f: Fixture; d: FixtureDate; open: boolean; onClose: () => void; onDone: () => void }) {
  const [busy, setBusy] = useState(false);
  const [wrong, setWrong] = useState<string | null>(null);
  const [us, them] = d.points!;
  const yes = async () => {
    setBusy(true);
    const problem = leagueProblem(await scoreFixture(d.id, null).catch(() => "failed"));
    setBusy(false);
    if (problem) return setWrong(problem);
    tap("success");
    onDone();
  };
  return (
    <Lift
      open={open}
      onClose={onClose}
      title="Is this score right?"
      head={
        <View style={{ flexDirection: "row", alignItems: "center", gap: 13, marginBottom: 16 }}>
          <Face handle={f.them.name} head={f.them.people[0]?.head} size={48} ground="#7A3216" />
          <View style={{ flex: 1 }}>
            <Txt v="title" accessibilityRole="header">
              Is this score right?
            </Txt>
            <Txt style={{ fontSize: 15 }} numberOfLines={2}>{`From ${f.them.name}’s captain`}</Txt>
          </View>
        </View>
      }
      done="No, change it"
      quiet
      onDone={() => {
        onClose();
        router.push({ pathname: "/fixture-score", params: { id: f.id, date: String(d.id) } });
      }}
    >
      <View style={{ borderRadius: 24, paddingHorizontal: 16, backgroundColor: "rgba(255,255,255,0.06)" }}>
        {d.score!.map((c, i) => (
          <View key={i}>
            {i ? <Rule /> : null}
            <View style={{ flexDirection: "row", alignItems: "center", minHeight: 58 }}>
              <Txt style={{ flex: 1, fontFamily: fonts.bodySemi, fontSize: 16.5 }}>{COURT[i]}</Txt>
              <Txt style={{ flex: 1, textAlign: "center", fontSize: 15 }}>{SAYS[c.us]}</Txt>
              <Txt style={{ flex: 1, textAlign: "right", fontFamily: fonts.bodySemi, fontSize: 16.5 }}>{c.us === 3 ? "3 to 0" : c.us === 1 ? "1 to 1" : "0 to 3"}</Txt>
            </View>
          </View>
        ))}
      </View>
      <Txt style={{ fontSize: 14.5, lineHeight: 21, color: SAND, marginTop: 12, marginBottom: 16 }}>{noWidow(`That’s ${us === them ? `${us} points each` : `${us} ${us === 1 ? "point" : "points"} to you and ${them} to them`}. It counts tomorrow if you don’t answer.`)}</Txt>
      {wrong ? <Txt accessibilityRole="alert" style={{ textAlign: "center", marginBottom: 12 }}>{noWidow(wrong)}</Txt> : null}
      <Button label="Yes, that’s right" busy={busy} onPress={yes} style={{ borderRadius: 28 }} />
    </Lift>
  );
}

/** Every date played and agreed. */
function FullTime({ f }: { f: Fixture }) {
  const insets = useSafeAreaInsets();
  const [sharing, setSharing] = useState(false);
  const [us, them] = f.dates.reduce<[number, number]>(([a, b], d) => [a + d.points![0], b + d.points![1]], [0, 0]);
  const courts = f.dates.reduce((n, d) => n + d.score!.length, 0);
  const people = f.us.people.slice(0, 3);
  const line = (key: string, a: number, title: string, sub: string, b: number) => (
    <View key={key}>
      <Rule />
      <View style={s.line} accessible accessibilityLabel={`${title}. ${a} to ${b}. ${sub}`}>
        <Txt style={[s.points, a < b && { color: "#A79C95" }]}>{a}</Txt>
        <View style={{ flex: 1.5, alignItems: "center" }}>
          <Txt style={{ fontFamily: fonts.bodySemi, fontSize: 15 }}>{title}</Txt>
          <Txt style={{ fontSize: 14, color: SAND, textAlign: "center" }}>{sub}</Txt>
        </View>
        <Txt style={[s.points, b < a && { color: "#A79C95" }]}>{b}</Txt>
      </View>
    </View>
  );
  return (
    <View style={{ flex: 1, backgroundColor: colors.black }}>
      <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + 120 }}>
        <Heat height={insets.top + 640} at={0.4} />
        <View style={{ paddingTop: insets.top + 66, alignItems: "center" }}>
          <Txt v="win" style={{ fontSize: 28, lineHeight: 37, textAlign: "center" }} accessibilityRole="header">
            {resultWords(us, them).join("\n")}
          </Txt>
          <LineUp people={people} height={320} tappable={false} />
        </View>
        <View style={{ paddingHorizontal: 16, marginTop: 8 }}>
          <Card style={{ backgroundColor: "rgba(12,5,3,0.86)", paddingTop: 12 }}>
            <View style={{ flexDirection: "row", alignItems: "center", paddingBottom: 12 }}>
              <Txt style={s.side2} numberOfLines={2}>
                {f.us.name}
              </Txt>
              <Txt style={{ flex: 1.5, textAlign: "center", fontSize: 14.5, color: SAND }}>Points</Txt>
              <Txt style={s.side2} numberOfLines={2}>
                {f.them.name}
              </Txt>
            </View>
            {f.dates.map((d) => line(String(d.id), d.points![0], shortDay(dayOf(d)!), courtsLine(d.score!.map((c) => c.us)), d.points![1]))}
            {f.dates.length > 1 ? line("total", us, "Total", `${cap(inWords(courts))} courts played`, them) : null}
          </Card>
          <Small>{f.dates.every((d) => d.agreed) ? "Both captains agreed the score. XP still comes from your scans." : "Nobody objected, so the score stands. XP still comes from your scans."}</Small>
        </View>
      </ScrollView>
      <View pointerEvents="box-none" style={{ position: "absolute", top: insets.top + 10, left: 16 }}>
        <BackGlass to="/fixtures" />
      </View>
      <PinnedBar>
        <Button kind="secondary" label="Share" icon={<ShareIcon color={colors.white} />} onPress={() => setSharing(true)} style={{ flex: 2, borderRadius: 28 }} />
        <Button label="See the table" onPress={() => router.push({ pathname: "/crew-table", params: { show: "rivals" } })} style={{ flex: 3, borderRadius: 28 }} />
      </PinnedBar>
      {sharing ? <SharePreview moment={{ kind: "fixture", us: f.us.name, them: f.them.name, score: [us, them], people }} onClose={() => setSharing(false)} /> : null}
    </View>
  );
}

const s = StyleSheet.create({
  side: { width: 84, textAlign: "right", fontSize: 14, lineHeight: 19, color: SAND, paddingRight: 6 },
  side2: { flex: 1, textAlign: "center", fontFamily: fonts.bodySemi, fontSize: 15, lineHeight: 19 },
  line: { flexDirection: "row", alignItems: "center", minHeight: 66 },
  points: { flex: 1, textAlign: "center", fontFamily: fonts.display, fontSize: 28, lineHeight: 33 },
});
