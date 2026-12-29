import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { AppState, Linking, Pressable, Share, View } from "react-native";
import { useUserId } from "@/lib/auth";
import { answerMatch, answerScore, bookMatch, callOff, getMatch, getPlayers, notPlayed, nudgeMatch, pickPair, type Match } from "@/lib/compete";
import { countsLine, freeOn, matchProblem, matchSpan, matchWhen, offLine, pairName, setsLine, stillToSay, waitingLine, whoWon, winLine, winTitle } from "@/lib/compete-words";
import { getClub, useLoad } from "@/lib/data";
import { env } from "@/lib/env";
import { openHunter } from "@/lib/hunter";
import { clubPins, photoOf } from "@/lib/near";
import { useNow } from "@/lib/now";
import { addToPhone } from "@/lib/phone-calendar";
import { callOf, clock, londonClock, longDay } from "@/lib/plan-words";
import { londonToday } from "@/lib/streak";
import { shortDay } from "@/lib/when-words";
import { colors, fonts } from "@/theme";
import { Face, GlassButton, openDirections } from "@/ui/club";
import { ClockIcon, ScanFrameIcon } from "@/ui/club-icons";
import { FaceFront, PairsCard, PickRow } from "@/ui/compete";
import { LinkLift } from "@/ui/game";
import { CalendarIcon, CheckIcon, FriendsIcon, OutIcon, ShareIcon } from "@/ui/icons";
import { Button, ErrorNote, Loading, Txt, tap } from "@/ui/kit";
import { Lift } from "@/ui/Lift";
import { Card, Page, Pair, PhotoPage, Row, Rule, Small } from "@/ui/Page";
import { PlayersLift } from "@/ui/pick-players";
import { SAND } from "@/ui/plan";
import { LitCard, noWidow } from "@/ui/quest";
import { ScoreCard } from "@/ui/score";

const round = { borderRadius: 28 } as const;

/** One Crew Match, from the challenge to the score. What it shows follows how far along it is. */
export default function MatchScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const uid = useUserId();
  const load = useLoad(() => (uid ? getMatch(id) : Promise.resolve(null)), [uid, id]);
  const again = useRef(false);
  const { reload } = load;
  useFocusEffect(
    useCallback(() => {
      if (again.current) reload();
      again.current = true;
    }, [reload]),
  );
  const m = load.data;
  if (!m)
    return (
      <Page title="Crew Match" home="/compete">
        {load.error ? <ErrorNote message={load.error} onRetry={load.reload} /> : load.loading ? <Loading /> : <Txt v="title" style={{ textAlign: "center", marginTop: 60 }}>{noWidow("This match isn’t yours to see")}</Txt>}
      </Page>
    );
  if (m.stage === "choosing" && !m.we_started && m.can_pick) return <PickTwo m={m} reload={load.reload} />;
  return <Stage m={m} reload={load.reload} />;
}

/** A challenge has come in, and you're the captain: who plays? */
function PickTwo({ m, reload }: { m: Match; reload: () => void }) {
  const today = londonToday();
  const players = useLoad(() => getPlayers(m.us.crew.id), [m.us.crew.id]);
  const [on, setOn] = useState<string[] | null>(null);
  const [busy, setBusy] = useState<"yes" | "no" | null>(null);
  const [wrong, setWrong] = useState<string | null>(null);
  const list = players.data ?? [];
  const picked = on ?? list.slice(0, 2).map((p) => p.handle);
  const send = async (yes: boolean) => {
    setBusy(yes ? "yes" : "no");
    setWrong(null);
    const problem = matchProblem(await (yes ? pickPair(m.id, picked) : answerMatch(m.id, false)).catch(() => "failed"));
    setBusy(null);
    if (problem) return setWrong(problem);
    tap("success");
    reload();
  };
  return (
    <Page
      title="Pick your two"
      sub={`${m.them.crew.name} wants a match`}
      home="/compete"
      said={wrong}
      bar={
        <Pair>
          <Button kind="secondary" label="Not this time" busy={busy === "no"} onPress={() => send(false)} style={{ flex: 2, paddingHorizontal: 8, ...round }} />
          <Button label="Put us in" busy={busy === "yes"} disabled={picked.length !== 2} onPress={() => send(true)} style={{ flex: 3, ...round }} />
        </Pair>
      }
    >
      <PairsCard us={m.them.players} them={[0, 1].map((i) => list.find((p) => p.handle === picked[i]) ?? null)} picking />
      <View style={{ gap: 10, marginTop: 22 }}>
        {players.error ? <ErrorNote message={players.error} onRetry={players.reload} /> : !players.data ? <Loading /> : null}
        {list.map((p) => {
          const has = picked.includes(p.handle);
          return <PickRow key={p.handle} role="checkbox" front={<FaceFront p={p} />} title={p.me ? "You" : p.name || p.handle} line={p.captain ? "Captain" : freeOn(p.free, today)} on={has} onPress={() => setOn(has ? picked.filter((h) => h !== p.handle) : [...picked.slice(-1), p.handle])} />;
        })}
      </View>
      <Small>Rival matches are for Crew members only.</Small>
    </Page>
  );
}

