import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { AppState, Linking, Pressable, ScrollView, Share, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useUserId } from "@/lib/auth";
import { getGameAfter, getOffer, matchFromGame, type GameAfter } from "@/lib/compete";
import { matchProblem, winTitle } from "@/lib/compete-words";
import { askToBeFriends, getClub, getClubWants, getFriends, useLoad, type ClubWants } from "@/lib/data";
import { env } from "@/lib/env";
import { openHunter } from "@/lib/hunter";
import { clubPins, photoOf } from "@/lib/near";
import { useNow } from "@/lib/now";
import { answerGame, getForecast, getFriendPicks, getGame, inviteToGame, removeGuest, setGameGuest, setGamePlayer, type Game, type GamePlayer, type Guest } from "@/lib/plan";
import { answerProblem, callOf, clock, forecastLine, forecastMore, gameWhen, longDay, scannedLine, scanTime, siteOf, spotsLine } from "@/lib/plan-words";
import { londonToday } from "@/lib/streak";
import { countClub } from "@/lib/usage";
import { useAtClub } from "@/lib/where";
import { colors, fonts } from "@/theme";
import { Face, GlassButton, openDirections } from "@/ui/club";
import { ClockIcon, ScanFrameIcon, ShareIcon } from "@/ui/club-icons";
import { FriendsLift, GamePhoto, inviteLabel } from "@/ui/game";
import { ChevronLeft, ChevronOn, OutIcon, PenIcon, TrophyIcon } from "@/ui/icons";
import { Button, ErrorNote, Loading, Txt, tap } from "@/ui/kit";
import { Lift } from "@/ui/Lift";
import { Card, Row, Rule } from "@/ui/Page";
import { Faces, ForecastCoin, PersonRow, RowButton, SAND, SOFT } from "@/ui/plan";
import { LitCard, noWidow } from "@/ui/quest";
import { ScoreCard } from "@/ui/score";
import { WantClub } from "@/ui/WantClub";

