import { useDeferredValue, useEffect, useState } from "react";
import { ScrollView, View } from "react-native";
import Animated from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useUserId } from "@/lib/auth";
import { useLoad } from "@/lib/data";
import { getWhatsOn, setInterest, type ClubEvent, type EventKind } from "@/lib/events";
import { clubPins, photoOf, useNear } from "@/lib/near";
import { cap } from "@/lib/plan-words";
import { enablePush } from "@/lib/push";
import { londonToday } from "@/lib/streak";
import { inWords } from "@/lib/visit";
import { kindFrom, oneOfKind } from "@/lib/when-words";
import { colors, fonts, TAB_SPACE } from "@/theme";
import { GlassButton } from "@/ui/club";
import { ChevronLeft, Search } from "@/ui/icons";
import { Chip, ErrorNote, Loading, Txt, tap } from "@/ui/kit";
import { Ember } from "@/ui/light";
import { cascade, rise } from "@/ui/motion";
import { BackGlass, Card } from "@/ui/Page";
import { SearchBox, SOFT } from "@/ui/plan";
import { noWidow } from "@/ui/quest";
import { ToggleRow } from "@/ui/Toggle";
import { EventCard, EventRow } from "@/ui/when";

const FILTERS: [EventKind | null, string][] = [
  [null, "All"],
  ["social", "Social"],
  ["women", "Women"],
  ["beginners", "Beginners"],
];
type Days = "any" | "free" | "nopay";

/** What clubs near you are putting on. */
export default function WhatsOnScreen() {
  const insets = useSafeAreaInsets();
  const uid = useUserId();
  const near = useNear();
  const today = londonToday();
  const [kind, setKind] = useState<EventKind | null>(null);
  const [searching, setSearching] = useState(false);
  const [q, setQ] = useState("");
  const [days, setDays] = useState<Days>("any");
  const pins = useLoad(clubPins);
  const load = useLoad(() => (uid && near.ready ? getWhatsOn(near.at) : Promise.resolve(null)), [uid, near.ready, near.at?.lat, near.at?.lng]);
  const photo = (e: ClubEvent) => photoOf(pins.data, e.club.slug);

  const all = load.data?.events ?? [];
  const list = kind ? all.filter((e) => e.kind === kind) : all;
  // A Gold club's next event leads the page.
  const lead = kind ? null : (list.find((e) => e.gold && e.mine == null) ?? null);
  const rest = list.filter((e) => e !== lead);

  return (
    <View style={{ flex: 1, backgroundColor: colors.black }}>
      <Ember shift={110} />
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingTop: insets.top + 10, paddingHorizontal: 16, paddingBottom: insets.bottom + TAB_SPACE + 24 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: searching ? 10 : 14, marginBottom: 16 }}>
          {searching ? (
            <>
              <GlassButton
                label="Stop searching"
                onPress={() => {
                  setSearching(false);
                  setQ("");
                  setDays("any");
                }}
              >
                <ChevronLeft color={colors.white} size={23} />
              </GlassButton>
              <View style={{ flex: 1 }}>
                <SearchBox value={q} onChange={setQ} label="Americano, coaching, a club" focus />
              </View>
            </>
          ) : (
            <>
              <BackGlass to="/calendar" />
              <Txt v="display" style={{ flex: 1, fontSize: 28, lineHeight: 33 }} accessibilityRole="header">
                What’s on
              </Txt>
              <GlassButton label="Search events" onPress={() => setSearching(true)}>
                <Search color={colors.white} size={21} />
              </GlassButton>
            </>
          )}
        </View>
        {load.error ? <ErrorNote message={load.error} onRetry={load.reload} /> : null}
        {searching ? (
          <Results q={q} days={days} setDays={setDays} all={all} near={near.at} interests={load.data?.interests ?? []} reload={load.reload} photo={photo} />
        ) : (
          <>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -16, marginBottom: 18 }} contentContainerStyle={{ gap: 8, paddingHorizontal: 16 }}>
              {FILTERS.map(([k, label]) => (
                <Chip key={label} label={label} active={kind === k} onPress={() => setKind(k)} />
              ))}
            </ScrollView>
            {!load.data && !load.error ? <Loading /> : null}
            <View style={{ gap: 10 }}>
              {[...(lead ? [lead] : []), ...rest].map((e, i) => (
                <Animated.View key={e.id} entering={rise(cascade(i, 0, 6))}>
                  {e === lead ? <EventCard e={e} photo={photo(e)} today={today} /> : <EventRow e={e} photo={photo(e)} />}
                </Animated.View>
              ))}
            </View>
            {load.data && !list.length ? <Nothing>{!load.data.placed && !all.length ? "Turn on location, or pick a home town in Settings, to see events near you." : kind ? "Nothing like that near you yet. Try another kind." : "No clubs near you have an event up yet. New ones will show here."}</Nothing> : null}
          </>
        )}
      </ScrollView>
    </View>
  );
}