function Stage({ m, reload }: { m: Match; reload: () => void }) {
  const today = londonToday();
  const now = useNow();
  const pins = useLoad(clubPins);
  const [busy, setBusy] = useState<string | null>(null);
  const [said, setSaid] = useState<string | null>(null);
  const [link, setLink] = useState(false);
  const [booked, setBooked] = useState(false);
  const [out, setOut] = useState(false);
  const [swap, setSwap] = useState(false);
  const [swapping, setSwapping] = useState(false);
  const crew = useLoad(() => (swapping ? getPlayers(m.us.crew.id) : Promise.resolve([])), [swapping, m.us.crew.id]);
  const went = useRef(false);
  useEffect(() => {
    const sub = AppState.addEventListener("change", (state) => {
      if (state !== "active" || !went.current) return;
      went.current = false;
      setBooked(true);
    });
    return () => sub.remove();
  }, []);

  const run = async (key: string, call: () => Promise<string>, done?: () => void) => {
    setBusy(key);
    setSaid(null);
    const problem = matchProblem(await call().catch(() => "failed"));
    setBusy(null);
    if (problem) setSaid(problem);
    else {
      tap("success");
      done?.();
    }
    reload();
  };
  const when = m.starts_at ? matchWhen(m.starts_at, today) : null;
  const place = m.club ? [m.club.name, m.club.town].filter(Boolean).join(", ") : null;
  const everyone = [...m.us.players.map((p, i) => ({ p, a: m.us.answers[i]! })), ...m.them.players.map((p, i) => ({ p, a: m.them.answers[i]! }))];
  const waiting = everyone.filter((x) => x.a.answer === null && x.p && !x.p.me).map((x) => x.p!);
  const time = () => router.push({ pathname: "/match-time", params: { id: m.id } });
  const canStop = m.kind !== "league" && (m.i_started || m.captain);
  const swapOut = () => {
    setSwapping(true);
    setSwap(true);
  };
  const book = () => {
    const url = m.booking_url ?? m.club?.booking_url;
    if (!url) return setBooked(true);
    went.current = true;
    Linking.openURL(url).catch(() => {
      went.current = false;
      setSaid("Couldn’t open the booking page. Try again.");
    });
  };
  const directions = () =>
    m.club &&
    getClub(m.club.slug)
      .then((c) => c && openDirections(c))
      .catch(() => {});
  const phone = async () => {
    const problem = await addToPhone({ title: `Crew Match${place ? ` at ${m.club!.name}` : ""}`, startsAt: m.starts_at!, endsAt: new Date(new Date(m.starts_at!).getTime() + 90 * 60_000).toISOString(), place: place ?? "", notes: "Scan the club’s PadelHunt code when you arrive." });
    if (problem) setSaid(problem);
  };
  const share = () => {
    const say = m.guest_code ? `Play in our padel match on PadelHunt: ${env.siteUrl}/m/${m.guest_code}` : `${pairName(m.us.players).replace(/^You and /, "Me and ")} against ${pairName(m.them.players)}${when ? `, ${when}` : ""}${place ? ` at ${place}` : ""}.${m.booking_url ? ` Book your spot: ${m.booking_url}` : ""}`;
    Share.share({ message: say }).catch(() => {});
  };

  /* ---------- the pieces ---------- */

  const pairs = (under?: string) => <PairsCard us={m.us.players} them={m.them.players} under={under} />;
  const answers = (
    <Card>
      {everyone.map(({ p, a }, i) => (
        <View key={i}>
          {i ? <Rule /> : null}
          <Pressable
            disabled={!p || p.me || !p.handle}
            onPress={() => p && openHunter(p.handle)}
            accessible
            accessibilityRole={p && !p.me ? "button" : undefined}
            accessibilityLabel={`${p ? callOf(p) : "Your guest"}. ${a.answer === "in" ? "In" : a.answer === "out" ? "Can’t play" : p?.me ? "Your turn" : "Not answered"}`}
            style={{ flexDirection: "row", alignItems: "center", gap: 14, minHeight: 66 }}
          >
            <Face handle={p?.handle || p?.name || "?"} head={p?.head} size={42} ground="#7A3216" />
            <Txt style={{ flex: 1, fontFamily: fonts.bodySemi, fontSize: 16.5 }}>{p ? callOf(p) : "Your guest"}</Txt>
            <Txt style={{ fontSize: 15, fontFamily: a.answer === "in" ? fonts.bodySemi : fonts.body, color: a.answer === "in" ? colors.white : SAND }}>{a.link ? "Has the link" : a.answer === "in" ? "In" : a.answer === "out" ? "Can’t play" : p?.me ? "Your turn" : "Not answered"}</Txt>
          </Pressable>
        </View>
      ))}
    </Card>
  );
  const lit = (icon: ReactNode, title: string, line: string, share = 0.35) => (
    <LitCard share={share} style={{ borderRadius: 26, marginTop: 14 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 14, minHeight: 72, paddingHorizontal: 18, paddingVertical: 10 }} accessible>
        {icon}
        <View style={{ flex: 1 }}>
          <Txt style={{ fontFamily: fonts.bodySemi, fontSize: 16.5 }}>{title}</Txt>
          <Txt style={{ fontSize: 14.5, color: SAND }}>{line}</Txt>
        </View>
      </View>
    </LitCard>
  );
  const [ct, cl] = countsLine(m);
  const counts = lit(<FriendsIcon color={colors.white} size={22} />, ct, cl);
  const guest = m.guest_code ? (
    <Card style={{ marginTop: 14 }}>
      <Row front={<ShareIcon color={colors.white} size={21} />} title="Send your guest the link" line="They join, then they’re in your match" onPress={share} />
    </Card>
  ) : null;
  const stop = canStop && ["no_time", "waiting", "book", "ready"].includes(m.stage);

  let over: string | null = null;
  let title = when ?? "No time yet";
  let sub: string | null = place;
  let body: ReactNode = null;
  let bar: ReactNode = null;
  let tall = false;
  const cant = (
    <Button kind="secondary" label="I can’t play" onPress={() => setOut(true)} style={{ flex: 2, paddingHorizontal: 8, ...round }} />
  );

  switch (m.stage) {
    case "choosing":
      over = m.we_started ? "Challenge sent" : "You’ve been challenged";
      title = m.we_started ? "Your Rival picks next" : "Your captain picks next";
      sub = m.them.crew.name;
      body = (
        <>
          <PairsCard us={m.us.players} them={m.them.players} />
          <Card style={{ marginTop: 26 }}>
            <Row front={<CalendarIcon color={colors.white} size={21} />} title="No time yet" line="You agree one once they’ve picked" />
          </Card>
          {counts}
        </>
      );
      if (m.we_started) {
        tall = canStop && m.i_play;
        bar = (
          <>
            {m.i_play ? <Button label="Remind their captain" busy={busy === "nudge"} onPress={() => run("nudge", () => nudgeMatch(m.id), () => setSaid("We’ve reminded them."))} style={round} /> : null}
            {canStop ? <Button kind="secondary" label="Take it back" busy={busy === "stop"} onPress={() => run("stop", () => callOff(m.id))} style={round} /> : null}
          </>
        );
        if (!m.i_play && !canStop) bar = null;
      }
      break;
    case "no_time":
      over = `${m.them.crew.id === m.us.crew.id ? m.us.crew.name : `Against ${m.them.crew.name}`}`;
      title = "Pick a time";
      sub = null;
      body = (
        <>
          {pairs()}
          {guest}
          {counts}
        </>
      );
      if (m.i_play)
        bar = (
          <Pair>
            {cant}
            <Button label="Pick a time" onPress={time} style={{ flex: 3, ...round }} />
          </Pair>
        );
      break;
    case "waiting": {
      const mine = m.i_play && !m.my_answer;
      const no = everyone.filter((x) => x.a.answer === "out" && x.p);
      over = mine && m.suggested_by ? `${callOf(m.suggested_by)} suggests` : no.length ? `${callOf(no[0]!.p!)} can’t play` : waitingLine(stillToSay(m));
      body = (
        <>
          {answers}
          {guest}
          {counts}
        </>
      );
      tall = true;
      if (m.i_play)
        bar = (
          <>
            {mine || m.my_answer === "out" ? (
              <Button label="I can play" busy={busy === "in"} onPress={() => run("in", () => answerMatch(m.id, true))} style={round} />
            ) : waiting.length ? (
              <Button label={waiting.length > 2 ? "Remind them" : `Remind ${pairName(waiting)}`} busy={busy === "nudge"} onPress={() => run("nudge", () => nudgeMatch(m.id), () => setSaid("We’ve reminded them."))} style={round} />
            ) : null}
            <Pair>
              {mine ? cant : null}
              <Button kind="secondary" label={mine ? "Another time" : "Suggest another time"} onPress={time} style={{ flex: 3, ...round }} />
            </Pair>
          </>
        );
      break;
    }
    case "book":
      body = (
        <>
          {pairs("All four are in")}
          <Card style={{ marginTop: 26 }}>
            <Row front={<CalendarIcon color={colors.white} size={21} />} title="No court booked yet" line="One of you books it for everyone" />
            <Rule />
            <Row front={<CheckIcon color={colors.white} size={21} />} title="Already booked?" line="Tell the others" onPress={() => setBooked(true)} />
          </Card>
          {m.club?.can_scan ? lit(<ScanFrameIcon color={colors.white} size={22} />, "One of you scans in at the club", "We’ll remind you 30 and 10 minutes before", 0.5) : counts}
        </>
      );
      if (m.i_play)
        bar = (
          <Pair>
            <Button kind="secondary" label="Paste a link" onPress={() => setLink(true)} style={{ flex: 2, paddingHorizontal: 8, ...round }} />
            <Button label="Book a court" onPress={book} style={{ flex: 3, ...round }} />
          </Pair>
        );
      break;
    case "ready":
    case "scan": {
      const soon = !!m.starts_at && new Date(m.starts_at).getTime() - now < 60 * 60_000;
      const scan = !!m.club?.can_scan && !m.scanned_by && m.i_play && (soon || m.stage === "scan");
      over = m.scanned_by ? "You’re in" : m.stage === "scan" ? "Time to scan in" : "You’re all set";
      body = (
        <>
          {pairs()}
          <Card style={{ marginTop: 26 }}>
            <Row front={<CheckIcon color={colors.white} size={21} />} title="Court booked" line={m.booked_by ? `By ${callOf(m.booked_by).replace("You", "you")}` : undefined} right={m.booking_url ? <OutIcon color={SAND} size={18} /> : null} onPress={m.booking_url ? () => Linking.openURL(m.booking_url!).catch(() => {}) : undefined} />
            {m.stage === "ready" ? (
              <>
                <Rule />
                <Row front={<CalendarIcon color={colors.white} size={21} />} title="Add to my phone calendar" line={matchSpan(m.starts_at!)} onPress={phone} />
              </>
            ) : null}
          </Card>
          {!m.club?.can_scan ? counts : m.scanned_by ? lit(<CheckIcon color={colors.white} size={22} />, `${callOf(m.scanned_by)} scanned in`, "Your match counts", 0.6) : lit(<ScanFrameIcon color={colors.white} size={22} />, "One of you scans in at the club", m.stage === "scan" ? "Any of the four of you" : "We’ll remind you", 0.6)}
        </>
      );
      if (m.i_play)
        bar = (
          <Pair>
            {m.stage === "ready" ? cant : m.kind === "league" ? null : <Button kind="secondary" label="We didn’t play" busy={busy === "no"} onPress={() => run("no", () => notPlayed(m.id))} style={{ flex: 2, paddingHorizontal: 8, ...round }} />}
            {scan ? <Button label="Scan in" icon={<ScanFrameIcon color={colors.black} />} onPress={() => router.push("/scan")} style={{ flex: 3, ...round }} /> : <Button label="Get directions" icon={<OutIcon color={colors.black} size={18} />} onPress={directions} style={{ flex: 3, ...round }} />}
          </Pair>
        );
      break;
    }
    case "score":
      over = longDay(londonClock(m.starts_at!).day);
      title = "How did it go?";
      body = (
        <>
          {pairs()}
          <Card style={{ marginTop: 26 }}>
            {m.scanned_by && m.scanned_at ? (
              <>
                <Row front={<CheckIcon color={colors.white} size={21} />} title={`${callOf(m.scanned_by)} scanned in`} line={clock(m.scanned_at)} />
                <Rule />
              </>
            ) : null}
            <Row front={<ClockIcon color={colors.white} size={21} />} title="No score yet" line={m.score_by ? `Add it by ${shortDay(m.score_by)}` : undefined} />
          </Card>
          {counts}
        </>
      );
      if (m.i_play)
        bar = (
          <Pair>
            {m.kind === "league" ? null : <Button kind="secondary" label="We didn’t play" busy={busy === "no"} onPress={() => run("no", () => notPlayed(m.id))} style={{ flex: 2, paddingHorizontal: 8, ...round }} />}
            <Button label="Add the score" onPress={() => router.push({ pathname: "/match-score", params: { id: m.id } })} style={{ flex: 3, ...round }} />
          </Pair>
        );
      break;
    case "confirm":
    case "counted": {
      const won = whoWon(m.sets ?? [], m.finished) ?? "draw";
      const done = m.stage === "counted";
      over = longDay(londonClock(m.starts_at!).day);
      title = done || !m.can_confirm ? winTitle(won, m.us.players, m.them.players) : `${m.scored_by ? callOf(m.scored_by) : "They"} added a score`;
      const seats = (side: Match["us"]) => side.players.map((p, i) => (p ? { ...p, guest: side.answers[i]!.guest } : null));
      const line = winLine(won, m.kind, seats(m.us).filter((p) => !!p), seats(m.them).filter((p) => !!p));
      body = (
        <>
          <ScoreCard us={m.us.players} them={m.them.players} sets={m.sets ?? []} ground={colors.card} />
          <Txt style={{ fontSize: 15, color: SAND, textAlign: "center", marginTop: 16 }}>{noWidow(done ? `${line}.` : m.can_confirm ? `${line}.` : m.kind === "crew" ? "Your captain confirms it next." : m.i_scored || !m.captain ? "Their captain confirms it next." : "Waiting for it to be confirmed.")}</Txt>
          {counts}
        </>
      );
      if (m.can_confirm) {
        tall = true;
        bar = (
          <>
            <Button label="Confirm the score" busy={busy === "yes"} onPress={() => run("yes", () => answerScore(m.id), () => router.replace({ pathname: "/match-won", params: { id: m.id } }))} style={round} />
            <Button kind="secondary" label="Fix the score" onPress={() => router.push({ pathname: "/match-score", params: { id: m.id, fix: "1" } })} style={round} />
          </>
        );
      } else if (done)
        bar = (
          <Pair>
            <Button kind="secondary" label="Share" icon={<ShareIcon color={colors.white} />} onPress={() => router.push({ pathname: "/match-won", params: { id: m.id } })} style={{ flex: 2, paddingHorizontal: 8, ...round }} />
            <Button label="See the table" onPress={() => seeTable(m)} style={{ flex: 3, ...round }} />
          </Pair>
        );
      break;
    }
    case "off":
      over = when ? "This match is off" : null;
      title = offLine(m.off_reason);
      sub = [when, place].filter(Boolean).join(", ") || null;
      body = <PairsCard us={m.us.players} them={m.them.players} unpicked={m.them.crew.name} under={m.sets ? setsLine(m.sets) : undefined} />;
      bar = <Button label="Start another match" onPress={() => router.replace(m.kind === "rival" ? { pathname: "/start-match", params: { rival: String(m.them.crew.id), name: m.them.crew.name } } : "/start-match")} style={round} />;
  }

  return (
    <>
      <PhotoPage
        photo={m.club ? photoOf(pins.data, m.club.slug) : null}
        over={over}
        title={title}
        sub={
          sub ? (
            <Pressable disabled={!m.club || sub !== place} onPress={() => m.club && router.push({ pathname: "/club/[slug]", params: { slug: m.club.slug } })} accessibilityRole={sub === place ? "button" : undefined} style={{ minHeight: 34, justifyContent: "center" }}>
              <Txt style={{ fontFamily: fonts.bodyMedium, fontSize: 17 }}>{sub}</Txt>
            </Pressable>
          ) : null
        }
        home="/compete"
        dim={m.stage === "off"}
        tall={tall}
        said={said}
        right={
          ["choosing", "off"].includes(m.stage) ? null : (
            <GlassButton label={m.guest_code ? "Send your guest the link" : "Share this match"} onPress={share}>
              <ShareIcon color={colors.white} />
            </GlassButton>
          )
        }
        bar={bar || undefined}
      >
        {body}
      </PhotoPage>
      <LinkLift
        open={link}
        link={m.booking_url}
        onClose={() => setLink(false)}
        onSave={(l) => {
          setLink(false);
          if (l) run("book", () => bookMatch(m.id, l));
        }}
      />
      <Lift open={booked} onClose={() => setBooked(false)} title="Is the court booked?" done="Not yet" quiet>
        <View style={{ gap: 10 }}>
          <Button label="Yes, tell the others" busy={busy === "book"} onPress={() => run("book", () => bookMatch(m.id, null), () => setBooked(false))} style={round} />
          <Button
            kind="secondary"
            label="Paste the booking link"
            onPress={() => {
              setBooked(false);
              setLink(true);
            }}
            style={round}
          />
        </View>
      </Lift>
      <Lift open={out} onClose={() => setOut(false)} title="Can’t play?" done="Never mind" quiet>
        <View style={{ gap: 10 }}>
          <Button
            label="Suggest another time"
            onPress={() => {
              setOut(false);
              time();
            }}
            style={round}
          />
          {m.can_pick ? (
            <Button
              kind="secondary"
              label="Swap someone in for me"
              onPress={() => {
                setOut(false);
                swapOut();
              }}
              style={round}
            />
          ) : null}
          {m.starts_at ? <Button kind="secondary" label="Tell them I’m out" busy={busy === "out"} onPress={() => run("out", () => answerMatch(m.id, false), () => setOut(false))} style={round} /> : null}
          {stop ? <Button kind="secondary" label="Call the match off" busy={busy === "stop"} onPress={() => run("stop", () => callOff(m.id), () => setOut(false))} style={round} /> : null}
        </View>
      </Lift>
      <PlayersLift
        open={swap && !!crew.data?.length}
        title="Who’s playing?"
        people={(crew.data ?? []).filter((p) => !m.them.players.some((x) => x?.handle === p.handle))}
        picked={m.us.players.filter((p) => !!p && !p.me).map((p, i) => ({ ...p!, guest: m.us.answers[i]?.guest }))}
        need={2}
        onClose={() => setSwap(false)}
        onDone={(two) => {
          setSwap(false);
          run("swap", () => pickPair(m.id, two.map((p) => p.handle)));
        }}
      />
    </>
  );
}

/** The table a match counts in. */
export function seeTable(m: Match) {
  if (m.kind === "crew") router.push("/crew-table");
  else if (m.kind === "league") router.push("/league");
  else router.push({ pathname: "/rival/[id]", params: { id: String(m.them.crew.id) } });
}