/** One game: when, where, who, and the one thing you need to do about it. */
export default function GameScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();
  const uid = useUserId();
  const today = londonToday();
  const load = useLoad(() => (uid ? getGame(id) : Promise.resolve(null)), [id, uid]);
  const g = load.data;
  const pins = useLoad(clubPins);
  const f = useLoad(() => (g?.club.canScan && !g.cancelled && g.day >= today ? getForecast(g.club.slug, g.startsAt ?? undefined).catch(() => null) : Promise.resolve(null)), [g?.club.slug, g?.startsAt, g?.cancelled]);
  const [said, setSaid] = useState<string | null>(null);
  const now = useNow();
  // An hour in, it's about how it went rather than getting there.
  const done = !!g && !g.cancelled && (g.day < today || (!!g.startsAt && now > new Date(g.startsAt).getTime() + 3_600_000));
  const over = !!g && (g.cancelled || g.day < today || (done && g.myStatus !== "invited"));
  const played = done && g.full && g.myStatus === "in";
  const after = useLoad(() => (played ? getGameAfter(id).catch(() => null) : Promise.resolve(null)), [played, id]);
  // Coming back from adding a score, or from changing the game.
  const again = useRef(false);
  const { reload } = load;
  const { reload: reloadAfter } = after;
  useFocusEffect(
    useCallback(() => {
      if (again.current) {
        reload();
        reloadAfter();
      }
      again.current = true;
    }, [reload, reloadAfter]),
  );
  // It's a Crew Match now, and that has its own page.
  const matchId = g?.matchId;
  useEffect(() => {
    if (matchId) router.replace({ pathname: "/match/[id]", params: { id: matchId } });
  }, [matchId]);
  const does = over ? null : forecastLine(f.data);
  const asked = !!g && g.myStatus === "invited" && !over;
  const ready = !!g && allIn(g) && !over;
  const here = useAtClub()?.slug === g?.club.slug;
  const scanned = !!g?.players.find((p) => p.me)?.scanned;
  const scan = !!g && !over && g.club.canScan && g.myStatus === "in" && !scanned && scanTime(g, today, now, here);
  const plain = g && !g.club.canScan && !over ? g.club.slug : null;
  const forecast = does ? (
              <LitCard share={0.55} style={s.does}>
                <ForecastCoin f={f.data} size={58} />
                <View style={{ flex: 1 }}>
                  <Txt style={{ fontFamily: fonts.bodySemi, fontSize: 17 }} numberOfLines={1}>
                    {does.title}
                  </Txt>
                  <Txt style={{ fontSize: 14.5, color: SOFT }} numberOfLines={2}>
                    {forecastMore(f.data)}
                  </Txt>
                </View>
              </LitCard>
            ) : null;

  return (
    <View style={{ flex: 1, backgroundColor: colors.black }}>
      {g ? <GamePhoto photo={photoOf(pins.data, g.club.slug)} height={insets.top + 330} /> : null}
      <ScrollView contentContainerStyle={{ flexGrow: 1, paddingTop: insets.top + (asked ? 170 : 160), paddingHorizontal: 16, paddingBottom: 20 }}>
        {g ? (
          <>
            {asked ? (
              <View style={{ flexDirection: "row", alignItems: "center", gap: 10, marginBottom: 10 }}>
                <Face handle={g.host.handle} head={g.host.head} size={34} ground="#7A3216" />
                <Txt style={{ fontFamily: fonts.bodySemi, flex: 1 }}>{`${callOf(g.host)} wants you in this game`}</Txt>
              </View>
            ) : null}
            {played || ready ? <Txt style={{ fontFamily: fonts.bodySemi }}>{played ? longDay(g.day) : "You’re all set"}</Txt> : null}
            <Txt v="display" style={{ fontSize: 36, lineHeight: 40 }} accessibilityRole="header">
              {played ? (after.data?.score ? noWidow(howItWent(after.data.score)) : "How did it go?") : gameWhen(today, g.day, g.startsAt)}
            </Txt>
            <Pressable onPress={() => router.push({ pathname: "/club/[slug]", params: { slug: g.club.slug } })} accessibilityRole="button" accessibilityHint="Opens the club" style={{ minHeight: 36, justifyContent: "center" }}>
              <Txt style={{ fontFamily: fonts.bodyMedium, fontSize: 17 }}>{[g.club.name, g.club.town].filter(Boolean).join(", ")}</Txt>
            </Pressable>
            {ready ? null : forecast}
            {plain ? <NoCoin slug={plain} /> : null}
            {played && after.data?.score ? <Played a={after.data} say={setSaid} reload={after.reload} /> : <People g={g} over={over} reload={load.reload} say={setSaid} />}
            {played && after.data && !after.data.score ? (
              <Card style={{ marginTop: 10 }}>
                <Row front={<ClockIcon color={colors.white} size={21} />} title="No score yet" line="Just for the four of you" />
              </Card>
            ) : null}
            {ready ? forecast : null}
            {ready ? <MakeMatch g={g} say={setSaid} /> : null}
            {g.note ? <Txt style={{ fontSize: 15, lineHeight: 21, color: SOFT, marginTop: 14 }}>{`“${noWidow(g.note)}”`}</Txt> : null}
          </>
        ) : load.error ? (
          <ErrorNote message={load.error} onRetry={load.reload} />
        ) : load.loading ? (
          <Loading />
        ) : (
          <Txt v="title" style={{ textAlign: "center" }}>
            {noWidow("This game isn’t yours to see, or it’s been taken down.")}
          </Txt>
        )}
      </ScrollView>
      {g ? (
        <View style={{ paddingHorizontal: 16, paddingTop: 10, paddingBottom: insets.bottom + 14, gap: 10 }}>
          {said ? (
            <Txt accessibilityRole="alert" style={{ textAlign: "center" }}>
              {noWidow(said)}
            </Txt>
          ) : null}
          {played ? (
            <>
              {after.data && !after.data.score && after.data.others.length ? <Button label="Add the score" onPress={() => router.push({ pathname: "/game-score", params: { id: g.id } })} style={{ borderRadius: 28 }} /> : null}
              <Button kind={after.data?.score || (after.data && !after.data.others.length) ? "primary" : "secondary"} label="Play again" onPress={() => router.push({ pathname: "/plan", params: { club: g.club.slug, who: g.players.filter((p) => p.status === "in" && !p.me).map((p) => p.handle).join(",") } })} style={{ borderRadius: 28 }} />
              {after.data?.score ? <Button kind="secondary" label="Fix the score" onPress={() => router.push({ pathname: "/game-score", params: { id: g.id } })} style={{ borderRadius: 28 }} /> : null}
            </>
          ) : over ? <Txt style={{ textAlign: "center", color: SOFT }}>{g.cancelled ? "This game’s been called off." : "This one’s been played."}</Txt> : (
            <>
              {scan ? <Button label="Scan the stand" icon={<ScanFrameIcon color={colors.black} />} onPress={() => router.push("/scan")} style={{ borderRadius: 28 }} /> : null}
              {scanned ? <Txt style={{ textAlign: "center", color: SOFT }}>You’re scanned in. Enjoy the game.</Txt> : null}
              {g.isHost ? <HostBar g={g} quiet={scan} reload={load.reload} say={setSaid} /> : scanned ? null : <PlayerBar g={g} scan={scan} reload={load.reload} say={setSaid} />}
            </>
          )}
        </View>
      ) : null}
      <View pointerEvents="box-none" style={{ position: "absolute", top: insets.top + 10, left: 16, right: 16, flexDirection: "row", justifyContent: "space-between" }}>
        <GlassButton label="Back" onPress={() => (router.canGoBack() ? router.back() : router.replace("/home"))}>
          <ChevronLeft color={colors.white} size={23} />
        </GlassButton>
        {g?.isHost && !over ? (
          <GlassButton label="Change the game" onPress={() => router.push({ pathname: "/plan", params: { game: g.id } })}>
            <PenIcon color={colors.white} />
          </GlassButton>
        ) : g?.linkCode && !over && g.myStatus === "in" ? (
          <GlassButton label="Share the game" onPress={() => shareGame(g)}>
            <ShareIcon color={colors.white} />
          </GlassButton>
        ) : null}
      </View>
    </View>
  );
}

