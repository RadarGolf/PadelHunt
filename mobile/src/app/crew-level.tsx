import { LinearGradient } from "expo-linear-gradient";
import { router } from "expo-router";
import { useState } from "react";
import { Pressable, View } from "react-native";
import { useUserId } from "@/lib/auth";
import { getCrewLevel, setBanner, type CrewLevel } from "@/lib/compete";
import { bannerOf } from "@/lib/banners";
import { badgesAhead } from "@/lib/crew-badge";
import { useLoad } from "@/lib/data";
import { colors, fonts } from "@/theme";
import { HeatPage } from "@/ui/compete";
import { CrewBadge } from "@/ui/CrewBadge";
import { FriendsIcon } from "@/ui/icons";
import { Button, ErrorNote, Loading, Txt, tap } from "@/ui/kit";
import { Card, Row, Rule } from "@/ui/Page";
import { SAND, SOFT, Tick } from "@/ui/plan";
import { LitCard } from "@/ui/quest";

/** What your Crew's Level is, and what gets it to the next one. */
export default function CrewLevelScreen() {
  const uid = useUserId();
  const load = useLoad(() => (uid ? getCrewLevel() : Promise.resolve(null)), [uid]);
  const c = load.data;
  return (
    <HeatPage title="Crew Level" home="/crew" lit={560} bar={<Button label="Start a Crew Match" onPress={() => router.push("/start-match")} style={{ borderRadius: 28 }} />}>
      {c ? <Level c={c} reload={load.reload} /> : load.error ? <ErrorNote message={load.error} onRetry={load.reload} /> : load.loading ? <Loading /> : <Txt v="title" style={{ textAlign: "center", marginTop: 60 }}>You need a Crew first</Txt>}
    </HeatPage>
  );
}

function Level({ c, reload }: { c: CrewLevel; reload: () => void }) {
  const [busy, setBusy] = useState(false);
  const share = c.next_xp ? (c.xp - c.from) / Math.max(1, c.next_xp - c.from) : 1;
  const rows: [string, string, number][] = [
    ["Finish a Crew Quest", "All of you, together", c.earns.quest],
    ["Play another Crew", "With a scan at the club", c.earns.rival],
    ["Find a club new to the Crew", "At least two of you, same day", c.earns.new_club],
    ["Go to a club together", "Two or more, same day", c.earns.together],
  ];
  const ahead = badgesAhead(c.level);
  const pick = async (colour: string) => {
    if (busy) return;
    setBusy(true);
    await setBanner(colour).catch(() => "failed");
    setBusy(false);
    tap("success");
    reload();
  };
  return (
    <>
      <View style={{ alignItems: "center", marginBottom: 22 }}>
<CrewBadge level={c.level} initials={c.initials} banner={c.banner} size={236} />
        <Txt v="display" style={{ fontSize: 40, lineHeight: 46, letterSpacing: -1.6, marginTop: 2 }}>{`Level ${c.level}`}</Txt>
        <Txt style={{ fontFamily: fonts.bodySemi, marginTop: 4 }}>{c.to_go == null ? "The top Level" : `${c.to_go.toLocaleString("en-GB")} Crew XP to Level ${c.level + 1}`}</Txt>
        <View style={{ width: 240, height: 8, borderRadius: 4, backgroundColor: "rgba(255,255,255,0.28)", overflow: "hidden", marginTop: 14 }}>
          <LinearGradient colors={["#C10801", "#F16001", "#FFC48A"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={{ width: `${Math.max(3, share * 100)}%`, height: 8, borderRadius: 4 }} />
        </View>
      </View>
      {ahead.length ? (
        <Card style={{ backgroundColor: "#160C09", paddingTop: 14, paddingBottom: 18, marginBottom: 14 }}>
          <Txt style={{ fontFamily: fonts.bodySemi, fontSize: 16.5 }}>Badges to come</Txt>
          <View style={{ flexDirection: "row", justifyContent: "space-around", marginTop: 16 }}>
            {ahead.map((l) => (
              <View key={l} accessible accessibilityLabel={`A new badge at Level ${l}`} style={{ alignItems: "center", gap: 8 }}>
                <CrewBadge level={l} initials="" size={54} locked />
                <Txt style={{ fontSize: 14, color: SAND }}>{`Level ${l}`}</Txt>
              </View>
            ))}
          </View>
        </Card>
      ) : null}
      <Card style={{ backgroundColor: "#160C09", marginBottom: 14 }}>
        <Row
          title="Badge initials"
          line={c.captain ? "Pick your own letters" : "Your captain picks these"}
          right={<Txt style={{ fontFamily: fonts.bodySemi, fontSize: 18 }}>{c.initials}</Txt>}
          onPress={c.captain ? () => router.push("/crew-badge") : undefined}
        />
      </Card>
      <Card style={{ backgroundColor: "#160C09" }}>
        <Txt style={{ fontFamily: fonts.bodySemi, fontSize: 15, color: SAND, paddingTop: 14 }}>What earns Crew XP</Txt>
        {rows.map(([t, l, n], i) => (
          <View key={t}>
            {i ? <Rule /> : null}
            <Row title={t} line={l} right={<Txt style={{ fontFamily: fonts.bodySemi, fontSize: 20 }}>{n}</Txt>} />
          </View>
        ))}
      </Card>
      {c.next_unlock ? (
        <LitCard share={0.4} style={{ borderRadius: 26, marginTop: 14 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 14, minHeight: 76, paddingHorizontal: 18 }}>
            <FriendsIcon color={colors.white} size={22} />
            <View style={{ flex: 1 }}>
              <Txt style={{ fontSize: 14.5, color: SAND }}>{`At Level ${c.level + 1}`}</Txt>
              <Txt style={{ fontFamily: fonts.bodySemi, fontSize: 16.5 }}>{c.next_unlock}</Txt>
            </View>
          </View>
        </LitCard>
      ) : null}
      {c.banners.length > 1 ? (
        <Card style={{ marginTop: 14, paddingVertical: 16 }}>
          <Txt style={{ fontFamily: fonts.bodySemi, fontSize: 16.5 }}>Your Crew banner</Txt>
          <Txt style={{ fontSize: 14.5, color: SAND, marginBottom: 14 }}>{c.captain ? "Pick a colour" : "Your captain picks the colour"}</Txt>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
            {c.banners.map((b) => {
              const on = (c.banner ?? "ember") === b;
              return (
                <Pressable key={b} disabled={!c.captain} onPress={() => pick(b)} accessibilityRole="radio" accessibilityState={{ checked: on, disabled: !c.captain }} accessibilityLabel={b} style={{ width: 52, height: 52, borderRadius: 26, borderWidth: 2, borderColor: on ? colors.white : "transparent", padding: 3 }}>
                  <LinearGradient colors={bannerOf(b)} style={{ flex: 1, borderRadius: 23, alignItems: "center", justifyContent: "center" }}>{on ? <Tick size={22} /> : null}</LinearGradient>
                </Pressable>
              );
            })}
          </View>
        </Card>
      ) : null}
      <Txt style={{ fontSize: 15, color: SOFT, textAlign: "center", marginTop: 18 }}>Every 3 Levels, your Crew gets a new badge.</Txt>
    </>
  );
}
