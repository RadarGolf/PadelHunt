import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Pressable, View } from "react-native";
import { useUserId } from "@/lib/auth";
import { useAway } from "@/lib/away";
import { answerCourtAsk, askAboutCourt, getCourt, type CourtPage } from "@/lib/courts";
import { useLoad } from "@/lib/data";
import { clubPins, photoOf, useNear } from "@/lib/near";
import { useNow } from "@/lib/now";
import { getForecast, planGame, type Forecast } from "@/lib/plan";
import { callOf, forecastLine, planProblem } from "@/lib/plan-words";
import { londonToday } from "@/lib/streak";
import { countClub } from "@/lib/usage";
import { agoLine, courtPrice, courtWhen, freeThen } from "@/lib/when-words";
import { colors, fonts } from "@/theme";
import { Face } from "@/ui/club";
import { CheckIcon, OutIcon } from "@/ui/icons";
import { Button, ErrorNote, Loading, Txt, tap } from "@/ui/kit";
import { Lift } from "@/ui/Lift";
import { Card, Label, Page, PhotoPage, Row, Rule, Small } from "@/ui/Page";
import { ForecastCoin, SAND, SOFT, Tick } from "@/ui/plan";
import { LitCard, noWidow } from "@/ui/quest";

/** One free court: book it, or ask who'd play first. */
export default function CourtScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const uid = useUserId();
  const near = useNear();
  const load = useLoad(() => (uid && near.ready ? getCourt(Number(id), near.at) : Promise.resolve(null)), [id, uid, near.ready, near.at?.lat, near.at?.lng]);
  const f = useLoad(() => (load.data?.club.canScan ? getForecast(load.data.club.slug, load.data.startsAt).catch(() => null) : Promise.resolve(null)), [load.data?.club.slug]);
  if (load.data) return <Court c={load.data} f={f.data} reload={load.reload} />;
  return (
    <Page title="Free court" home="/courts">
      {load.error ? <ErrorNote message={load.error} onRetry={load.reload} /> : load.loading || (uid && !near.ready) ? <Loading /> : <Txt style={{ color: SOFT }}>{noWidow(uid ? "This court isn’t listed any more." : "Sign in to see this court.")}</Txt>}
    </Page>
  );
}

