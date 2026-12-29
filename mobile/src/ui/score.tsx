import { StyleSheet, TextInput, View } from "react-native";
import { filled, isDecider, pairName, scoreReady, whoWon, winLine, winTitle, type Sets } from "@/lib/compete-words";
import type { Player } from "@/lib/people";
import { colors, fonts } from "@/theme";
import { Txt } from "./kit";
import { Card, Hot, Rule } from "./Page";
import { Faces, RowButton, SAND } from "./plan";

export type Typed = [string, string][];
export const typedFrom = (sets?: Sets | null): Typed => [0, 1, 2].map((i) => (sets?.[i] ? [String(sets[i][0]), String(sets[i][1])] : ["", ""]));
type Who = (Player & { guest?: boolean }) | null;
type Kind = "crew" | "rival" | "league" | "game";
const seated = (p: Who[]): (Player & { guest?: boolean })[] => p.map((x) => x ?? { handle: "", name: "Your guest", me: false, head: null, guest: true });

/** Games won in each set, for both pairs, and what that comes to. */
export function ScoreForm({ us, them, kind, typed, onType, finished, onFinished, onWho }: { us: Who[]; them: Who[]; kind: Kind; typed: Typed; onType: (t: Typed) => void; finished: boolean; onFinished: (f: boolean) => void; /** When the pairs can still change. */ onWho?: () => void }) {
  const sets = filled(typed);
  const won = scoreReady(sets, finished) ? whoWon(sets, finished) : null;
  const type = (i: number, side: 0 | 1, v: string) => {
    const n = v.replace(/\D/g, "").slice(0, 2);
    onType(typed.map((x, k) => (k === i ? ((side ? [x[0], n] : [n, x[1]]) as [string, string]) : x)));
  };
  const heads = ["Set 1", "Set 2", isDecider(typed[2]) ? "Decider" : "Set 3"];
  return (
    <>
      <Card style={{ paddingVertical: 12 }}>
        <View style={{ flexDirection: "row", alignItems: "center", marginBottom: 4 }}>
          <Txt style={{ flex: 1, fontSize: 14.5, color: SAND }}>Games won</Txt>
          {heads.map((t) => (
            <Txt key={t} style={{ width: 57, textAlign: "center", fontSize: 14, fontFamily: t === "Decider" ? fonts.bodySemi : fonts.body, color: t === "Decider" ? colors.white : SAND }}>
              {t}
            </Txt>
          ))}
        </View>
        {([0, 1] as const).map((side) => {
          const pair = side ? them : us;
          return (
            <View key={side}>
              {side ? <Rule /> : null}
              <View style={{ flexDirection: "row", alignItems: "center", paddingVertical: 12 }}>
                <View style={{ flex: 1, gap: 5 }}>
                  <Faces people={seated(pair)} size={30} ring={colors.card} />
                  <Txt style={{ fontFamily: fonts.bodySemi, fontSize: 15.5, lineHeight: 20 }} numberOfLines={2}>
                    {pairName(pair)}
                  </Txt>
                </View>
                {typed.map((x, i) => {
                  const mine = x[side];
                  const theirs = x[side ? 0 : 1];
                  return (
                    <TextInput
                      key={i}
                      value={mine}
                      onChangeText={(v) => type(i, side, v)}
                      keyboardType="number-pad"
                      maxLength={2}
                      selectTextOnFocus
                      placeholder="–"
                      placeholderTextColor="#8C827C"
                      selectionColor={colors.orangeHot}
                      accessibilityLabel={`${heads[i]}, games won by ${pairName(pair)}`}
                      style={[s.games, mine !== "" && theirs !== "" && Number(mine) < Number(theirs) && { color: "#A79C95" }]}
                    />
                  );
                })}
              </View>
            </View>
          );
        })}
      </Card>
      <View style={{ flexDirection: "row", gap: 10, marginTop: 10 }}>
        {onWho ? (
          <View style={{ flex: 1 }}>
            <RowButton label="Swap partners" onPress={onWho} />
          </View>
        ) : null}
        <View style={{ flex: 1 }}>
          <RowButton label="We ran out of time" lit={!finished} onPress={() => onFinished(!finished)} />
        </View>
      </View>
      {won ? (
        <Hot style={{ marginTop: 22, paddingVertical: 20, paddingHorizontal: 18, alignItems: "center" }}>
          <Txt v="title" style={{ textAlign: "center" }} accessibilityLiveRegion="polite">
            {winTitle(won, us, them)}
          </Txt>
          <Txt style={{ marginTop: 3, textAlign: "center" }}>{winLine(won, kind, seated(us), seated(them))}</Txt>
        </Hot>
      ) : null}
    </>
  );
}

/** A score that's been added: both pairs with their sets. */
export function ScoreCard({ us, them, sets, ground = "#241A17" }: { us: Who[]; them: Who[]; sets: Sets; ground?: string }) {
  return (
    <View style={{ borderRadius: 24, paddingHorizontal: 16, backgroundColor: ground }}>
      {([0, 1] as const).map((side) => {
        const pair = side ? them : us;
        return (
          <View key={side}>
            {side ? <Rule /> : null}
            <View style={{ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 64 }} accessible accessibilityLabel={`${pairName(pair)}, ${sets.map((x) => x[side]).join(", ")}`}>
              <Faces people={seated(pair)} size={32} ring={ground} />
              <Txt style={{ flex: 1, fontFamily: fonts.bodySemi, fontSize: 15.5 }} numberOfLines={2}>
                {pairName(pair)}
              </Txt>
              {sets.map((x, i) => (
                <Txt key={i} style={{ width: 30, textAlign: "center", fontFamily: fonts.bodySemi, fontSize: 20, color: x[side] < x[side ? 0 : 1] ? "#A79C95" : colors.white }}>
                  {x[side]}
                </Txt>
              ))}
            </View>
          </View>
        );
      })}
    </View>
  );
}

const s = StyleSheet.create({
  games: { width: 50, height: 54, marginLeft: 7, borderRadius: 17, backgroundColor: "#2A211E", color: colors.white, textAlign: "center", fontFamily: fonts.bodySemi, fontSize: 23, outlineWidth: 0, padding: 0 },
});
