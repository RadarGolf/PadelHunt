import { router } from "expo-router";
import { Share, StyleSheet, View } from "react-native";
import { useUserId } from "@/lib/auth";
import { getLeague, type League } from "@/lib/compete";
import { Count, gapLine, place } from "@/lib/compete-words";
import { useLoad } from "@/lib/data";
import { env } from "@/lib/env";
import { colors, fonts } from "@/theme";
import { CrewBadge } from "@/ui/CrewBadge";
import { HeatPage, PairFaces, PickRow, Sheet } from "@/ui/compete";
import { PlusIcon } from "@/ui/icons";
import { Button, ErrorNote, Loading, Txt } from "@/ui/kit";
import { Hot, RoundIcon } from "@/ui/Page";
import { SAND, SOFT } from "@/ui/plan";
import { noWidow } from "@/ui/quest";

/** Your city's League: who's in until it's full, and the table once it starts. */
export default function LeagueScreen() {
  const uid = useUserId();
  const load = useLoad(() => (uid ? getLeague() : Promise.resolve(null)), [uid]);
  const l = load.data;
  if (!l)
    return (
      <HeatPage title="City League" home="/compete">
        {load.error ? <ErrorNote message={load.error} onRetry={load.reload} /> : load.loading ? <Loading /> : <Txt v="title" style={{ textAlign: "center", marginTop: 60 }}>{noWidow("There’s no City League near you yet")}</Txt>}
      </HeatPage>
    );
  const open = l.status === "open";
  return (
    <HeatPage
      title={`${l.city} City League`}
      home="/compete"
      bar={
        open && !l.in && l.captain ? (
          <Button label="Enter your Crew" onPress={() => router.push("/league-enter")} style={{ borderRadius: 28 }} />
        ) : !open && l.in ? (
          <Button label={l.status === "done" ? "See how you finished" : "See your matches"} onPress={() => router.push(l.status === "done" ? "/league-won" : "/league-matches")} style={{ borderRadius: 28 }} />
        ) : undefined
      }
    >
      {open ? <Filling l={l} /> : <Table l={l} />}
    </HeatPage>
  );
}

function Filling({ l }: { l: League }) {
  const left = Math.max(0, l.need - l.crews.length);
  const invite = () => Share.share({ message: `Bring your Crew into the ${l.city} City League on PadelHunt: ${env.siteUrl}` }).catch(() => {});
  return (
    <>
      <View style={{ alignItems: "center", marginBottom: 22 }}>
        <Txt style={s.big}>{`${l.crews.length} of ${l.need}`}</Txt>
        <Txt style={{ fontFamily: fonts.bodySemi }}>{left ? `${Count(left, "more Crew")} and it starts` : "It starts tomorrow"}</Txt>
      </View>
      <View style={{ gap: 10 }}>
        {l.crews.map((c) => (
          <View key={c.id} style={s.crew} accessible accessibilityLabel={`${c.name}. ${Count(c.hunters, "player")}`}>
            <PairFaces people={c.people.slice(0, 2)} size={38} ring="#160C09" />
            <View style={{ flex: 1 }}>
              <Txt style={{ fontFamily: fonts.bodySemi, fontSize: 16.5 }} numberOfLines={1}>
                {c.id === l.us ? "Your Crew" : c.name}
              </Txt>
              <Txt style={{ fontSize: 14.5, color: SAND }}>{Count(c.hunters, "player")}</Txt>
            </View>
          </View>
        ))}
        {!l.in ? (
          <View style={s.empty}>
            <RoundIcon size={42}>
              <PlusIcon color={colors.white} />
            </RoundIcon>
            <View style={{ flex: 1 }}>
              <Txt style={{ fontFamily: fonts.bodySemi, fontSize: 16.5 }}>Your Crew?</Txt>
              <Txt style={{ fontSize: 14.5, color: SAND }}>{l.our_players < l.min_players ? `You need ${l.min_players} players. You have ${l.our_players}` : l.captain ? "You can enter" : "Ask your captain to enter"}</Txt>
            </View>
          </View>
        ) : null}
        {left > (l.in ? 0 : 1) ? (
          <PickRow
            role="button"
            front={
              <RoundIcon size={42}>
                <PlusIcon color={colors.white} />
              </RoundIcon>
            }
            title="One more Crew"
            line="Invite one you know"
            onPress={invite}
          />
        ) : null}
      </View>
      <Txt style={{ fontSize: 15, color: SOFT, textAlign: "center", marginTop: 18 }}>Leagues have their own table.</Txt>
    </>
  );
}

