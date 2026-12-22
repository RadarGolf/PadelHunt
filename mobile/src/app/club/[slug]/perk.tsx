import { router } from "expo-router";
import { ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAuth } from "@/lib/auth";
import { getPasses, useLoad, type Club } from "@/lib/data";
import { PinnedBar } from "@/ui/club";
import { ClubPage } from "@/ui/club-page";
import { Button, Loading, Txt } from "@/ui/kit";
import { Settle } from "@/ui/motion";
import { Pass, passColour } from "@/ui/Pass";

/**
 * The club perk as a pass to show at the desk. It's live on the day you scan here, with a ticking clock
 * so staff can see it isn't a screenshot.
 */
export default function PerkScreen() {
  return <ClubPage plan>{(c) => <Perk c={c} />}</ClubPage>;
}

function Perk({ c }: { c: Club }) {
  const insets = useSafeAreaInsets();
  const { session } = useAuth();
  const passes = useLoad(async () => (session ? getPasses() : null), [session?.user.id]);
  if (!c.perk) return <Txt style={{ padding: 20 }}>This club doesn&apos;t have a perk right now.</Txt>;
  if (passes.loading && !passes.data) return <Loading />;
  const live = passes.data?.ready.find((p) => p.kind === "perk" && p.slug === c.slug) ?? null;

  return (
    <View style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: insets.bottom + 120, gap: 18 }}>
        <Settle>
          <Pass
            title={c.perk.title}
            details={c.perk.details}
            club={c.name}
            note={live ? "Today" : "Club perk"}
            colour={passColour("perk", 0)}
            moving={!!live}
            locked={live ? undefined : c.perk.first_scan_only ? "Unlocks on the day you first bag this club." : "Scan here to switch this pass on."}
          />
        </Settle>
        <Txt v="small" style={{ textAlign: "center" }}>
          {live ? "Show this screen at the desk. The clock keeps ticking so staff can see it’s live." : "Passes last for the day you scan, until midnight."}
        </Txt>
      </ScrollView>
      {!live ? (
        <PinnedBar>
          <Button style={{ flex: 1 }} label="Scan at this club" onPress={() => router.push("/scan")} />
        </PinnedBar>
      ) : null}
    </View>
  );
}