/** Every spot's taken by someone who's in. */
const allIn = (g: Game) => g.full && g.myStatus === "in" && g.spotsLeft <= 0;
const howItWent = (x: NonNullable<GameAfter["score"]>) => (x.result === "draw" ? "You drew" : winTitle(x.result === "won" ? "us" : "them", x.us, x.them).replace(/ win$/, " won"));

/** All four are in, and it could count for your Crew. */
function MakeMatch({ g, say }: { g: Game; say: (t: string | null) => void }) {
  const offer = useLoad(() => getOffer(g.id).catch(() => null), [g.id, g.players.length]);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const o = offer.data;
  if (!o) return null;
  const guests = o.guests.map((p) => callOf(p));
  const line = o.kind === "rival" ? `It will count in your Rivals table with ${o.rival_name}.` : `It will count in your Crew table.${guests.length ? ` ${guests.join(" and ")} ${guests.length > 1 ? "play as guests" : "plays as a guest"}.` : ""}`;
  const make = async () => {
    setBusy(true);
    const r = await matchFromGame(g.id).catch(() => ({ result: "failed", id: undefined }));
    setBusy(false);
    setOpen(false);
    const problem = matchProblem(r.result);
    if (problem || !r.id) return say(problem ?? "Couldn’t do that. Try again.");
    tap("success");
    router.replace({ pathname: "/match/[id]", params: { id: r.id } });
  };
  return (
    <>
      <Card style={{ marginTop: 10 }}>
        <Row front={<TrophyIcon color={colors.white} size={21} />} title="Make it a Crew Match" right={<ChevronOn color={SAND} size={20} />} onPress={() => setOpen(true)} />
      </Card>
      <Lift open={open} onClose={() => setOpen(false)} title="Make this a Crew Match?" done="Keep it as a normal game" quiet>
        <View style={{ alignItems: "center", marginTop: -4, marginBottom: 18, gap: 12 }}>
          <Faces people={g.players.filter((p) => p.status === "in")} size={50} ring="#1B1210" />
          <Txt style={{ textAlign: "center", color: SOFT }}>{noWidow(line)}</Txt>
        </View>
        <Button label="Yes, make it count" busy={busy} onPress={make} style={{ borderRadius: 28 }} />
      </Lift>
    </>
  );
}

