import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { useUserId } from "@/lib/auth";
import { answerScore, getMatch, scoreMatch, type Match } from "@/lib/compete";
import { filled, matchProblem, scoreReady } from "@/lib/compete-words";
import { useLoad } from "@/lib/data";
import { londonClock } from "@/lib/plan-words";
import { shortDate } from "@/lib/when-words";
import { Button, ErrorNote, Loading, Txt, tap } from "@/ui/kit";
import { Page, Small } from "@/ui/Page";
import { SOFT } from "@/ui/plan";
import { ScoreForm, typedFrom } from "@/ui/score";

/** Adds a Crew Match's score, or sends back the right one. */
export default function MatchScore() {
  const { id, fix } = useLocalSearchParams<{ id: string; fix?: string }>();
  const uid = useUserId();
  const load = useLoad(() => (uid ? getMatch(id) : Promise.resolve(null)), [uid, id]);
  const m = load.data;
  const open = m && (fix ? m.can_confirm : m.stage === "score" || m.stage === "scan");
  if (m && open) return <Form m={m} fix={!!fix} />;
  return (
    <Page title="Add the score" home="/compete">
      {load.error ? <ErrorNote message={load.error} onRetry={load.reload} /> : load.loading ? <Loading /> : <Txt style={{ color: SOFT }}>This match already has a score.</Txt>}
    </Page>
  );
}

function Form({ m, fix }: { m: Match; fix: boolean }) {
  const [typed, setTyped] = useState(() => typedFrom(fix ? m.sets : null));
  const [finished, setFinished] = useState(fix ? m.finished : true);
  const [busy, setBusy] = useState(false);
  const [wrong, setWrong] = useState<string | null>(null);
  const sets = filled(typed);
  const seats = (side: Match["us"]) => side.players.map((p, i) => (p ? { ...p, guest: side.answers[i]!.guest } : null));
  const inside = m.kind === "crew";
  const send = async () => {
    setBusy(true);
    setWrong(null);
    const problem = matchProblem(await (fix ? answerScore(m.id, sets, finished) : scoreMatch(m.id, sets, finished)).catch(() => "failed"));
    setBusy(false);
    if (problem) return setWrong(problem);
    tap("success");
    router.dismissTo({ pathname: "/match/[id]", params: { id: m.id } });
  };
  return (
    <Page
      title={fix ? "Fix the score" : "Add the score"}
      sub={[m.club?.name, m.starts_at && shortDate(londonClock(m.starts_at).day)].filter(Boolean).join(", ")}
      home="/compete"
      said={wrong}
      bar={<Button label={inside ? "Send to your captain" : "Send to their captain"} disabled={!scoreReady(sets, finished)} busy={busy} onPress={send} style={{ borderRadius: 28 }} />}
    >
      <ScoreForm us={seats(m.us)} them={seats(m.them)} kind={m.kind} typed={typed} onType={setTyped} finished={finished} onFinished={setFinished} />
      <Small>{inside ? "Your captain confirms it next." : "Their captain confirms it next."}</Small>
    </Page>
  );
}