const Nothing = ({ children }: { children: string }) => <Txt style={{ color: SOFT, textAlign: "center", marginTop: 26, marginBottom: 20, paddingHorizontal: 20 }}>{noWidow(children)}</Txt>;

function Results({ q, days, setDays, all, near, interests, reload, photo }: { q: string; days: Days; setDays: (d: Days) => void; all: ClubEvent[]; near: { lat: number; lng: number } | null; interests: EventKind[]; reload: () => void; photo: (e: ClubEvent) => string | null }) {
  // The search only runs once the typing pauses.
  const [find, setFind] = useState(q);
  useEffect(() => {
    const t = setTimeout(() => setFind(q.trim()), 300);
    return () => clearTimeout(t);
  }, [q]);
  const load = useLoad(() => (find ? getWhatsOn(near, find) : Promise.resolve(null)), [find, near?.lat, near?.lng]);
  const found = useDeferredValue(find ? (load.data?.events ?? []) : all);
  const shown = found.filter((e) => (days === "any" ? true : days === "free" ? e.imFree : e.price === 0));
  const kind = kindFrom(q);
  const [wanted, setWanted] = useState<Partial<Record<EventKind, boolean>>>({});
  const [wrong, setWrong] = useState<string | null>(null);
  const on = kind ? (wanted[kind] ?? interests.includes(kind)) : false;
  const toggle = async (want: boolean) => {
    if (!kind) return;
    setWanted((w) => ({ ...w, [kind]: want }));
    setWrong(null);
    const r = await setInterest(kind, want, near).catch(() => "failed");
    if (r === "on" || r === "off") {
      if (want) {
        tap("success");
        enablePush("first-time").catch(() => {});
      }
      return reload();
    }
    setWanted((w) => ({ ...w, [kind]: !want }));
    setWrong(r === "no_place" ? "We don’t know where to look. Pick a home town in Settings first." : "Couldn’t save that. Try again.");
  };
  const waiting = !!find && !load.data && !load.error;
  return (
    <>
      <View style={{ flexDirection: "row", gap: 8, marginBottom: 20 }}>
        <Chip label="Any day" active={days === "any"} onPress={() => setDays("any")} />
        <Chip label="My free days" active={days === "free"} onPress={() => setDays("free")} />
        <Chip label="Free" active={days === "nopay"} onPress={() => setDays("nopay")} />
      </View>
      {load.error ? <ErrorNote message={load.error} onRetry={load.reload} /> : waiting ? <Loading /> : null}
      {!waiting && shown.length ? <Txt style={{ fontFamily: fonts.bodySemi, fontSize: 15, marginBottom: 12 }} accessibilityLiveRegion="polite">{`${cap(inWords(shown.length))} ${near ? "within 25 miles" : shown.length === 1 ? "event" : "events"}`}</Txt> : null}
      <View style={{ gap: 10 }}>
        {waiting ? null : shown.map((e) => <EventRow key={e.id} e={e} photo={photo(e)} />)}
        {!waiting && !load.error && !shown.length ? <Nothing>{days === "free" ? "Nothing on the days you’ve marked free. Try any day." : "Nothing found. Try a club, a town or a kind of event."}</Nothing> : null}
        {kind ? (
          <Card style={{ paddingHorizontal: 0, paddingVertical: 8 }}>
            <ToggleRow title="Tell me about new ones" sub={`When a club near you\nadds ${oneOfKind[kind]}`} value={on} onChange={toggle} />
          </Card>
        ) : null}
        {wrong ? <Txt accessibilityRole="alert" style={{ textAlign: "center" }}>{noWidow(wrong)}</Txt> : null}
      </View>
    </>
  );
}
