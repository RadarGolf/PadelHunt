import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useUserId } from "@/lib/auth";
import { useLoad } from "@/lib/data";
import { clubPins, photoOf, useNear, whereLine } from "@/lib/near";
import { cancelGame, changeGame, getFriendPicks, getGame, planGame, type Game } from "@/lib/plan";
import { firstPick, londonClock, londonIso, planProblem, siteOf } from "@/lib/plan-words";
import { londonToday } from "@/lib/streak";
import { colors, fonts } from "@/theme";
import { GlassButton, PinnedBar } from "@/ui/club";
import { DayPicker, FacePicker, FriendsLift, LinkLift, NoteLift, planLabel, Stepper, TimePicker } from "@/ui/game";
import { ChevronLeft, LinkIcon, PenIcon, PlaceIcon } from "@/ui/icons";
import { Button, ErrorNote, Loading, Txt, tap } from "@/ui/kit";
import { Lift } from "@/ui/Lift";
import { Ember } from "@/ui/light";
import { ClubRow, SAND, SOFT } from "@/ui/plan";
import { noWidow } from "@/ui/quest";
import { ToggleRow } from "@/ui/Toggle";

const leave = () => (router.canGoBack() ? router.back() : router.replace("/calendar"));

/** Plans a game, or with `game` changes one you host. `club` and `day`, `time` and `who` fill in what's already known. */
export default function PlanScreen() {
  const { game: id } = useLocalSearchParams<{ game?: string }>();
  const uid = useUserId();
  const had = useLoad(() => (id && uid ? getGame(id) : Promise.resolve(null)), [id, uid]);
  if (!id) return <Form had={null} />;
  if (had.data?.isHost && !had.data.cancelled) return <Form key={had.data.id} had={had.data} />;
  return (
    <Shell title="Change the game">
      {had.error ? <ErrorNote message={had.error} onRetry={had.reload} /> : had.loading ? <Loading /> : <Txt style={{ color: SOFT, marginTop: 20 }}>This game can’t be changed any more.</Txt>}
    </Shell>
  );
}

function Shell({ title, children, bar }: { title: string; children: React.ReactNode; bar?: React.ReactNode }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={{ flex: 1, backgroundColor: colors.black }}>
      <Ember shift={110} />
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingTop: insets.top + 10, paddingHorizontal: 16, paddingBottom: insets.bottom + 130 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 14, marginBottom: 16 }}>
          <GlassButton label="Back" onPress={leave}>
            <ChevronLeft color={colors.white} size={23} />
          </GlassButton>
          <Txt v="display" style={{ flex: 1, fontSize: 28, lineHeight: 33 }} numberOfLines={1} accessibilityRole="header">
            {title}
          </Txt>
        </View>
        {children}
      </ScrollView>
      {bar}
    </View>
  );
}