function Court({ c, f, reload }: { c: CourtPage; f: Forecast | null; reload: () => void }) {
  const today = londonToday();
  const now = useNow();
  const pins = useLoad(clubPins);
  const [off, setOff] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<string | null>(null);
  const [booked, setBooked] = useState(false);
  const away = useAway(() => setBooked(true));
  const picked = c.friends.filter((p) => !off.has(p.handle));
  const does = forecastLine(f);
  const helps = does?.quest ? (does.quest.finishes ? `Finishes ${does.quest.title}` : `Helps ${does.quest.title}`) : null;
  const asked = c.asked.length > 0;
  // A friend found it and asked: they book, so this page only needs a yes or a no.
  const guest = c.askedMe && !asked ? c.askedMe : null;

  const book = () => {
    countClub("club_book", c.club.slug);
    away(c.bookingUrl);
  };
  const askThem = async () => {
    setBusy(true);
    setSaid(null);
    const n = await askAboutCourt(c.id, picked.map((p) => p.handle)).catch(() => 0);
    setBusy(false);
    if (n) tap("success");
    else setSaid("Couldn’t ask them. Try again.");
    reload();
  };
  const answer = async (yes: boolean) => {
    setBusy(true);
    setSaid(null);
    const ok = await answerCourtAsk(c.id, yes).catch(() => null);
    setBusy(false);
    if (ok == null) setSaid("Couldn’t send that. Try again.");
    else tap("success");
    reload();
  };
  /** Booked, so it goes in the calendar with whoever's coming. */
  const addGame = async () => {
    setBusy(true);
    const invite = asked ? c.asked.filter((a) => a.answer !== "no").map((a) => a.handle) : picked.map((p) => p.handle);
    try {
      const r = await planGame({ club: c.club.slug, startsAt: c.startsAt, spots: 4, friendsCanSee: true, note: "", link: null }, invite);
      const problem = planProblem(r.result);
      if (problem || !r.id) return setSaid(problem ?? planProblem("failed"));
      tap("success");
      router.replace({ pathname: "/game/[id]", params: { id: r.id } });
    } catch {
      setSaid(planProblem("failed"));
    } finally {
      setBooked(false);
      setBusy(false);
    }
  };

  const bookButton = <Button label="Book this court" after={<OutIcon color={colors.black} />} onPress={book} style={{ borderRadius: 28 }} />;
  const bar = c.gone ? (
    <Button label="See other courts" onPress={() => router.dismissTo("/courts")} style={{ borderRadius: 28 }} />
  ) : guest ? (
    guest.answer ? undefined : (
      <>
        <Button label="I’m up for it" busy={busy} onPress={() => answer(true)} style={{ borderRadius: 28 }} />
        <Button kind="secondary" label="Not this time" disabled={busy} onPress={() => answer(false)} style={{ borderRadius: 28 }} />
      </>
    )
  ) : asked || !picked.length ? (
    bookButton
  ) : (
    <>
      {bookButton}
      <Button kind="secondary" label={picked.length === 1 ? `Ask ${callOf(picked[0]!)} first` : "Ask them first"} busy={busy} onPress={askThem} style={{ borderRadius: 28 }} />
    </>
  );

  return (
    <>
      <PhotoPage
        photo={photoOf(pins.data, c.club.slug)}
        over={[c.club.name, c.club.town].filter(Boolean).join(", ")}
        title={courtWhen(c.startsAt, today)}
        facts={[`${c.minutes} minutes`, c.indoor == null ? null : c.indoor ? "Indoor" : "Outdoor", courtPrice(c.price)]}
        home="/courts"
        said={said}
        tall
        bar={bar}
      >
        {c.gone ? <Txt style={{ color: SOFT }}>{noWidow("This court’s been taken, or its time has passed.")}</Txt> : null}
        {!c.gone && c.club.canScan && (does || !c.bagged) ? (
          <LitCard share={0.5} style={{ flexDirection: "row", alignItems: "center", gap: 14, minHeight: 86, paddingHorizontal: 16, paddingVertical: 10, borderRadius: 26 }}>
            <ForecastCoin f={f} size={56} />
            <View style={{ flex: 1 }}>
              <Txt style={{ fontFamily: fonts.bodySemi, fontSize: 17 }}>{c.bagged ? does!.title : "A new club for you"}</Txt>
              <Txt style={{ fontSize: 14.5, color: SOFT }} numberOfLines={2}>
                {(c.bagged ? does!.line : helps) ?? "Its coin is waiting at the desk"}
              </Txt>
            </View>
          </LitCard>
        ) : null}

        {guest ? (
          <Card style={{ marginTop: 22 }}>
            <Row
              front={<Face handle={guest.handle} head={guest.head} size={46} ground="#7A3216" />}
              title={guest.answer === "yes" ? `You told ${callOf(guest)} you’re up for it` : guest.answer === "no" ? `You told ${callOf(guest)} no` : `${callOf(guest)} wants you here`}
              line={guest.answer === "yes" ? "You’ll get an invite once it’s booked" : guest.answer === "no" ? "Changed your mind? Send them a message" : "They haven’t booked it yet"}
            />
          </Card>
        ) : asked ? (
          <>
            <Card style={{ marginTop: 22 }}>
              {c.asked.map((a, i) => (
                <View key={a.handle}>
                  {i ? <Rule /> : null}
                  <Row
                    front={<Face handle={a.handle} head={a.head} size={46} ground="#7A3216" />}
                    title={callOf(a)}
                    line={a.answer === "no" ? "Can’t make it" : agoLine(a.answer ? "Said yes" : "Asked", a.at, now)}
                    right={a.answer === "yes" ? <Tick size={30} /> : <Txt style={{ fontSize: 15, color: SAND }}>{a.answer === "no" ? "No" : "Waiting"}</Txt>}
                  />
                </View>
              ))}
            </Card>
            {c.gone ? null : <Small>The court isn’t held for you, so book soon if you want it.</Small>}
          </>
        ) : c.friends.length && !c.gone ? (
          <>
            <Label>{freeThen(c.startsAt, today)}</Label>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 14 }}>
              {c.friends.slice(0, 8).map((p) => {
                const on = !off.has(p.handle);
                return (
                  <Pressable
                    key={p.handle}
                    onPress={() => {
                      tap();
                      setOff((now) => {
                        const next = new Set(now);
                        if (!next.delete(p.handle)) next.add(p.handle);
                        return next;
                      });
                    }}
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: on }}
                    accessibilityLabel={callOf(p)}
                    style={{ width: 66, alignItems: "center" }}
                  >
                    <Face handle={p.handle} head={p.head} size={56} ground="#7A3216" style={{ opacity: on ? 1 : 0.45 }} />
                    {on ? (
                      <View style={{ position: "absolute", right: 0, top: 36 }}>
                        <Tick size={22} />
                      </View>
                    ) : null}
                    <Txt style={{ fontFamily: fonts.bodyMedium, fontSize: 14, marginTop: 7 }} numberOfLines={1}>
                      {callOf(p)}
                    </Txt>
                  </Pressable>
                );
              })}
            </View>
            {picked.length ? <Txt style={{ fontSize: 14.5, color: SAND, marginTop: 14 }}>They’ll get an invite once you’ve booked.</Txt> : null}
          </>
        ) : null}
      </PhotoPage>
      <Lift open={booked} onClose={() => setBooked(false)} title="Did you book it?" done="Not yet" quiet>
        <Txt style={{ color: SOFT, marginTop: -8, marginBottom: 18 }}>{noWidow("We’ll put the game in your calendar and send the invites.")}</Txt>
        <Button label="Yes, it’s booked" icon={<CheckIcon color={colors.black} />} busy={busy} onPress={addGame} style={{ borderRadius: 28 }} />
      </Lift>
    </>
  );
}
