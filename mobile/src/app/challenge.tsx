import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { useUserId } from "@/lib/auth";
import { useLoad } from "@/lib/data";
import { challengeCrew, findCrews, type CrewFound } from "@/lib/league";
import { leagueProblem } from "@/lib/league-words";
import { clubPins, photoOf, useNear } from "@/lib/near";
import { addDays, cap, firstPick, londonIso } from "@/lib/plan-words";
import { londonToday } from "@/lib/streak";
import { inWords } from "@/lib/visit";
import { colors, fonts } from "@/theme";
import { Face } from "@/ui/club";
import { DateCard } from "@/ui/fixture";
import { Stepper } from "@/ui/game";
import { Button, Chip, ErrorNote, Loading, Txt, tap } from "@/ui/kit";
import { Card, Label, Page, Row } from "@/ui/Page";
import { SAND, SearchBox, SOFT, Tick } from "@/ui/plan";
import { noWidow } from "@/ui/quest";

/** A captain picks a crew, a date and a club, and sends it over. */
export default function ChallengeScreen() {
  const params = useLocalSearchParams<{ crew?: string; club?: string }>();
  const uid = useUserId();
  const today = londonToday();
  const near = useNear();
  const [text, setText] = useState("");
  const [words, setWords] = useState("");
  useEffect(() => {
    const wait = setTimeout(() => setWords(text.trim()), 300);
    return () => clearTimeout(wait);
  }, [text]);
  const crews = useLoad(() => (uid && near.ready ? findCrews(words, near.at) : Promise.resolve(null)), [uid, near.ready, words]);
  const pins = useLoad(clubPins);
  const [picked, setPicked] = useState<number | null>(params.crew ? Number(params.crew) : null);
  // Kept when a new search no longer lists it.
  const [chosen, setChosen] = useState<CrewFound | null>(null);
  const [two, setTwo] = useState(true);
  const [courts, setCourts] = useState(2);
  // A couple of weeks' notice, at the weekend.
  const [at, setAt] = useState(() => londonIso(addDays(firstPick(today), 14), "14:00"));
  const [busy, setBusy] = useState(false);
  const [wrong, setWrong] = useState<string | null>(null);
  const slug = params.club ?? near.homeClub?.slug ?? null;
  const club = pins.data?.find((p) => p.slug === slug) ?? null;
  const list = crews.data ?? [];
  const crew = list.find((c) => c.id === picked) ?? (chosen?.id === picked ? chosen : null);
  const pick = () => router.push({ pathname: "/pick-club", params: { to: "/challenge" } });

  const send = async () => {
    if (!club) return pick();
    if (!crew) return setWrong("Pick a crew to play first.");
    setBusy(true);
    setWrong(null);
    const r = await challengeCrew({ crew: crew.id, twoDates: two, courts, club: club.slug, startsAt: at }).catch(() => ({ result: "failed" }) as { result: string; id?: string });
    setBusy(false);
    const problem = leagueProblem(r.result === "no_crew" ? "failed" : r.result);
    if (problem || !r.id) return setWrong(problem ?? leagueProblem("failed"));
    tap("success");
    router.replace({ pathname: "/fixture/[id]", params: { id: r.id } });
  };

  const row = (c: CrewFound) => (
    <Pressable
      key={c.id}
      onPress={() => {
        tap();
        setPicked(c.id);
        setChosen(c);
      }}
      accessibilityRole="radio"
      accessibilityState={{ checked: picked === c.id }}
      accessibilityLabel={`${c.name}. ${c.hunters} hunters`}
      style={[s.crew, picked === c.id && { borderColor: colors.white }]}
    >
      <Face handle={c.name} head={c.people[0]?.head} size={46} ground="#7A3216" />
      <View style={{ flex: 1 }}>
        <Txt style={{ fontFamily: fonts.bodySemi, fontSize: 17 }}>{c.name}</Txt>
        <Txt style={{ fontSize: 14.5, color: SAND }}>{`${cap(inWords(c.hunters))} ${c.hunters === 1 ? "hunter" : "hunters"}${c.town ? `, plays in ${c.town}` : ""}`}</Txt>
      </View>
      {picked === c.id ? <Tick size={28} /> : null}
    </Pressable>
  );
  const group = (label: string, some: CrewFound[]) =>
    some.length ? (
      <>
        <Label>{label}</Label>
        <View style={{ gap: 10 }} accessibilityRole="radiogroup">
          {some.map(row)}
        </View>
      </>
    ) : null;
  const gone = crew && !list.some((c) => c.id === crew.id) ? [crew] : [];

  return (
    <Page title="Challenge a crew" home="/fixtures" said={wrong} bar={crew ? <Button label={club ? "Send the challenge" : "Pick your home club"} busy={busy} onPress={send} style={{ borderRadius: 28 }} /> : undefined}>
      <SearchBox value={text} onChange={setText} label="Crew name or town" />
      {crews.error ? <ErrorNote message={crews.error} onRetry={crews.reload} /> : !crews.data ? <Loading /> : null}
      {group("You picked", gone)}
      {crews.data && !list.length ? (
        <Txt style={{ color: SOFT, marginTop: 18 }}>{noWidow(words ? "No crew by that name. Check the spelling, or try their town." : "There are no other crews yet. Tell a rival to start one.")}</Txt>
      ) : null}
      {group("Crews you know", list.filter((c) => c.known))}
      {group(words ? "Other crews" : near.at ? "Crews near you" : "Other crews", list.filter((c) => !c.known))}
      {crew ? (
        <>
          <Label>How you’ll play</Label>
          <View style={{ flexDirection: "row", gap: 8 }}>
            <Chip label="Home and away" active={two} onPress={() => setTwo(true)} />
            <Chip label="One date" active={!two} onPress={() => setTwo(false)} />
          </View>
          <Txt style={{ fontSize: 14.5, lineHeight: 21, color: SAND, marginTop: 12 }}>{noWidow(`${two ? "One date at each home club." : "One date, at your home club."} Every match pays 3 points for a win, 1 for a draw and 0 for a loss.`)}</Txt>
          <Label>Your home date</Label>
          <DateCard name={club?.name ?? null} photo={slug ? photoOf(pins.data, slug) : null} iso={at} onClub={pick} onWhen={setAt} />
          <Card style={{ marginTop: 10 }}>
            <Row title="Matches" line={`${cap(inWords(courts * 4))} players`} right={<Stepper value={courts} min={1} max={4} onChange={setCourts} label="matches" />} />
          </Card>
        </>
      ) : null}
    </Page>
  );
}

const s = StyleSheet.create({
  crew: { flexDirection: "row", alignItems: "center", gap: 14, minHeight: 78, paddingHorizontal: 14, borderRadius: 26, borderWidth: 2, borderColor: "transparent", backgroundColor: colors.card },
});
