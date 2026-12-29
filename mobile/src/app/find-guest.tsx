import { useEffect, useState } from "react";
import { View } from "react-native";
import { useUserId } from "@/lib/auth";
import { findGuests, type Figure } from "@/lib/compete";
import { freeOn } from "@/lib/compete-words";
import { useLoad } from "@/lib/data";
import { givePick } from "@/lib/guest-pick";
import { callOf, daysBetween } from "@/lib/plan-words";
import { londonToday } from "@/lib/streak";
import { colors } from "@/theme";
import { FaceFront, PickRow } from "@/ui/compete";
import { ShareIcon } from "@/ui/icons";
import { Button, ErrorNote, Loading, Txt } from "@/ui/kit";
import { goBack, Label, Page, RoundIcon, Small } from "@/ui/Page";
import { SearchBox, SOFT } from "@/ui/plan";
import { noWidow } from "@/ui/quest";

const ago = (day: string, today: string) => {
  const n = daysBetween(day, today);
  return n <= 0 ? "today" : n === 1 ? "yesterday" : n < 7 ? "this week" : n < 14 ? "last week" : `${Math.floor(n / 7)} weeks ago`;
};

/** Anyone can fill in for a match inside your own Crew: friends, people you've played with, or anyone by name. */
export default function FindGuest() {
  const uid = useUserId();
  const today = londonToday();
  const [text, setText] = useState("");
  const [words, setWords] = useState("");
  const [who, setWho] = useState<Figure | null>(null);
  useEffect(() => {
    const wait = setTimeout(() => setWords(text.trim()), 300);
    return () => clearTimeout(wait);
  }, [text]);
  const load = useLoad(() => (uid ? findGuests(words) : Promise.resolve(null)), [uid, words]);
  const g = load.data;
  const group = <T extends Figure>(label: string, some: T[], line: (p: T) => string) =>
    some.length ? (
      <>
        <Label>{label}</Label>
        <View style={{ gap: 10 }} accessibilityRole="radiogroup">
          {some.map((p) => (
            <PickRow key={p.handle} front={<FaceFront p={p} />} title={p.name || p.handle} line={line(p)} on={who?.handle === p.handle} onPress={() => setWho(p)} />
          ))}
        </View>
      </>
    ) : null;
  return (
    <Page
      title="Find a guest"
      home="/start-match"
      bar={
        who ? (
          <Button
            label={`Play with ${callOf(who)}`}
            onPress={() => {
              givePick({ kind: "player", player: who });
              goBack("/start-match");
            }}
            style={{ borderRadius: 28 }}
          />
        ) : undefined
      }
    >
      <SearchBox value={text} onChange={setText} label="Search a name or @username" />
      {load.error ? <ErrorNote message={load.error} onRetry={load.reload} /> : !g ? <Loading /> : null}
      {g ? (
        <>
          {group("Your friends", g.friends, (p) => freeOn(p.free, today))}
          {group("Played with you lately", g.lately, (p) => `At ${p.club} ${ago(p.day, today)}`)}
          {group("Other players", g.others, (p) => `@${p.handle}`)}
          {words && !g.friends.length && !g.lately.length && !g.others.length ? <Txt style={{ color: SOFT, marginTop: 18 }}>{noWidow("Nobody by that name. Private players only show by their full username.")}</Txt> : null}
          <Label>Not on PadelHunt yet?</Label>
          <PickRow
            role="button"
            front={
              <RoundIcon size={44}>
                <ShareIcon color={colors.white} size={20} />
              </RoundIcon>
            }
            title="Send them a link"
            line="They join, then they’re in your match"
            onPress={() => {
              givePick({ kind: "link" });
              goBack("/start-match");
            }}
          />
          <Small>Guests can’t play in Rival matches.</Small>
        </>
      ) : null}
    </Page>
  );
}