const badgeOf = (l: League, r: { name: string; crew_id: number }) => {
  const c = l.crews.find((x) => x.id === r.crew_id);
  return { level: c?.level ?? 1, initials: c?.initials ?? r.name.slice(0, 1).toUpperCase() };
};

/** The League's table. Shared with the page at the end. */
export function LeagueRows({ l, most }: { l: League; most?: number }) {
  const rows = (l.rows ?? []).slice(0, most);
  const line = (r: (typeof rows)[number]) => (
    <>
      <Txt style={{ width: 20, fontFamily: fonts.bodySemi, fontSize: 17 }}>{r.rank}</Txt>
      <CrewBadge {...badgeOf(l, r)} size={36} small />
      <Txt style={{ flex: 1, marginLeft: 4, fontFamily: fonts.bodySemi, fontSize: 15 }} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85}>
        {r.name}
      </Txt>
      {[r.w, r.d, r.l].map((n, i) => (
        <Txt key={i} style={{ width: 22, textAlign: "center", fontSize: 16 }}>
          {n}
        </Txt>
      ))}
      <Txt style={{ width: 34, textAlign: "right", fontFamily: fonts.bodySemi, fontSize: 20 }}>{r.pts}</Txt>
    </>
  );
  return (
    <Sheet>
      <View style={[s.line, { minHeight: 38 }]} accessibilityElementsHidden>
        <Txt style={{ flex: 1, fontSize: 14, color: SAND, marginLeft: 26 }}>Crew</Txt>
        {["W", "D", "L"].map((t) => (
          <Txt key={t} style={{ width: 22, textAlign: "center", fontSize: 14, color: SAND }}>
            {t}
          </Txt>
        ))}
        <Txt style={{ width: 34, textAlign: "right", fontSize: 14, color: SAND }}>Pts</Txt>
      </View>
      {rows.map((r) => (
        <View key={r.crew_id} accessible accessibilityLabel={`${r.rank}. ${r.name}. Won ${r.w}, drew ${r.d}, lost ${r.l}. ${r.pts} points`}>
          {r.ours ? <Hot style={[s.line, { borderRadius: 22 }]}>{line(r)}</Hot> : <View style={s.line}>{line(r)}</View>}
        </View>
      ))}
    </Sheet>
  );
}

function Table({ l }: { l: League }) {
  const us = l.rows?.find((r) => r.ours);
  const near = us && l.rows ? l.rows.filter((r) => !r.ours).sort((a, b) => Math.abs(a.rank - us.rank) - Math.abs(b.rank - us.rank) || a.rank - b.rank)[0] : null;
  return (
    <>
      <View style={{ alignItems: "center", marginBottom: 22 }}>
        <Txt style={s.big}>{us ? place(us.rank) : l.city}</Txt>
        {us && near ? <Txt style={{ fontFamily: fonts.bodySemi, fontSize: 17 }}>{gapLine(us.pts, near.pts)}</Txt> : null}
        <Txt style={{ fontSize: 15, color: SOFT }}>{`${l.played} of ${l.total} matches played`}</Txt>
      </View>
      <LeagueRows l={l} />
      <Txt style={{ fontSize: 15, color: SOFT, textAlign: "center", marginTop: 18 }}>{"The top three Crews win a Trophy\nCoin and PadelHunt prizes."}</Txt>
    </>
  );
}

const s = StyleSheet.create({
  big: { fontFamily: fonts.display, fontSize: 60, lineHeight: 68, letterSpacing: -3 },
  crew: { flexDirection: "row", alignItems: "center", gap: 14, minHeight: 68, borderRadius: 26, paddingHorizontal: 14, backgroundColor: "#160C09" },
  empty: { flexDirection: "row", alignItems: "center", gap: 14, minHeight: 68, borderRadius: 26, paddingHorizontal: 14, borderWidth: 1.5, borderStyle: "dashed", borderColor: "rgba(255,255,255,0.35)" },
  line: { flexDirection: "row", alignItems: "center", gap: 4, minHeight: 58, paddingHorizontal: 12 },
});
