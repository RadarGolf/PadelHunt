import { router, useLocalSearchParams } from "expo-router";
import { useState, type ReactNode } from "react";
import { Linking, Platform, Pressable, Share, TextInput, View } from "react-native";
import { useUserId } from "@/lib/auth";
import { useAway } from "@/lib/away";
import { getCourts } from "@/lib/courts";
import { getProfile, useLoad } from "@/lib/data";
import { env } from "@/lib/env";
import { getEvent, getWhatsOn, inviteToEvent, joinEvent, leaveEvent, sayBooked, tapEvent, type ClubEvent, type EventQuest } from "@/lib/events";
import { openTab } from "@/lib/nav";
import { clubPins, photoOf, useNear } from "@/lib/near";
import { useNow } from "@/lib/now";
import { addToPhone } from "@/lib/phone-calendar";
import { getFriendPicks } from "@/lib/plan";
import { cap, clock, gameWhen, londonClock, longDay, siteOf, weekday } from "@/lib/plan-words";
import { londonToday } from "@/lib/streak";
import { countClub } from "@/lib/usage";
import { inWords } from "@/lib/visit";
import { awayLine, goingLine, joinProblem, lengthLine, levelLine, priceLine, questCount } from "@/lib/when-words";
import { colors, fonts } from "@/theme";
import { GlassButton } from "@/ui/club";
import { BellIcon } from "@/ui/club-icons";
import { QuestCoin } from "@/ui/coin";
import { FriendsLift, inviteLabel } from "@/ui/game";
import { CalendarIcon, CheckIcon, FriendsIcon, OutIcon, PlaceIcon, ShareIcon } from "@/ui/icons";
import { Button, ErrorNote, Loading, Txt, tap } from "@/ui/kit";
import { Lift } from "@/ui/Lift";
import { Card, Hot, Label, Page, Pair, PhotoPage, RoundIcon, Row, Rule, Small } from "@/ui/Page";
import { Faces, HotBar, SAND, SOFT } from "@/ui/plan";
import { LitCard, noWidow } from "@/ui/quest";
import { ToggleRow } from "@/ui/Toggle";
import { BoltRow, EventRow } from "@/ui/when";

type Detail = ClubEvent & { quest: EventQuest | null };

/** One club event: book it with the club, or take a place on its list. */
export default function EventScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const uid = useUserId();
  const near = useNear();
  const load = useLoad(() => (uid && near.ready ? getEvent(id, near.at) : Promise.resolve(null)), [id, uid, near.ready, near.at?.lat, near.at?.lng]);
  if (load.data) return <Event e={load.data} uid={uid!} at={near.at} reload={load.reload} />;
  return (
    <Page title="Event" home="/whats-on">
      {load.error ? (
        <ErrorNote message={load.error} onRetry={load.reload} />
      ) : load.loading || (uid && !near.ready) ? (
        <Loading />
      ) : uid ? (
        <Txt style={{ color: SOFT }}>{noWidow("This event isn’t listed any more.")}</Txt>
      ) : (
        <>
          <Txt style={{ color: SOFT, marginBottom: 18 }}>{noWidow("Sign in to see this event and save your place.")}</Txt>
          <Button label="Sign in" onPress={() => router.push("/sign-in")} style={{ borderRadius: 28 }} />
        </>
      )}
    </Page>
  );
}

const phoneEvent = (e: ClubEvent) => ({ title: `${e.title} at ${e.club.name}`, startsAt: e.startsAt, endsAt: e.endsAt, place: [e.club.name, e.club.town].filter(Boolean).join(", "), notes: "Scan the club’s PadelHunt code when you arrive." });

