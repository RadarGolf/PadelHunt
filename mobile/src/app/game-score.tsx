import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { useUserId } from "@/lib/auth";
import { getGameAfter, scoreGame, type GameAfter } from "@/lib/compete";
import { filled, matchProblem, scoreReady } from "@/lib/compete-words";
import { useLoad } from "@/lib/data";
import { getGame, type Game } from "@/lib/plan";
import { callOf } from "@/lib/plan-words";
import { shortDate } from "@/lib/when-words";
import { FaceFront, PickRow } from "@/ui/compete";
import { Button, ErrorNote, Loading, Txt, tap } from "@/ui/kit";
import { Lift } from "@/ui/Lift";
import { Page } from "@/ui/Page";
import { SOFT } from "@/ui/plan";
import { ScoreForm, typedFrom } from "@/ui/score";
import { View } from "react-native";

/** Adds or changes the score of a normal game. Only the players see it. */
export default function GameScore() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const uid = useUserId();
  const load = useLoad(async () => {
    if (!uid) return null;
    const [g, after] = await Promise.all([getGame(id), getGameAfter(id)]);
    return g && after ? { g, after } : null;
  }, [uid, id]);
  if (load.data) return <Form g={load.data.g} after={load.data.after} />;
  return (
    <Page title="Add the score" home="/calendar">
      {load.error ? <ErrorNote message={load.error} onRetry={load.reload} /> : load.loading ? <Loading /> : <Txt style={{ color: SOFT }}>Only the players can add a score.</Txt>}
    </Page>
  );
}

function Form({ g, after }: { g: Game; after: GameAfter }) {
  const me = g.players.find((p) => p.me) ?? null;
  const others = after.others;
  const had = after.score;
  // Someone who came by the link has no account, so they're a guest in the score.
  const [mate, setMate] = useState<string | null>(had ? (had.us.find((p) => !p.me)?.handle ?? null) : (others[0]?.handle ?? null));
  const [typed, setTyped] = useState(() => typedFrom(had?.sets));
  const [finished, setFinished] = useState(had ? had.finished : true);
  const [who, setWho] = useState(false);
  const [busy, setBusy] = useState(false);
  const [wrong, setWrong] = useState<string | null>(null);
  const partner = others.find((p) => p.handle === mate) ?? null;
  const against = others.filter((p) => p.handle !== mate).slice(0, 2);
  const sets = filled(typed);
  const send = async () => {
    setBusy(true);
    setWrong(null);
    const problem = matchProblem(
      await scoreGame(
        g.id,
        mate,
        against.map((p) => p.handle),
        sets,
        finished,
      ).catch(() => "failed"),
    );
    setBusy(false);
    if (problem) return setWrong(problem);
    tap("success");
    router.dismissTo({ pathname: "/game/[id]", params: { id: g.id } });
  };
  return (
    <>
      <Page title="Add the score" sub={`${g.club.name}, ${shortDate(g.day)}`} home="/calendar" said={wrong} bar={<Button label="Save the score" disabled={!scoreReady(sets, finished)} busy={busy} onPress={send} style={{ borderRadius: 28 }} />}>
        <ScoreForm us={[me, partner]} them={[against[0] ?? null, against[1] ?? null]} kind="game" typed={typed} onType={setTyped} finished={finished} onFinished={setFinished} onWho={others.length ? () => setWho(true) : undefined} />
      </Page>
      <Lift open={who} onClose={() => setWho(false)} title="Who did you play with?" done="Close" quiet>
        <View style={{ gap: 10, marginBottom: 6 }}>
          {others.map((p) => (
            <PickRow
              key={p.handle}
              front={<FaceFront p={p} />}
              title={callOf(p)}
              on={p.handle === mate}
              onPress={() => {
                setMate(p.handle);
                setWho(false);
              }}
            />
          ))}
          {others.length < 3 ? (
            <PickRow
              front={<FaceFront p={{ handle: "Guest", head: null }} />}
              title="A guest"
              on={mate === null}
              onPress={() => {
                setMate(null);
                setWho(false);
              }}
            />
          ) : null}
        </View>
      </Lift>
    </>
  );
}
