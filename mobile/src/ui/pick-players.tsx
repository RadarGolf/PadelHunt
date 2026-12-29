import { useState, type ReactNode } from "react";
import { ScrollView, useWindowDimensions, View } from "react-native";
import type { CrewPlayer, Figure } from "@/lib/compete";
import { freeOn } from "@/lib/compete-words";
import { callOf } from "@/lib/plan-words";
import { londonToday } from "@/lib/streak";
import { colors, fonts } from "@/theme";
import { FaceFront, PickRow } from "./compete";
import { FriendsIcon, Search, ShareIcon } from "./icons";
import { Txt, tap } from "./kit";
import { Lift } from "./Lift";
import { Hot, RoundIcon } from "./Page";
import { SAND } from "./plan";
import { noWidow } from "./quest";

/** Someone who hasn't joined yet: they come in through a link. */
export const BY_LINK: Figure = { handle: "+link", name: "Your guest", me: false, head: null, full: null };
export type Pick = Figure & { guest?: boolean };
export const isLink = (p: Pick | null | undefined) => p?.handle === BY_LINK.handle;

const Head = ({ children }: { children: string }) => <Txt style={{ fontFamily: fonts.bodySemi, fontSize: 14.5, color: SAND, marginTop: 6 }}>{children}</Txt>;

/** The panel for choosing who plays: one partner, or the two on the other side. */
export function PlayersLift({ open, title, people, picked, need, guest, onFind, open2, foot, extra, onClose, onDone }: {
  open: boolean;
  title: string;
  people: CrewPlayer[];
  picked: Pick[];
  need: 1 | 2;
  /** The guest already chosen, when this side can have one. */
  guest?: Pick | null;
  onFind?: () => void;
  /** Offers "Let them choose" at the top. */
  open2?: boolean;
  foot?: string;
  extra?: ReactNode;
  onClose: () => void;
  onDone: (p: Pick[]) => void;
}) {
  const today = londonToday();
  const { height } = useWindowDimensions();
  const [on, setOn] = useState<Pick[]>(picked);
  const [was, setWas] = useState(open);
  if (open !== was) {
    setWas(open);
    if (open) setOn(picked);
  }
  const has = (p: Pick) => on.some((x) => x.handle === p.handle);
  const toggle = (p: Pick) => setOn((l) => (need === 1 ? [p] : has(p) ? l.filter((x) => x.handle !== p.handle) : [...(l.length < 2 ? l : l.slice(1)), p].filter((x, i, a) => !x.guest || a.findIndex((y) => y.guest) === i)));
  const ready = on.length === need || (open2 && !on.length);
  const names = on.map((p) => (isLink(p) ? "your guest" : callOf(p))).join(" and ");
  return (
    <Lift
      open={open}
      onClose={onClose}
      title={title}
      tall
      off={!ready}
      done={!on.length && open2 ? "Let them choose" : on.length < need ? (need === 2 ? "Pick two players" : "Pick a partner") : need === 1 ? `Play with ${names}` : `${open2 ? "Ask for" : "Play"} ${names}`}
      onDone={() => {
        tap("success");
        onDone(on);
      }}
    >
      <ScrollView style={{ maxHeight: height * 0.54 }} contentContainerStyle={{ gap: 10, paddingBottom: 12 }} keyboardShouldPersistTaps="handled">
        {open2 ? (
          <PickRow
            front={
              <Hot style={{ width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center" }}>
                <FriendsIcon color={colors.white} size={21} />
              </Hot>
            }
            title="Let them choose"
            line="Their captain picks two players"
            on={!on.length}
            onPress={() => setOn([])}
          />
        ) : null}
        {people.length ? open2 ? <Head>Or ask for two players</Head> : onFind ? <Head>From your Crew</Head> : null : null}
        {people.map((p) => (
          <PickRow key={p.handle} role={need === 2 ? "checkbox" : "radio"} front={<FaceFront p={p} />} title={p.me ? "You" : p.name || p.handle} line={p.me && p.captain ? "Captain" : p.me ? "That’s you" : freeOn(p.free, today)} on={has(p)} onPress={() => toggle(p)} />
        ))}
        {onFind ? (
          <>
            <Head>From outside your Crew</Head>
            {guest ? (
              <PickRow
                role={need === 2 ? "checkbox" : "radio"}
                front={
                  isLink(guest) ? (
                    <RoundIcon size={44}>
                      <ShareIcon color={colors.white} size={20} />
                    </RoundIcon>
                  ) : (
                    <FaceFront p={guest} />
                  )
                }
                title={isLink(guest) ? "Someone with your link" : guest.name || guest.handle}
                line="Playing as a guest"
                on={has(guest)}
                onPress={() => toggle(guest)}
              />
            ) : null}
            <PickRow
              role="button"
              front={
                <View style={{ width: 44, alignItems: "center" }}>
                  <Search color={colors.white} size={21} />
                </View>
              }
              title={guest ? "Find someone else" : "Find a guest"}
              line="Search every player"
              onPress={onFind}
            />
          </>
        ) : null}
        {extra}
        {foot ? <Txt style={{ fontSize: 14.5, color: SAND, marginTop: 4, marginLeft: 4 }}>{noWidow(foot)}</Txt> : null}
      </ScrollView>
    </Lift>
  );
}