function Event({ e, uid, at, reload }: { e: Detail; uid: string; at: { lat: number; lng: number } | null; reload: () => void }) {
  const today = londonToday();
  const now = useNow();
  const pins = useLoad(clubPins);
  const profile = useLoad(() => getProfile(uid).catch(() => null), [uid]);
  const [typed, setTyped] = useState<string | null>(null);
  const [adult, setAdult] = useState(false);
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<string | null>(null);
  const [lift, setLift] = useState<"booked" | "going" | "leave" | "friends" | null>(null);
  const away = useAway(() => setLift("booked"));

  const list = e.booking === "list";
  const left = list && e.places != null ? Math.max(0, e.places - (e.taken ?? 0)) : null;
  // Someone already waiting is first in line for a place that opens.
  const full = left === 0 || (list && e.waiting > 0);
  const going = e.mine === "going";
  const offered = e.mine === "offered" && !!e.offeredUntil && Date.parse(e.offeredUntil) > now;
  const waiting = e.mine === "waiting";
  const closed = e.off || e.over;
  const name = (typed ?? profile.data?.displayName?.trim().split(/\s+/)[0] ?? "").trim();
  const site = siteOf(e.bookingUrl);
  const pin = pins.data?.find((p) => p.slug === e.club.slug);

  const run = async (go: () => Promise<string | boolean>, then?: () => void) => {
    setBusy(true);
    setSaid(null);
    const r = await go().catch(() => "failed");
    setBusy(false);
    const problem = r === true || r === "out" ? null : joinProblem(String(r));
    if (problem) setSaid(problem);
    else {
      tap("success");
      then?.();
    }
    reload();
  };
  const join = () => run(() => joinEvent(e.id, name, adult));
  const book = () => {
    if (!e.bookingUrl) return;
    tapEvent(e.id);
    away(e.bookingUrl);
  };
  const phone = async () => {
    const problem = await addToPhone(phoneEvent(e));
    if (problem) setSaid(problem);
  };
  const directions = () => {
    countClub("club_directions", e.club.slug);
    const to = pin ? `${pin.lat},${pin.lng}` : encodeURIComponent([e.club.name, e.club.town].filter(Boolean).join(", "));
    Linking.openURL(Platform.OS === "ios" ? `maps://?daddr=${to}` : `https://www.google.com/maps/dir/?api=1&destination=${to}`).catch(() => {});
  };
  const share = () => Share.share({ message: `${e.title} at ${e.club.name}, ${longDay(e.day)} at ${clock(e.startsAt)}. Fancy it? ${env.siteUrl}/e/${e.id}` }).catch(() => {});
  const club = () => router.push({ pathname: "/club/[slug]", params: { slug: e.club.slug } });

  const nameCard = (
    <Card style={{ marginTop: 20, paddingHorizontal: 0 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 14, minHeight: 68, paddingHorizontal: 18 }}>
        <View style={{ flex: 1 }}>
          <Txt style={{ fontFamily: fonts.bodySemi, fontSize: 16.5 }}>Your first name</Txt>
          <Txt style={{ fontSize: 14.5, color: SAND }}>The club sees this at the door</Txt>
        </View>
        <TextInput
          value={typed ?? name}
          onChangeText={setTyped}
          maxLength={20}
          placeholder="Add it"
          placeholderTextColor={SAND}
          selectionColor={colors.orangeHot}
          autoComplete="given-name"
          autoCorrect={false}
          returnKeyType="done"
          accessibilityLabel="Your first name"
          style={{ width: 120, height: 48, textAlign: "right", fontFamily: fonts.bodySemi, fontSize: 16.5, color: colors.white, outlineWidth: 0 }}
        />
      </View>
      {e.adultsOnly ? (
        <>
          <View style={{ marginHorizontal: 18 }}>
            <Rule />
          </View>
          <ToggleRow title="I’m 18 or over" value={adult} onChange={setAdult} />
        </>
      ) : null}
    </Card>
  );
  const clubRow = <Row front={<Front icon={<PlaceIcon color={colors.white} size={22} />} />} title={e.club.name} line={awayLine(e.club.town, e.metres)} onPress={club} hint="Opens the club" />;
  const notReady = !name || (e.adultsOnly && !adult);

  let bar: ReactNode;
  let body: ReactNode;
  if (e.off) {
    bar = <Button label="Find another event" onPress={() => openTab("/whats-on")} style={{ borderRadius: 28 }} />;
    body = (
      <>
        <Card style={{ flexDirection: "row", gap: 14, paddingVertical: 16, paddingHorizontal: 16 }}>
          <RoundIcon size={42}>
            <BellIcon color={colors.white} size={20} />
          </RoundIcon>
          <View style={{ flex: 1 }}>
            <Txt style={{ fontFamily: fonts.bodySemi, fontSize: 16.5 }}>{`${e.club.name} says`}</Txt>
            <Txt style={{ color: SOFT, lineHeight: 23, marginTop: 1 }}>{noWidow(e.offMessage ?? "Sorry, this one’s been called off.")}</Txt>
          </View>
        </Card>
        {e.mine && e.mine !== "out" ? <Small left>It’s out of your PadelHunt calendar. If you added it to your phone, delete it there too.</Small> : null}
        <OpenCourts day={e.day} evening={e.part === "evening"} at={at} />
      </>
    );
  } else if (e.over) {
    bar = <Button label="See what’s on" onPress={() => openTab("/whats-on")} style={{ borderRadius: 28 }} />;
    body = (
      <>
        <Txt style={{ color: SOFT, marginBottom: 18 }}>{noWidow(e.scanned ? "You scanned in at this one. See you at the next." : "This one’s been and gone.")}</Txt>
        <Card>{clubRow}</Card>
      </>
    );
  } else if (going) {
    const by = new Date(Date.parse(e.startsAt) - 2 * 3_600_000).toISOString();
    const sameDay = londonClock(by).day === e.day;
    bar = (
      <>
        <Button label="Get directions" after={<OutIcon color={colors.black} />} onPress={directions} style={{ borderRadius: 28 }} />
        <Button kind="secondary" label="I can’t make it" onPress={() => setLift("leave")} style={{ borderRadius: 28 }} />
      </>
    );
    body = (
      <>
        <Hot style={{ flexDirection: "row", alignItems: "center", gap: 14, minHeight: 78, paddingHorizontal: 18, paddingVertical: 12 }}>
          <View style={{ width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center", backgroundColor: colors.white }}>
            <CheckIcon color={colors.black} />
          </View>
          <View style={{ flex: 1 }}>
            <Txt style={{ fontFamily: fonts.bodySemi, fontSize: 17 }}>{e.scanned ? "You’re scanned in" : list ? "You have a place" : "You’re going"}</Txt>
            <Txt style={{ fontSize: 14.5 }}>{e.scanned ? "Have a good one" : e.club.canScan ? "Scan the club’s code when you arrive" : "Have a good one"}</Txt>
          </View>
        </Hot>
        {e.quest && !e.scanned ? <QuestLine quest={e.quest} style={{ marginTop: 10 }} /> : null}
        <Card style={{ marginTop: 20 }}>
          {clubRow}
          <Rule />
          <Row front={<Front icon={<CalendarIcon color={colors.white} />} />} title="Add to my phone calendar" line={`${clock(e.startsAt)} to ${clock(e.endsAt)}`} onPress={phone} />
          <Rule />
          <Row
            front={e.friends.length ? <Faces people={e.friends} size={34} ring={colors.card} max={2} /> : <Front icon={<FriendsIcon color={colors.white} size={22} />} />}
            title={goingLine(e.friends) ?? "Invite a friend"}
            line={e.friends.length ? "Invite someone else" : left == null ? "Ask someone to come along" : full ? "They’d join the waiting list" : `${cap(inWords(left))} ${left === 1 ? "place" : "places"} left`}
            onPress={() => setLift("friends")}
          />
        </Card>
        {list && !e.scanned && sameDay && Date.parse(by) > now ? <Small>{`If you can’t make it, tell us by ${clock(by)} on the day so someone else can play.`}</Small> : null}
      </>
    );
  } else if (list) {
    const taken = Math.min(e.taken ?? 0, e.places ?? 0);
    bar = offered ? (
      <>
        <Button label="Take the place" busy={busy} onPress={join} style={{ borderRadius: 28 }} />
        <Button kind="secondary" label="Let it go" disabled={busy} onPress={() => run(() => leaveEvent(e.id))} style={{ borderRadius: 28 }} />
      </>
    ) : waiting ? (
      <Button kind="secondary" label="Leave the waiting list" busy={busy} onPress={() => run(() => leaveEvent(e.id))} style={{ borderRadius: 28 }} />
    ) : e.mine === "removed" ? undefined : (
      <Button label={full ? "Join the waiting list" : "Take a place"} busy={busy} disabled={notReady} onPress={join} style={{ borderRadius: 28 }} />
    );
    body = (
      <>
        {offered ? (
          <Hot style={{ paddingHorizontal: 18, paddingVertical: 16, marginBottom: 10 }}>
            <Txt style={{ fontFamily: fonts.bodySemi, fontSize: 17 }}>A place has opened for you</Txt>
            <Txt style={{ fontSize: 14.5 }}>{`It’s yours until ${clock(e.offeredUntil!)}, then it goes to the next person.`}</Txt>
          </Hot>
        ) : (
          <Card style={{ paddingVertical: 15 }}>
            <View style={{ flexDirection: "row", alignItems: "center", marginBottom: 12 }}>
              <Txt style={{ flex: 1, fontFamily: fonts.bodySemi, fontSize: 16.5 }}>{!left ? "It’s full" : `${cap(inWords(left))} ${left === 1 ? "place" : "places"} left`}</Txt>
              <Txt style={{ fontSize: 14.5, color: SAND }}>{`${taken} of ${e.places}`}</Txt>
            </View>
            <HotBar value={e.places ? taken / e.places : 0} />
          </Card>
        )}
        {waiting ? (
          <Card style={{ marginTop: 20, paddingVertical: 15 }}>
            <Txt style={{ fontFamily: fonts.bodySemi, fontSize: 16.5 }}>You’re on the waiting list</Txt>
            <Txt style={{ color: SOFT, lineHeight: 22, marginTop: 3 }}>{noWidow("If a place opens, we’ll offer it to you. You’ll have two hours to say yes before it goes to the next person.")}</Txt>
          </Card>
        ) : full && !offered && e.mine !== "removed" ? (
          <Card style={{ marginTop: 20, paddingVertical: 15 }}>
            <Txt style={{ fontFamily: fonts.bodySemi, fontSize: 16.5 }}>{e.waiting ? `${cap(inWords(e.waiting))} ${e.waiting === 1 ? "person is" : "people are"} waiting` : "You’d be first in line"}</Txt>
            <Txt style={{ color: SOFT, lineHeight: 22, marginTop: 3 }}>{noWidow("If a place opens, we’ll offer it to you. You’ll have two hours to say yes before it goes to the next person.")}</Txt>
          </Card>
        ) : null}
        {e.details ? <Txt style={{ color: SOFT, lineHeight: 23, marginTop: 20, paddingHorizontal: 4 }}>{noWidow(e.details)}</Txt> : null}
        {e.mine === "removed" ? <Small left>{joinProblem("removed")!}</Small> : waiting || offered ? null : nameCard}
        {full || e.mine === "removed" ? null : <Small left>Can’t make it? Tell us, and your place goes to the next person waiting.</Small>}
        {full && !offered ? <Others e={e} at={at} photo={(slug) => photoOf(pins.data, slug)} /> : null}
        {e.quest && !full ? <QuestLine quest={e.quest} style={{ marginTop: 18 }} /> : null}
        <Card style={{ marginTop: 20 }}>
          {e.friends.length ? (
            <>
              <Row front={<Faces people={e.friends} size={34} ring={colors.card} max={2} />} title={goingLine(e.friends)!} />
              <Rule />
            </>
          ) : null}
          {clubRow}
        </Card>
      </>
    );
  } else {
    bar = (
      <>
        <Button label="Book with the club" after={<OutIcon color={colors.black} />} onPress={book} style={{ borderRadius: 28 }} />
        {site ? <Txt style={{ textAlign: "center", fontSize: 14.5, color: SAND }}>{`Opens ${site}`}</Txt> : null}
      </>
    );
    body = (
      <>
        {e.details ? <Txt style={{ color: SOFT, lineHeight: 23, marginBottom: 20 }}>{noWidow(e.details)}</Txt> : null}
        {e.quest ? <QuestLine quest={e.quest} /> : null}
        <Card style={{ marginTop: e.quest ? 12 : 0 }}>
          {e.going ? (
            <>
              <Row front={e.friends.length ? <Faces people={e.friends} size={38} ring={colors.card} max={2} /> : <Front icon={<FriendsIcon color={colors.white} size={22} />} />} title={goingLine(e.friends) ?? `${e.going} going so far`} line={e.friends.length ? `${e.going} from PadelHunt so far` : "From PadelHunt"} />
              <Rule />
            </>
          ) : null}
          {clubRow}
        </Card>
      </>
    );
  }

  return (
    <>
      <PhotoPage
        photo={photoOf(pins.data, e.club.slug)}
        over={gameWhen(today, e.day, e.startsAt)}
        title={e.title}
        facts={e.off ? ["Called off"] : going ? [] : [priceLine(e.price), lengthLine(e.startsAt, e.endsAt), levelLine(e.level), e.adultsOnly ? "18+" : null, e.doubleXp ? "Double XP" : null]}
        home="/whats-on"
        dim={e.off}
        said={said}
        tall={going || offered || !list}
        bar={bar}
        right={
          closed ? null : (
            <GlassButton label="Share this event" onPress={share}>
              <ShareIcon color={colors.white} />
            </GlassButton>
          )
        }
      >
        {body}
      </PhotoPage>

      <Lift open={lift === "booked"} onClose={() => setLift(null)} title="Did you book it?" done="Not yet" quiet>
        <Txt style={{ color: SOFT, marginTop: -8, marginBottom: 18 }}>{noWidow("We’ll put it in your calendar and remind you the day before.")}</Txt>
        <Button label="Yes, I’m going" icon={<CheckIcon color={colors.black} />} busy={busy} onPress={() => run(() => sayBooked(e.id, true), () => setLift("going"))} style={{ borderRadius: 28 }} />
      </Lift>
      <GoingLift e={e} open={lift === "going"} onClose={() => setLift(null)} onPhone={phone} onUndo={() => run(() => sayBooked(e.id, false), () => setLift(null))} />
      <Lift open={lift === "leave"} onClose={() => setLift(null)} title="Can’t make it?" done="I’m still going">
        <Txt style={{ color: SOFT, marginTop: -8, marginBottom: 18 }}>{noWidow(list ? "Your place goes to the next person waiting, so you might not get it back." : "We’ll take it out of your calendar. You’ll need to cancel with the club yourself.")}</Txt>
        <Button kind="secondary" label={list ? "Give up my place" : "Take it out"} busy={busy} onPress={() => run(() => (list ? leaveEvent(e.id) : sayBooked(e.id, false)), () => setLift(null))} style={{ borderRadius: 28 }} />
      </Lift>
      {lift === "friends" ? <Invite e={e} onClose={() => setLift(null)} say={setSaid} /> : null}
    </>
  );
}

const Front = ({ icon }: { icon: ReactNode }) => <View style={{ width: 30, alignItems: "center" }}>{icon}</View>;

function QuestLine({ quest, style }: { quest: EventQuest; style?: { marginTop: number } }) {
  return (
    <Pressable onPress={() => router.push({ pathname: "/quest/[slug]", params: { slug: quest.slug } })} accessibilityRole="button" accessibilityLabel={`Counts towards ${quest.title}. ${questCount(quest)}`} style={style}>
      <LitCard share={0.5} style={{ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 82, paddingHorizontal: 14, paddingVertical: 10, borderRadius: 26 }}>
        <QuestCoin slug={quest.slug} size={56} label="✓" metal="bronze" />
        <View style={{ flex: 1 }}>
          <Txt style={{ fontFamily: fonts.bodySemi, fontSize: 16.5 }} numberOfLines={2}>{`Counts towards ${quest.title}`}</Txt>
          <Txt style={{ fontSize: 14.5, color: SOFT }}>{questCount(quest)}</Txt>
        </View>
      </LitCard>
    </Pressable>
  );
}

/** Something else to go to when this one's full. */
function Others({ e, at, photo }: { e: ClubEvent; at: { lat: number; lng: number } | null; photo: (slug: string) => string | null }) {
  const load = useLoad(() => getWhatsOn(at).catch(() => null), [e.id]);
  const open = (load.data?.events ?? []).filter((x) => x.id !== e.id && !x.mine && (x.places == null || (x.taken ?? 0) < x.places));
  const best = [...open.filter((x) => x.kind === e.kind), ...open.filter((x) => x.kind !== e.kind)].slice(0, 2);
  if (!best.length) return null;
  return (
    <>
      <Label>Or try one of these</Label>
      <View style={{ gap: 10 }}>
        {best.map((x) => (
          <EventRow key={x.id} e={x} photo={photo(x.club.slug)} />
        ))}
      </View>
    </>
  );
}

/** Courts near you on the day an event was called off. */
function OpenCourts({ day, evening, at }: { day: string; evening: boolean; at: { lat: number; lng: number } | null }) {
  const load = useLoad(() => getCourts(at).catch(() => null), [day]);
  const courts = (load.data?.courts ?? []).filter((c) => londonClock(c.startsAt).day === day);
  if (!courts.length) return null;
  const prices = courts.map((c) => c.price).filter((p) => p != null);
  const from = prices.length ? priceLine(Math.min(...prices)) : null;
  return (
    <>
      <Label>{evening ? "Free that evening?" : "Free that day?"}</Label>
      <BoltRow title={courts.length === 1 ? "A court is open nearby" : `${cap(inWords(courts.length))} courts are open nearby`} line={from ? `From ${from}` : "See who has space"} onPress={() => openTab("/courts")} />
    </>
  );
}

/** Just said they've booked. */
function GoingLift({ e, open, onClose, onPhone, onUndo }: { e: ClubEvent; open: boolean; onClose: () => void; onPhone: () => void; onUndo: () => void }) {
  const [asked, setAsked] = useState<string | null>(null);
  const invite = async () => {
    const n = await inviteToEvent(e.id, [], true).catch(() => null);
    setAsked(n == null ? "Try again" : n ? `Asked ${inWords(n)}` : "Already asked");
    if (n) tap("success");
  };
  return (
    <Lift
      open={open}
      onClose={onClose}
      title={`You’re going on ${weekday(e.day)}`}
      head={
        <View style={{ marginBottom: 18 }}>
          <Hot style={{ width: 58, height: 58, borderRadius: 29, alignItems: "center", justifyContent: "center", marginBottom: 14 }}>
            <CheckIcon color={colors.white} size={26} />
          </Hot>
          <Txt v="display" style={{ fontSize: 27, lineHeight: 32 }} accessibilityRole="header">{`You’re going on ${weekday(e.day)}`}</Txt>
          <Txt style={{ color: SOFT, marginTop: 6 }}>{noWidow("It’s in your PadelHunt calendar, and we’ll remind you the day before.")}</Txt>
        </View>
      }
      done="I didn’t book in the end"
      quiet
      onDone={onUndo}
    >
      <Button label="Add to my phone calendar" icon={<CalendarIcon color={colors.black} />} onPress={onPhone} style={{ borderRadius: 28, marginBottom: 10 }} />
      <Pair>
        <Button kind="secondary" label={asked ?? "Invite my crew"} disabled={!!asked && asked !== "Try again"} onPress={invite} style={{ flex: 1, borderRadius: 28 }} />
        <Button kind="secondary" label="Done" onPress={onClose} style={{ flex: 1, borderRadius: 28 }} />
      </Pair>
    </Lift>
  );
}

function Invite({ e, onClose, say }: { e: ClubEvent; onClose: () => void; say: (t: string | null) => void }) {
  const friends = useLoad(() => getFriendPicks().catch(() => []), []);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [open, setOpen] = useState(true);
  const [busy, setBusy] = useState(false);
  const on = new Set(e.friends.map((f) => f.handle));
  // Unmounts once the panel has had time to slide away.
  const shut = () => {
    setOpen(false);
    setTimeout(onClose, 320);
  };
  const send = async () => {
    if (!picked.size) return shut();
    setBusy(true);
    const n = await inviteToEvent(e.id, [...picked]).catch(() => null);
    setBusy(false);
    say(n == null ? "Couldn’t send that. Try again." : n ? null : "They’ve already been asked.");
    if (n) tap("success");
    shut();
  };
  return (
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
      empty="Once you’ve added friends on PadelHunt, you can invite them here. You can also share the event."
    />
  );
}