/** The score, how you stand with each of them, and anyone new to add. */
function Played({ a, say, reload }: { a: GameAfter; say: (t: string | null) => void; reload: () => void }) {
  const [busy, setBusy] = useState<string | null>(null);
  const x = a.score!;
  const me = x.us.find((p) => p.me) ?? null;
  const pair = (p: GameAfter["others"]) => [p[0] ?? null, p[1] ?? null];
  const befriend = async (p: GameAfter["others"][number]) => {
    setBusy(p.handle);
    say(null);
    const r = await askToBeFriends(p.handle);
    setBusy(null);
    if (r.ok) tap("success");
    say(r.ok && r.friends ? `You and ${callOf(p)} are friends now.` : r.ok ? null : r.words);
    reload();
  };
  const met = a.others.filter((p) => p.against.w + p.against.d + p.against.l > 1);
  const fresh = a.others.filter((p) => !p.friend);
  return (
    <View style={{ gap: 10, marginTop: 18 }}>
      <ScoreCard us={[x.us[0] ?? null, x.us[1] ?? null]} them={pair(x.them as GameAfter["others"])} sets={x.sets} ground={colors.card} />
      {met.map((p) => (
        <Card key={p.handle}>
          <Row
            front={<Faces people={me ? [me, p] : [p]} size={40} ring={colors.card} />}
            title={`You against ${callOf(p)}`}
            line={`${p.against.w} ${p.against.w === 1 ? "win" : "wins"} to ${p.against.l}`}
            right={<ChevronOn color={SAND} size={20} />}
            onPress={() => router.push({ pathname: "/head/[handle]", params: { handle: p.handle } })}
          />
        </Card>
      ))}
      {fresh.length ? (
        <Card>
          {fresh.map((p, i) => (
            <View key={p.handle}>
              {i ? <Rule /> : null}
              <Row
                front={<Face handle={callOf(p)} head={p.head} size={42} ground={p.head ? "#7A3216" : "#2A211E"} />}
                title={callOf(p)}
                line={p.asked ? "Friend request sent" : p.first && p.against.w + p.against.d + p.against.l <= 1 ? "Your first game together" : "Not a friend yet"}
                right={p.asked ? null : <RowButton label="Add friend" lit says={`Add ${callOf(p)} as a friend`} busy={busy === p.handle} onPress={() => befriend(p)} />}
              />
            </View>
          ))}
        </Card>
      ) : null}
    </View>
  );
}

/** The club hasn't joined, so there's nothing to bag. They can still ask for a coin. */
function NoCoin({ slug }: { slug: string }) {
  const uid = useUserId();
  const wants = useLoad(() => getClubWants(slug).catch(() => null), [slug]);
  const [mine, setMine] = useState<ClubWants | null>(null);
  const w = mine ?? wants.data;
  if (wants.loading && !w) return null;
  return (
    <View style={{ marginTop: 14 }}>
      {w?.open ? <WantClub slug={slug} wants={w} signedIn={!!uid} onChange={setMine} over="No Coin here yet" /> : <Txt style={{ color: SOFT }}>There’s no Coin to bag at this club yet.</Txt>}
    </View>
  );
}

type Bit = { g: Game; reload: () => void; say: (t: string | null) => void };

const LINE: Record<GamePlayer["status"], string> = { in: "In", interested: "Interested", invited: "Invited", out: "Can’t make it" };

