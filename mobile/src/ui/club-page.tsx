import { Redirect, useLocalSearchParams } from "expo-router";
import type { ReactNode } from "react";
import { View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { getClub, useLoad, type Club } from "@/lib/data";
import { ClubBar } from "@/ui/club";
import { ErrorNote, Loading, Txt } from "@/ui/kit";
import { colors } from "@/theme";

/**
 * Every page under /club/<slug>/… loads its club by the slug in the address, so it always belongs to that one club.
 * Gold-only pages send Basic and free clubs back to the club page.
 */
export function ClubPage({
  gold,
  plan,
  close,
  right,
  children,
}: {
  /** Only Gold clubs have this page. */
  gold?: boolean;
  /** Only clubs on a plan (Basic or Gold) have this page. */
  plan?: boolean;
  close?: boolean;
  right?: (c: Club) => ReactNode;
  children: (c: Club) => ReactNode;
}) {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const insets = useSafeAreaInsets();
  const club = useLoad(() => getClub(slug), [slug]);
  const c = club.data;
  if (c && ((gold && c.plan !== "gold") || (plan && !c.plan))) return <Redirect href={{ pathname: "/club/[slug]", params: { slug } }} />;
  return (
    <View style={{ flex: 1, backgroundColor: colors.black }}>
      <ClubBar slug={slug} name={c?.name ?? "Club"} logo={c?.logoUri} gold={c?.plan === "gold"} close={close} right={c && right ? right(c) : undefined} />
      {c ? (
        children(c)
      ) : (
        <View style={{ padding: 16, paddingBottom: insets.bottom + 16 }}>
          {club.error ? <ErrorNote message={club.error} onRetry={club.reload} /> : club.loading ? <Loading /> : <Txt>We couldn&apos;t find that club.</Txt>}
        </View>
      )}
    </View>
  );
}
