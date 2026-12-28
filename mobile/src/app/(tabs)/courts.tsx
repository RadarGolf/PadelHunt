import { useState } from "react";
import { View } from "react-native";
import Animated from "react-native-reanimated";
import { useUserId } from "@/lib/auth";
import { getCourtAlerts, getCourts, setCourtAlerts, stopCourtAlerts, type CourtAlerts } from "@/lib/courts";
import { useLoad } from "@/lib/data";
import { clubPins, photoOf, useNear } from "@/lib/near";
import { addDays, londonClock } from "@/lib/plan-words";
import { enablePush } from "@/lib/push";
import { londonToday } from "@/lib/streak";
import { colors, fonts } from "@/theme";
import { GlassButton } from "@/ui/club";
import { BellIcon } from "@/ui/club-icons";
import { Button, Chip, ErrorNote, Loading, Txt, tap } from "@/ui/kit";
import { Lift } from "@/ui/Lift";
import { cascade, rise } from "@/ui/motion";
import { Page, Rule, Small } from "@/ui/Page";
import { SOFT } from "@/ui/plan";
import { noWidow } from "@/ui/quest";
import { ToggleRow } from "@/ui/Toggle";
import { CourtCard, CourtRow } from "@/ui/when";

type When = "tonight" | "tomorrow" | "free";

/** Courts clubs have just had come free, soonest first. */
export default function CourtsScreen() {
  const uid = useUserId();
  const near = useNear();
  const today = londonToday();
  const [when, setWhen] = useState<When>("tonight");
  const [bell, setBell] = useState(false);
  const pins = useLoad(clubPins);
  const load = useLoad(() => (uid && near.ready ? getCourts(near.at) : Promise.resolve(null)), [uid, near.ready, near.at?.lat, near.at?.lng]);
  const alerts = useLoad(() => (uid ? getCourtAlerts().catch(() => null) : Promise.resolve(null)), [uid]);

  const all = load.data?.courts ?? [];
  const tomorrow = addDays(today, 1);
  const shown = all.filter((c) => (when === "free" ? c.imFree : londonClock(c.startsAt).day === (when === "tonight" ? today : tomorrow)));
  const nothing =
    load.data && !load.data.placed
      ? "Turn on location, or pick a home town in Settings, to see courts near you."
      : when === "free"
        ? "Nothing for the days you’re free yet. Turn on alerts and we’ll tell you."
        : `No clubs near you have a spare court ${when}. Turn on alerts and we’ll tell you.`;

  return (
    <>
      <Page
        title="Last-minute courts"
        home="/calendar"
        tab
        right={
          <GlassButton label={alerts.data ? "Change your court alerts" : "Tell me about courts"} onPress={() => setBell(true)}>
            <BellIcon color={alerts.data ? "#FFB27A" : colors.white} size={21} />
          </GlassButton>
        }
      >
        <View style={{ flexDirection: "row", gap: 8, marginBottom: 14 }}>
          <Chip label="Tonight" active={when === "tonight"} onPress={() => setWhen("tonight")} />
          <Chip label="Tomorrow" active={when === "tomorrow"} onPress={() => setWhen("tomorrow")} />
          <Chip label="When I’m free" active={when === "free"} onPress={() => setWhen("free")} />
        </View>
        {load.error ? <ErrorNote message={load.error} onRetry={load.reload} /> : !load.data ? <Loading /> : null}
        <View style={{ gap: 10 }}>
          {shown.map((c, i) => (
            <Animated.View key={c.id} entering={rise(cascade(i, 0, 6))}>
              {i === 0 ? <CourtCard c={c} photo={photoOf(pins.data, c.club.slug)} /> : <CourtRow c={c} photo={photoOf(pins.data, c.club.slug)} />}
            </Animated.View>
          ))}
        </View>
        {load.data ? shown.length ? <Small>Clubs post these themselves, so check it’s still free when you book.</Small> : <Txt style={{ color: SOFT, textAlign: "center", marginTop: 26, paddingHorizontal: 20 }}>{noWidow(nothing)}</Txt> : null}
      </Page>
      <AlertsLift key={`${bell}${!!alerts.data}`} open={bell} had={alerts.data} at={near.at} onClose={() => setBell(false)} onSaved={alerts.reload} />
    </>
  );
}

function AlertsLift({ open, had, at, onClose, onSaved }: { open: boolean; had: CourtAlerts | null; at: { lat: number; lng: number } | null; onClose: () => void; onSaved: () => void }) {
  const [miles, setMiles] = useState(had?.miles ?? 10);
  const [free, setFree] = useState(had?.only_free ?? true);
  const [fresh, setFresh] = useState(had?.only_new ?? false);
  const [busy, setBusy] = useState(false);
  const [wrong, setWrong] = useState<string | null>(null);
  const run = async (off: boolean) => {
    setBusy(true);
    setWrong(null);
    try {
      if (off) await stopCourtAlerts();
      else {
        const r = await setCourtAlerts({ miles, only_free: free, only_new: fresh }, at);
        if (r !== "on") return setWrong("We don’t know where to look. Pick a home town in Settings first.");
        // The phone asks before the first one; saying no still leaves them in the app's own inbox.
        enablePush("first-time").catch(() => {});
      }
      tap("success");
      onSaved();
      onClose();
    } catch {
      setWrong("Couldn’t save that. Try again.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <Lift open={open} onClose={onClose} title="Tell me about courts" done={had ? "Turn alerts off" : "Not now"} quiet onDone={had ? () => run(true) : undefined}>
      <Txt style={{ color: SOFT, marginTop: -10, marginBottom: 18 }}>Never more than two alerts a week.</Txt>
      <Txt style={{ fontFamily: fonts.bodySemi, fontSize: 15, marginBottom: 10 }}>How far</Txt>
      <View style={{ flexDirection: "row", gap: 8, marginBottom: 14 }}>
        {[5, 10, 25].map((m) => (
          <Chip key={m} label={`${m} miles`} active={miles === m} onPress={() => setMiles(m)} />
        ))}
      </View>
      <View style={{ marginHorizontal: -20, marginBottom: 14 }}>
        <View style={{ marginHorizontal: 20 }}>
          <Rule />
        </View>
        <ToggleRow title="Only when I’m free" sub="Uses the days you’ve marked" value={free} onChange={setFree} />
        <View style={{ marginHorizontal: 20 }}>
          <Rule />
        </View>
        <ToggleRow title="Only clubs I haven’t bagged" value={fresh} onChange={setFresh} />
      </View>
      {wrong ? <Txt accessibilityRole="alert" style={{ textAlign: "center", marginBottom: 12 }}>{noWidow(wrong)}</Txt> : null}
      <Button label={had ? "Save it" : "Turn alerts on"} busy={busy} onPress={() => run(false)} style={{ borderRadius: 28 }} />
    </Lift>
  );
}