/** Who's in, and for the host, who's waiting for a spot. */
function People({ g, over, reload, say }: Bit & { over: boolean }) {
  const [busy, setBusy] = useState<string | null>(null);
  const [who, setWho] = useState<{ p?: GamePlayer; x?: Guest } | null>(null);
  // Where I stand with everyone here. Null while loading, so nobody is offered as a new friend by mistake.
  const friends = useLoad(() => getFriends().catch(() => null), []);
  // A friend who isn't in the game sees the host and nothing else.
  if (!g.full)
    return (
      <View style={{ marginTop: 18 }}>
        <PersonRow handle={g.host.handle} head={g.host.head} name={g.host.name} line="Hosting" onPress={() => openHunter(g.host.handle)} />
        <Txt style={{ color: SOFT, marginTop: 8 }}>{g.spotsLeft ? spotsLeft(g.spotsLeft) : "The game’s full"}</Txt>
      </View>
    );
  const host = g.isHost && !over;
  // Everyone is in, so the list is the first card.
  const set = allIn(g) && !over && !g.players.some((p) => p.scanned);
  const act = async (key: string, run: () => Promise<unknown>) => {
    setBusy(key);
    say(null);
    const r = await run().catch(() => "failed");
    setBusy(null);
    setWho(null);
    if (r === "full") say("Every spot’s taken. Take someone off, or add a player first.");
    else if (r === "failed" || r === "not_found" || r === "not_answered") say("Couldn’t do that. Try again.");
    else tap("success");
    reload();
  };
  const standing = (p: GamePlayer) => (p.me || !friends.data ? "friend" : (friends.data.find((f) => f.handle.toLowerCase() === p.handle.toLowerCase())?.state ?? "none"));
  const befriend = async (p: GamePlayer) => {
    setBusy(p.handle);
    say(null);
    const r = await askToBeFriends(p.handle);
    setBusy(null);
    setWho(null);
    if (r.ok) tap("success");
    say(r.ok && r.friends ? `You and ${callOf(p)} are friends now.` : r.ok ? null : r.words);
    friends.reload();
  };
  /** Add, accept, or already asked. Nothing for friends. */
  const friendBit = (p: GamePlayer) => {
    const st = standing(p);
    if (st === "outgoing") return <Txt style={{ fontSize: 14.5, color: SAND }}>Friend request sent</Txt>;
    if (st === "incoming") return <RowButton label="Accept" says={`Accept ${callOf(p)}’s friend request`} busy={busy === p.handle} onPress={() => befriend(p)} />;
    return st === "none" ? <RowButton label="Add friend" says={`Add ${callOf(p)} as a friend`} busy={busy === p.handle} onPress={() => befriend(p)} /> : null;
  };
  const line = (p: GamePlayer) => (p.scanned ? "Scanned in" : p.host ? (p.me ? "You’re the host" : "Hosting") : p.booked ? (p.status === "in" ? "In, and booked" : "Says they’ve booked") : LINE[p.status]);
  const target = who?.p ? callOf(who.p) : (who?.x?.name ?? "");
  return (
    <View style={[{ marginTop: 18 }, set && { backgroundColor: colors.card, borderRadius: 26, paddingHorizontal: 14, paddingVertical: 6 }]}>
      {set ? null : (
        <Txt style={{ fontFamily: fonts.bodySemi, fontSize: 15, marginBottom: 6 }} accessibilityRole="header">
          {scannedLine(g.players) ?? (over ? "Who played" : spotsLine(g.spots - g.spotsLeft, g.spotsLeft))}
        </Txt>
      )}
      {g.players.map((p) => (
        <PersonRow key={p.handle} handle={p.handle} head={p.head} name={p.name} me={p.me} line={line(p)} onPress={p.me ? undefined : () => (host ? setWho({ p }) : openHunter(p.handle))} hint={host ? "See their profile, or take them off" : "Opens their profile"}>
          {host && p.status === "interested" && g.spotsLeft > 0 ? <RowButton label="Give a spot" says={`Give ${callOf(p)} a spot`} lit busy={busy === p.handle} onPress={() => act(p.handle, () => setGamePlayer(g.id, p.handle, true))} /> : friendBit(p)}
        </PersonRow>
      ))}
      {g.guests.map((x) => (
        <PersonRow key={x.id} handle={x.name} name={x.name} line={x.hasSpot ? "In, from the link" : x.booked ? "Says they’ve booked" : "Interested, from the link"} onPress={host ? () => setWho({ x }) : undefined} hint="Take them off the game">
          {host && !x.hasSpot && g.spotsLeft > 0 ? <RowButton label="Give a spot" says={`Give ${x.name} a spot`} lit busy={busy === String(x.id)} onPress={() => act(String(x.id), () => setGameGuest(x.id, true))} /> : null}
        </PersonRow>
      ))}
      <Lift open={!!who} onClose={() => setWho(null)} title={target} done="Close" quiet>
        <View style={{ gap: 10, marginBottom: 4 }}>
          {who?.p ? (
            <Button
              label="See their profile"
              onPress={() => {
                const h = who.p!.handle;
                setWho(null);
                openHunter(h);
              }}
              style={{ borderRadius: 28 }}
            />
          ) : null}
          {who?.p && (standing(who.p) === "none" || standing(who.p) === "incoming") ? (
            <Button kind="secondary" label={standing(who.p) === "none" ? "Add friend" : "Accept friend request"} busy={busy === who.p.handle} onPress={() => befriend(who.p!)} style={{ borderRadius: 28 }} />
          ) : null}
          <Button kind="secondary" label="Take them off the game" busy={!!busy} onPress={() => act("off", () => (who?.p ? setGamePlayer(g.id, who.p.handle, false) : removeGuest(who!.x!.id)))} style={{ borderRadius: 28 }} />
        </View>
      </Lift>
    </View>
  );
}

const spotsLeft = (n: number) => (n === 1 ? "One spot left" : `${n} spots left`);

