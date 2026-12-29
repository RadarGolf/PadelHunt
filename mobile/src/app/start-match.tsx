import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { useCallback, useState } from "react";
import { View } from "react-native";
import { useUserId } from "@/lib/auth";
import { getCompete, getPlayers, getRivals, LINK, startMatch, type CrewPlayer } from "@/lib/compete";
import { matchProblem, pairName } from "@/lib/compete-words";
import { useLoad } from "@/lib/data";
import { takePick } from "@/lib/guest-pick";
import { colors } from "@/theme";
import { PairCard, PickRow, Switch } from "@/ui/compete";
import { CalendarIcon, CheckIcon, FriendsIcon } from "@/ui/icons";
import { Button, ErrorNote, Loading, Txt, tap } from "@/ui/kit";
import { Card, Page, Row, Rule } from "@/ui/Page";
import { BY_LINK, isLink, PlayersLift, type Pick } from "@/ui/pick-players";
import { noWidow } from "@/ui/quest";

const KINDS = [["crew", "Crew"], ["rival", "Rival"]] as const;
type Kind = "crew" | "rival";
type Sheet = "partner" | "against" | null;

/** Two against two: inside your Crew, or against another one. The day comes next. */
export default function StartMatch() {
  const params = useLocalSearchParams<{ rival?: string; name?: string; with?: string; against?: string }>();
  const uid = useUserId();
  const mine = useLoad(async () => {
    if (!uid) return null;
    const c = await getCompete();
    if (!c.crew) return { crew: null, allowed: c.allowed, players: [] as CrewPlayer[], rivals: [] };
    const [players, rivals] = await Promise.all([getPlayers(c.crew.id), getRivals()]);
    return { crew: c.crew, allowed: c.allowed, players, rivals };
  }, [uid]);
  const d = mine.data;
  const [kind, setKind] = useState<Kind>(params.rival ? "rival" : "crew");
  // Picking another Crew comes back here with a new one in the address.
  const [seen, setSeen] = useState(params.rival);
  if (params.rival !== seen) {
    setSeen(params.rival);
    if (params.rival) setKind("rival");
  }
  const rival = Number(params.rival) || d?.rivals[0]?.crew.id || null;
  const theirs = useLoad(() => (rival && kind === "rival" ? getPlayers(rival) : Promise.resolve(null)), [rival, kind]);
  const rivalName = d?.rivals.find((r) => r.crew.id === rival)?.crew.name ?? params.name ?? "Their Crew";

  const mates = (d?.players ?? []).filter((p) => !p.me);
  const [guest, setGuest] = useState<Record<"partner" | "against", Pick | null>>({ partner: null, against: null });
  const [partner, setPartner] = useState<Pick | null>(null);
  const [against, setAgainst] = useState<Pick[] | null>(null);
  const [named, setNamed] = useState<Pick[]>([]);
  const [sheet, setSheet] = useState<Sheet>(null);
  const [asking, setAsking] = useState<Exclude<Sheet, null>>("partner");
  const [busy, setBusy] = useState(false);
  const [wrong, setWrong] = useState<string | null>(null);

  // A guest just picked goes straight into the side that asked for one.
  useFocusEffect(
    useCallback(() => {
      const g = takePick();
      if (!g) return;
      const p: Pick = { ...(g.kind === "link" ? BY_LINK : g.player), guest: true };
      setGuest((x) => ({ ...x, [asking]: p }));
      if (asking === "partner") setPartner(p);
      else setAgainst((a) => [...(a ?? []).filter((x) => !x.guest).slice(0, 1), p]);
    }, [asking, setGuest, setPartner, setAgainst]),
  );

  // Until someone's chosen, your first Crew mate partners you and the next two play against you.
  const wants = (h: string | undefined) => mates.find((p) => p.handle === h) ?? null;
  const first = mates.filter((p) => p.handle !== params.against);
  const you = d?.players.find((p) => p.me) ?? null;
  const mate = partner && (kind === "crew" || !partner.guest) ? partner : (wants(params.with) ?? (kind === "crew" && mates.length < 2 ? null : (first[0] ?? null)));
  const left = [...mates].sort((a, b) => Number(b.handle === params.against) - Number(a.handle === params.against)).filter((p) => p.handle !== mate?.handle);
  const other: Pick[] = (against ?? left.slice(0, 2)).filter((p) => p.handle !== mate?.handle);
  const asked = params.against && theirs.data ? theirs.data.filter((p) => p.handle === params.against) : [];
  const theirTwo = named.length ? named : [];
  const linkTwice = isLink(mate) && other.some(isLink);

  if (!d || !d.crew || !d.allowed)
    return (
      <Page title="Start a Crew Match" home="/compete">
        {mine.error ? (
          <ErrorNote message={mine.error} onRetry={mine.reload} />
        ) : !d ? (
          <Loading />
        ) : (
          <View style={{ gap: 18, marginTop: 40 }}>
            <Txt v="title" style={{ textAlign: "center" }}>
              {noWidow(d.crew ? "Crew Matches come with Hunter Pro" : "You need a Crew first")}
            </Txt>
            <Button label={d.crew ? "See Hunter Pro" : "Start a Crew"} onPress={() => router.replace(d.allowed ? "/crew-name" : "/crew-pro")} style={{ borderRadius: 28 }} />
          </View>
        )}
      </Page>
    );

  const find = (side: "partner" | "against") => {
    setAsking(side);
    setSheet(null);
    router.push("/find-guest");
  };
  const ready = !!mate && !linkTwice && (kind === "rival" ? !!rival : other.length === 2);
  const send = async () => {
    if (kind === "rival" && !rival) return router.push("/challenge");
    if (!mate) return setSheet("partner");
    if (kind === "crew" && other.length < 2) return setSheet("against");
    if (linkTwice) return setWrong("Only one guest can join by link.");
    setBusy(true);
    setWrong(null);
    const who = (p: Pick) => (isLink(p) ? LINK : p.handle);
    const r = await startMatch(who(mate), kind === "crew" ? other.map(who) : theirTwo.length === 2 ? theirTwo.map(who) : null, kind === "rival" ? rival : null).catch(() => ({ result: "failed" }) as { result: string; id?: string });
    setBusy(false);
    const problem = matchProblem(r.result);
    if (problem || !r.id) return setWrong(problem ?? matchProblem("failed"));
    tap("success");
    router.replace({ pathname: "/match/[id]", params: { id: r.id } });
  };
  const label = kind === "rival" ? (!rival ? "Pick a Crew" : theirTwo.length === 2 ? `Ask ${pairName(theirTwo)}` : `Challenge ${rivalName}`) : !mate ? "Pick your partner" : other.length < 2 ? "Pick who you’re playing" : `Ask ${pairName(other).replace("Your guest", "your guest")}`;

  return (
    <>
      <Page title="Start a Crew Match" home="/compete" said={wrong} bar={<Button label={label} busy={busy} onPress={send} style={{ borderRadius: 28, opacity: ready || busy ? 1 : 0.94 }} />}>
        <Switch
          wide
          options={KINDS}
          value={kind}
          onPick={(k) => {
            setKind(k);
            setWrong(null);
          }}
        />
        <View style={{ flexDirection: "row", gap: 10, marginTop: 16 }}>
          <PairCard crew={d.crew.name} people={[you, mate]} name={mate ? pairName([you, mate]) : "You and…"} />
          {kind === "rival" ? (
            theirTwo.length === 2 ? (
              <PairCard crew={rivalName} people={theirTwo} name={pairName(theirTwo)} />
            ) : (
              <PairCard empty crew={rival ? rivalName : ""} people={[]} name={rival ? "They choose" : "Pick a Crew"} />
            )
          ) : other.length ? (
            <PairCard crew={d.crew.name} people={[other[0]!, other[1] ?? null]} name={other.length === 2 ? pairName(other) : `${pairName(other)} and…`} />
          ) : (
            <PairCard empty crew={d.crew.name} people={[]} name="Pick two" />
          )}
        </View>
        <View style={{ flexDirection: "row", gap: 10, marginTop: 10 }}>
          <Button kind="secondary" label={mate ? "Swap partner" : "Pick a partner"} onPress={() => setSheet("partner")} style={{ flex: 1, height: 46, borderRadius: 23 }} />
          <Button kind="secondary" label={kind === "crew" ? (other.length === 2 ? "Swap opponents" : "Pick opponents") : !rival ? "Pick a Crew" : theirTwo.length ? "Swap opponents" : "Ask for players"} onPress={() => (kind === "rival" && !rival ? router.push("/challenge") : setSheet("against"))} style={{ flex: 1, height: 46, borderRadius: 23 }} />
        </View>
        <Card style={{ marginTop: 28 }}>
          <Row front={<CalendarIcon color={colors.white} size={21} />} title="Any day, any club" line={kind === "rival" && theirTwo.length < 2 ? "You pick a time once they’ve chosen" : "The four of you pick a time next"} />
          <Rule />
          <Row front={<CheckIcon color={colors.white} size={21} />} title="Two sets, then a tie-break to 10" line="Or a third set, if there’s time" />
          <Rule />
          <Row front={<FriendsIcon color={colors.white} size={21} />} title={kind === "rival" ? "It counts in Rivals" : "It counts in your Crew table"} line={kind === "rival" ? "Only matches with this Crew do" : "Only matches between Crew mates do"} />
        </Card>
      </Page>
      <PlayersLift
        open={sheet === "partner"}
        title="Who’s your partner?"
        people={mates}
        picked={mate ? [mate] : []}
        need={1}
        guest={guest.partner}
        onFind={kind === "crew" ? () => find("partner") : undefined}
        foot={kind === "crew" ? "Guests don’t get points." : "Rival matches are for Crew members only."}
        onClose={() => setSheet(null)}
        onDone={([p]) => {
          setPartner(p ?? null);
          setSheet(null);
        }}
      />
      {kind === "crew" ? (
        <PlayersLift
          open={sheet === "against"}
          title="Who are you playing?"
          people={mates.filter((p) => p.handle !== mate?.handle)}
          picked={other}
          need={2}
          guest={guest.against}
          onFind={() => find("against")}
          foot="One guest a side. Guests don’t get points."
          onClose={() => setSheet(null)}
          onDone={(p) => {
            setAgainst(p);
            setSheet(null);
          }}
        />
      ) : (
        <PlayersLift
          open={sheet === "against"}
          title="Who plays for them?"
          people={theirs.data ?? []}
          picked={theirTwo.length ? theirTwo : asked}
          need={2}
          open2
          extra={
            <PickRow
              role="button"
              front={
                <View style={{ width: 44, alignItems: "center" }}>
                  <FriendsIcon color={colors.white} size={21} />
                </View>
              }
              title="Pick another Crew"
              onPress={() => {
                setSheet(null);
                setNamed([]);
                router.push("/challenge");
              }}
            />
          }
          foot="Their captain can still swap them."
          onClose={() => setSheet(null)}
          onDone={(p) => {
            setNamed(p);
            setSheet(null);
          }}
        />
      )}
    </>
  );
}