function Form({ had }: { had: Game | null }) {
  const params = useLocalSearchParams<{ club?: string; day?: string; time?: string; who?: string }>();
  const uid = useUserId();
  const near = useNear();
  const today = londonToday();
  const pins = useLoad(clubPins);
  const friends = useLoad(() => (uid && !had ? getFriendPicks() : Promise.resolve([])), [uid, !had]);
  const was = had?.startsAt ? londonClock(had.startsAt) : null;
  const slug = params.club ?? had?.club.slug ?? null;
  const [day, setDay] = useState(was?.day ?? (params.day && params.day >= today ? params.day : firstPick(today)));
  const [time, setTime] = useState(was?.time ?? params.time ?? "18:00");
  const [spots, setSpots] = useState(had?.spots ?? 4);
  const [seen, setSeen] = useState(had?.friendsCanSee ?? true);
  const [link, setLink] = useState(had?.bookingUrl ?? null);
  const [note, setNote] = useState(had?.note ?? "");
  const [picked, setPicked] = useState<Set<string>>(() => new Set(params.who?.split(",").filter(Boolean)));
  const [open, setOpen] = useState<"link" | "note" | "friends" | "off" | null>(null);
  const [busy, setBusy] = useState(false);
  const [wrong, setWrong] = useState<string | null>(null);

  const club = pins.data?.find((p) => p.slug === slug) ?? null;
  const people = friends.data ?? [];
  // Whoever you've added always shows, then your crew, then friends.
  const faces = [...people].sort((a, b) => Number(picked.has(b.handle)) - Number(picked.has(a.handle)));
  const inFront = people.slice(0, 4).filter((p) => picked.has(p.handle)).length === picked.size ? people.slice(0, 4) : faces.slice(0, 4);
  const toggle = (h: string) =>
    setPicked((now) => {
      const next = new Set(now);
      if (!next.delete(h)) next.add(h);
      return next;
    });
  const pick = () => router.push({ pathname: "/pick-club", params: had ? { game: had.id } : {} });

  const save = async () => {
    if (!uid) return router.push("/sign-in");
    if (!slug) return pick();
    setBusy(true);
    setWrong(null);
    const plan = { club: slug, startsAt: londonIso(day, time), spots, friendsCanSee: seen, note, link };
    try {
      if (had) {
        const problem = planProblem(await changeGame(had.id, plan));
        if (problem) return setWrong(problem);
        tap("success");
        return leave();
      }
      const r = await planGame(plan, [...picked]);
      const problem = planProblem(r.result);
      if (problem || !r.id) return setWrong(problem ?? planProblem("failed"));
      tap("success");
      router.replace({ pathname: "/game/[id]", params: { id: r.id } });
    } catch {
      setWrong(planProblem("failed"));
    } finally {
      setBusy(false);
    }
  };
  const callOff = async () => {
    if (!had) return;
    setBusy(true);
    const r = await cancelGame(had.id).catch(() => null);
    setBusy(false);
    setOpen(null);
    if (r !== "cancelled") return setWrong("Couldn’t call it off. Try again.");
    router.dismissTo("/calendar");
  };

  return (
    <Shell
      title={had ? "Change the game" : "Plan a game"}
      bar={
        <PinnedBar>
          <View style={{ flex: 1, gap: 10 }}>
            {wrong ? (
              <Txt accessibilityRole="alert" style={{ textAlign: "center" }}>
                {noWidow(wrong)}
              </Txt>
            ) : null}
            <Button label={!slug ? "Pick a club" : had ? "Save the changes" : planLabel(picked.size)} busy={busy} onPress={save} style={{ borderRadius: 28 }} />
          </View>
        </PinnedBar>
      }
    >
      {slug && (club || had) ? (
        <ClubRow
          name={club?.name ?? had!.club.name}
          photo={photoOf(pins.data, slug)}
          line={club ? whereLine(club, near) : (had!.club.town ?? "")}
          right={<Txt style={{ fontFamily: fonts.bodySemi, fontSize: 15 }}>Change</Txt>}
          onPress={pick}
          hint="Picks a different club"
        />
      ) : (
        <Pressable
          onPress={() => {
            tap();
            pick();
          }}
          accessibilityRole="button"
          accessibilityLabel="Pick a club"
          style={({ pressed }) => [s.card, { flexDirection: "row", alignItems: "center", gap: 14, minHeight: 90, opacity: pressed ? 0.8 : 1 }]}
        >
          <PlaceIcon color={colors.sand} size={24} />
          <View style={{ flex: 1 }}>
            <Txt style={{ fontFamily: fonts.bodySemi, fontSize: 17.5 }}>Where are you playing?</Txt>
            <Txt style={{ fontSize: 14.5, color: SAND }}>See which clubs help your quests</Txt>
          </View>
        </Pressable>
      )}
      <View style={{ marginTop: 20 }}>
        <DayPicker today={today} day={day} onPick={setDay} />
      </View>
      <View style={{ marginTop: 14 }}>
        <TimePicker time={time} onPick={setTime} />
      </View>
      {had ? null : (
        <View style={{ marginTop: 24 }}>
          <Txt style={{ fontFamily: fonts.bodySemi, fontSize: 15, marginBottom: 10 }}>Who’s coming?</Txt>
          <FacePicker people={inFront} picked={picked} onToggle={toggle} onMore={() => setOpen("friends")} />
        </View>
      )}
      <View style={[s.card, { paddingVertical: 0, marginTop: 20 }]}>
        <View style={s.line}>
          <View style={{ flex: 1 }}>
            <Txt style={s.rowTitle}>Players</Txt>
            <Txt style={s.rowSub}>Counting you</Txt>
          </View>
          <Stepper value={spots} min={2} max={16} onChange={setSpots} label="players" />
        </View>
        <View style={s.rule} />
        <View style={{ marginHorizontal: -18 }}>
          <ToggleRow title="Show friends the day" sub="They won’t see the time" value={seen} onChange={setSeen} />
        </View>
        <More title={link ? "Booking link" : "Add the booking link"} sub={link ? (siteOf(link) ?? link) : "So friends can book from the invite"} set={!!link} icon={<LinkIcon color={SAND} />} onPress={() => setOpen("link")} />
        <More title={note ? "Note" : "Add a note"} sub={note || "Who’s paying, who’s bringing balls"} set={!!note} icon={<PenIcon color={SAND} size={20} />} onPress={() => setOpen("note")} />
      </View>
      {had ? (
        <Pressable onPress={() => setOpen("off")} accessibilityRole="button" style={({ pressed }) => ({ height: 52, alignItems: "center", justifyContent: "center", marginTop: 12, opacity: pressed ? 0.7 : 1 })}>
          <Txt style={{ fontFamily: fonts.bodyMedium, color: "#D5C9C2" }}>Call the game off</Txt>
        </Pressable>
      ) : null}

      <LinkLift
        open={open === "link"}
        link={link}
        onClose={() => setOpen(null)}
        onSave={(l) => {
          setLink(l);
          setOpen(null);
        }}
      />
      <NoteLift
        open={open === "note"}
        note={note}
        onClose={() => setOpen(null)}
        onSave={(n) => {
          setNote(n);
          setOpen(null);
        }}
      />
      <FriendsLift open={open === "friends"} title="Who’s coming?" people={people} picked={picked} onToggle={toggle} onClose={() => setOpen(null)} done="Done" empty="Once you’ve added friends on PadelHunt, you can invite them here. You can also share a link after you plan it." />
      <Lift open={open === "off"} onClose={() => setOpen(null)} title="Call it off?" done="Keep the game">
        <Txt style={{ fontSize: 17, lineHeight: 24, color: SOFT, marginTop: -6, marginBottom: 18 }}>{noWidow("Everyone you invited will be told. If the court’s booked, you’ll need to cancel that yourself.")}</Txt>
        <Button kind="secondary" label="Call it off" busy={busy} onPress={callOff} style={{ borderRadius: 28 }} />
      </Lift>
    </Shell>
  );
}

function More({ title, sub, set, icon, onPress }: { title: string; sub: string; set: boolean; icon: React.ReactNode; onPress: () => void }) {
  return (
    <Pressable
      onPress={() => {
        tap();
        onPress();
      }}
      accessibilityRole="button"
      accessibilityLabel={`${title}. ${sub}`}
      style={({ pressed }) => [s.line, s.rule, { opacity: pressed ? 0.75 : 1 }]}
    >
      <View style={{ flex: 1 }}>
        <Txt style={s.rowTitle}>{title}</Txt>
        <Txt style={s.rowSub} numberOfLines={1}>
          {sub}
        </Txt>
      </View>
      {set ? <Txt style={{ fontFamily: fonts.bodySemi, fontSize: 15 }}>Change</Txt> : icon}
    </Pressable>
  );
}

const s = StyleSheet.create({
  card: { borderRadius: 26, backgroundColor: colors.card, paddingHorizontal: 18, paddingVertical: 10 },
  line: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 66 },
  rule: { borderTopWidth: 1, borderTopColor: "#2C2320" },
  rowTitle: { fontFamily: fonts.bodySemi, fontSize: 16.5 },
  rowSub: { fontSize: 14.5, color: SAND },
});