/** Sends the game's page to any chat. People without the app can answer there too. */
export function shareGame(g: Game) {
  if (!g.linkCode || !g.startsAt) return;
  Share.share({ message: `Padel at ${g.club.name}, ${longDay(g.day)} at ${clock(g.startsAt)}. Are you in? ${env.siteUrl}/g/${g.linkCode}` }).catch(() => {});
}

const directionsTo = (slug: string) =>
  getClub(slug)
    .then((c) => c && openDirections(c))
    .catch(() => {});

function HostBar({ g, quiet, reload, say }: Bit & { /** Scanning is the thing to do now. */ quiet: boolean }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const friends = useLoad(() => getFriendPicks().catch(() => []), []);
  const on = new Set(g.players.map((p) => p.handle));
  const shut = () => {
    setOpen(false);
    setPicked(new Set());
  };
  const send = async () => {
    if (!picked.size) return shut();
    setBusy(true);
    const n = await inviteToGame(g.id, [...picked]).catch(() => 0);
    setBusy(false);
    shut();
    say(n ? null : "Couldn’t send that. Try again.");
    if (n) tap("success");
    reload();
  };
  if (allIn(g) && !quiet) return <Button label="Get directions" icon={<OutIcon color={colors.black} />} onPress={() => directionsTo(g.club.slug)} style={{ borderRadius: 28 }} />;
  return (
    <View style={{ flexDirection: "row", gap: 10 }}>
      <Button kind={quiet ? "secondary" : "primary"} label="Share the link" icon={<ShareIcon color={quiet ? colors.white : colors.black} />} onPress={() => shareGame(g)} style={{ flex: 1, borderRadius: 28 }} />
      <Button kind="secondary" label="Invite" onPress={() => setOpen(true)} style={{ borderRadius: 28 }} />
      <FriendsLift
        open={open}
        title="Invite friends"
        people={(friends.data ?? []).filter((p) => !on.has(p.handle))}
        picked={picked}
        onToggle={(h) =>
          setPicked((now) => {
            const next = new Set(now);
            if (!next.delete(h)) next.add(h);
            return next;
          })
        }
        onClose={shut}
        onDone={send}
        done={inviteLabel(picked.size)}
        busy={busy}
        empty="You’ve asked all your friends."
      />
    </View>
  );
}

