import { router } from "expo-router";
import { useEffect, useState } from "react";
import { View } from "react-native";
import { useUserId } from "@/lib/auth";
import { findCrews, type CrewFound } from "@/lib/compete";
import { Count } from "@/lib/compete-words";
import { useLoad } from "@/lib/data";
import { useNear } from "@/lib/near";
import { Face } from "@/ui/club";
import { PickRow } from "@/ui/compete";
import { ErrorNote, Loading, Txt } from "@/ui/kit";
import { Label, Page } from "@/ui/Page";
import { SearchBox, SOFT } from "@/ui/plan";
import { noWidow } from "@/ui/quest";

/** Which Crew to take on. Anyone in a Crew can ask, and nobody has to be friends first. */
export default function ChallengeScreen() {
  const uid = useUserId();
  const near = useNear();
  const [text, setText] = useState("");
  const [words, setWords] = useState("");
  useEffect(() => {
    const wait = setTimeout(() => setWords(text.trim()), 300);
    return () => clearTimeout(wait);
  }, [text]);
  const crews = useLoad(() => (uid && near.ready ? findCrews(words, near.at) : Promise.resolve(null)), [uid, near.ready, words]);
  const list = crews.data ?? [];
  const group = (label: string, some: CrewFound[]) =>
    some.length ? (
      <>
        <Label>{label}</Label>
        <View style={{ gap: 10 }}>
          {some.map((c) => (
            <PickRow
              key={c.id}
              role="button"
              front={<Face handle={c.name} head={c.people[0]?.head} size={46} ground="#7A3216" />}
              title={c.name}
              line={`${Count(c.hunters, "Hunter")}${c.town ? `, plays in ${c.town}` : ""}`}
              onPress={() => router.dismissTo({ pathname: "/start-match", params: { rival: String(c.id), name: c.name } })}
            />
          ))}
        </View>
      </>
    ) : null;
  return (
    <Page title="Challenge a Crew" home="/crew-table?show=rivals">
      <SearchBox value={text} onChange={setText} label="Crew name or town" />
      {crews.error ? <ErrorNote message={crews.error} onRetry={crews.reload} /> : !crews.data ? <Loading /> : null}
      {crews.data && !list.length ? <Txt style={{ color: SOFT, marginTop: 18 }}>{noWidow(words ? "No Crew by that name. Try their town." : "There are no other Crews yet.")}</Txt> : null}
      {group("Crews you know", list.filter((c) => c.known))}
      {group(words || !near.at ? "Other Crews" : "Crews near you", list.filter((c) => !c.known))}
    </Page>
  );
}
