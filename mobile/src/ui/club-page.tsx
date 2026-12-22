import { Redirect, useLocalSearchParams } from "expo-router";
import type { ReactNode } from "react";
import { View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { getClub, useLoad, type Club } from "@/lib/data";
import { BackButton, backToClub } from "@/ui/club";
import { ErrorNote, Loading, Txt } from "@/ui/kit";
import { Ember } from "@/ui/light";
import { colors } from "@/theme";

/** Room a page leaves at the top for its floating back button. */
export const useTopRoom = () => useSafeAreaInsets().top + 76;

/**
 * Every page under /club/<slug>/… loads its club by the slug in the address, so it always belongs to that one club.
 * Gold-only pages send Basic and free clubs back to the club page.
 */
export function ClubPage({
  gold,
  plan,
  close,
  ember,
  ground = colors.black,
  children,
}: {
  /** Only Gold clubs have this page. */
  gold?: boolean;
  /** Only clubs on a plan (Basic or Gold) have this page. */
  plan?: boolean;
  close?: boolean;
  /** Lit from the top edge, for pages without a light of their own. */
  ember?: boolean;
  ground?: string;
  children: (c: Club) => ReactNode;
}) {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const top = useTopRoom();
  const club = useLoad(() => getClub(slug), [slug]);
  const c = club.data;
  if (c && ((gold && c.plan !== "gold") || (plan && !c.plan))) return <Redirect href={{ pathname: "/club/[slug]", params: { slug } }} />;
  return (
    <View style={{ flex: 1, backgroundColor: ground }}>
      {ember ? <Ember /> : null}
      {c ? (
        children(c)
      ) : (
        <View style={{ padding: 16, paddingTop: top }}>
          {club.error ? <ErrorNote message={club.error} onRetry={club.reload} /> : club.loading ? <Loading /> : <Txt>We couldn&apos;t find that club.</Txt>}
        </View>
      )}
      <BackButton close={close} label={`${close ? "Close, back" : "Back"} to ${c?.name ?? "the club"}`} onPress={() => backToClub(slug)} />
    </View>
  );
}