/** Says yes or no, or books first on the club's own site and says so when they come back. */
function PlayerBar({ g, scan, reload, say }: Bit & { scan: boolean }) {
  const [busy, setBusy] = useState(false);
  const [asking, setAsking] = useState(false);
  const went = useRef(false);
  const host = callOf(g.host);
  const site = siteOf(g.bookingUrl);
  const booked = !!g.players.find((p) => p.me)?.booked;

  useEffect(() => {
    const sub = AppState.addEventListener("change", (state) => {
      if (state !== "active" || !went.current) return;
      went.current = false;
      setAsking(true);
    });
    return () => sub.remove();
  }, []);

  const answer = useCallback(
    async (a: "in" | "interested" | "booked" | "out") => {
      setBusy(true);
      say(null);
      const r = await answerGame(g.id, a).catch(() => null);
      setBusy(false);
      setAsking(false);
      if (r === "in" || r === "interested" || r === "out") {
        if (r !== "out") tap("success");
        if (a === "booked" && r === "interested") say(`We’ve told ${host} you’ve booked. They’ll confirm your spot.`);
      } else say(answerProblem(r, host));
      reload();
    },
    [g.id, host, reload, say],
  );
  const book = () => {
    if (!g.bookingUrl) return;
    countClub("game_book", g.club.slug);
    went.current = true;
    Linking.openURL(g.bookingUrl).catch(() => {
      went.current = false;
      say("Couldn’t open the booking page. Try again.");
    });
  };
  const directions = () => directionsTo(g.club.slug);

  if (scan) return <Button kind="secondary" label="Directions" onPress={directions} style={{ borderRadius: 26, height: 52 }} />;
  if (g.myStatus === "in" && (!g.bookingUrl || booked))
    return (
      <View style={{ flexDirection: "row", gap: 10 }}>
        <Button kind="secondary" label="I can’t play" busy={busy} onPress={() => answer("out")} style={{ flex: 2, borderRadius: 28, paddingHorizontal: 10 }} />
        <Button label="Get directions" icon={<OutIcon color={colors.black} />} onPress={directions} style={{ flex: 3, borderRadius: 28, paddingHorizontal: 10 }} />
      </View>
    );
  if (g.myStatus === "in")
    return (
      <View style={{ gap: 10 }}>
        <BookButton site={site} onPress={book} />
        <Button kind="secondary" label="I can’t play" busy={busy} onPress={() => answer("out")} style={{ borderRadius: 26, height: 52 }} />
        <Booked open={asking} host={host} busy={busy} onYes={() => answer("booked")} onNo={() => setAsking(false)} />
      </View>
    );
  // A friend's game, or one opened from a link: the host picks who plays.
  if (!g.full || g.myStatus === "interested")
    return (
      <View style={{ gap: 10 }}>
        {g.myStatus === "interested" ? <Txt style={{ textAlign: "center", color: SOFT }}>{booked ? `${host} knows you’ve booked` : `${host} knows you’re interested`}</Txt> : null}
        {g.full && g.spotsLeft <= 0 && !booked ? <Txt style={{ textAlign: "center", color: SOFT }}>Every spot’s taken for now</Txt> : g.full && g.bookingUrl && !booked ? <BookButton site={site} onPress={book} /> : null}
        {g.myStatus === "interested" ? (
          <Button kind="secondary" label="Not interested any more" busy={busy} onPress={() => answer("out")} style={{ borderRadius: 26, height: 52 }} />
        ) : (
          <Button label="I’m interested" busy={busy} onPress={() => answer("interested")} style={{ borderRadius: 28 }} />
        )}
        <Booked open={asking} host={host} busy={busy} onYes={() => answer("booked")} onNo={() => setAsking(false)} />
      </View>
    );
  const full = g.spotsLeft <= 0;
  return (
    <View style={{ gap: 10 }}>
      {full ? <Txt style={{ textAlign: "center", color: SOFT }}>Every spot’s taken for now</Txt> : g.bookingUrl ? <BookButton site={site} onPress={book} /> : <Button label="I’m in" busy={busy} onPress={() => answer("in")} style={{ borderRadius: 28 }} />}
      <View style={{ flexDirection: "row", gap: 10 }}>
        {full ? <Button kind="secondary" label="I’m interested" busy={busy} onPress={() => answer("interested")} style={s.half} /> : g.bookingUrl ? <Button kind="secondary" label="I’m in already" busy={busy} onPress={() => answer("in")} style={s.half} /> : null}
        {g.myStatus === "out" ? null : <Button kind="secondary" label="Can’t make it" busy={busy} onPress={() => answer("out")} style={s.half} />}
      </View>
      <Booked open={asking} host={host} busy={busy} onYes={() => answer("booked")} onNo={() => setAsking(false)} />
    </View>
  );
}

function BookButton({ site, onPress }: { site: string | null; onPress: () => void }) {
  return (
    <View>
      <Pressable
        onPress={() => {
          tap("medium");
          onPress();
        }}
        accessibilityRole="link"
        accessibilityLabel={`Book my spot. Opens ${site}`}
        style={({ pressed }) => [s.book, { backgroundColor: pressed ? "#DCD6D2" : colors.white }]}
      >
        <Txt style={{ fontFamily: fonts.bodySemi, fontSize: 17, color: colors.black }}>Book my spot</Txt>
        <OutIcon color={colors.black} />
      </Pressable>
      <Txt style={{ fontSize: 14.5, color: SAND, textAlign: "center", marginTop: 8 }}>{`Opens ${site}`}</Txt>
    </View>
  );
}

function Booked({ open, host, busy, onYes, onNo }: { open: boolean; host: string; busy: boolean; onYes: () => void; onNo: () => void }) {
  return (
    <Lift open={open} onClose={onNo} title="Did you book your spot?" done="Not yet" quiet>
      <Txt style={{ fontSize: 16, lineHeight: 23, color: SOFT, marginTop: -8, marginBottom: 18 }}>{noWidow(`We’ll tell ${host} and add it to your calendar.`)}</Txt>
      <Button label="Yes, I’m in" busy={busy} onPress={onYes} style={{ borderRadius: 28 }} />
    </Lift>
  );
}

const s = StyleSheet.create({
  does: { flexDirection: "row", alignItems: "center", gap: 13, minHeight: 82, marginTop: 14, paddingVertical: 10, paddingLeft: 12, paddingRight: 16, borderRadius: 26 },
  book: { flexDirection: "row", height: 56, borderRadius: 28, alignItems: "center", justifyContent: "center", gap: 10 },
  half: { flex: 1, borderRadius: 26, height: 52, paddingHorizontal: 10 },
});
