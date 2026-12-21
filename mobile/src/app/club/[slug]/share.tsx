import { LinearGradient } from "expo-linear-gradient";
import * as Sharing from "expo-sharing";
import { useRef, useState } from "react";
import { ScrollView, View, useWindowDimensions, type HostInstance } from "react-native";
import { captureRef } from "react-native-view-shot";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAuth } from "@/lib/auth";
import { getCollection, getProfile, useLoad, type Club } from "@/lib/data";
import { ClubLogo, GOLD } from "@/ui/club";
import { ClubPage } from "@/ui/club-page";
import { MetalCoin, initialsOf } from "@/ui/coin";
import { Button, Kicker, Txt, tap } from "@/ui/kit";
import { colors, fonts, tierColor } from "@/theme";

/** A story-sized card (9:16) of your coin at this club, to share to Instagram or anywhere else. */
export default function ShareScreen() {
  return <ClubPage plan close>{(c) => <Card c={c} />}</ClubPage>;
}

function Card({ c }: { c: Club }) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const { session } = useAuth();
  const uid = session?.user.id;
  const mine = useLoad(async () => (uid ? (await getCollection()).find((x) => x.slug === c.slug) ?? null : null), [c.slug, uid]);
  const me = useLoad(async () => (uid ? getProfile(uid) : null), [uid]);
  const ref = useRef<HostInstance>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const tier = mine.data?.tier ?? null;
  const visits = mine.data?.visits ?? 0;
  const w = Math.min(width - 80, 300);
  const h = (w * 16) / 9;
  const gold = c.plan === "gold";

  const share = async () => {
    setBusy(true);
    setMsg(null);
    try {
      const uri = await captureRef(ref, { format: "png", width: 1080, height: 1920 });
      if (!(await Sharing.isAvailableAsync())) throw new Error("Sharing isn't available on this phone.");
      await Sharing.shareAsync(uri, { mimeType: "image/png", dialogTitle: `Share ${c.name}`, UTI: "public.png" });
      tap("success");
    } catch (e) {
      setMsg(e instanceof Error ? e.message : "Couldn't make the picture. Try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <ScrollView contentContainerStyle={{ alignItems: "center", padding: 20, paddingBottom: insets.bottom + 24, gap: 18 }}>
      <View ref={ref} collapsable={false} style={{ width: w, height: h, borderRadius: 18, overflow: "hidden" }}>
        <LinearGradient colors={[colors.black, colors.red, colors.orangeHot, colors.sand]} locations={[0, 0.45, 0.75, 1]} style={{ flex: 1, padding: w * 0.07, justifyContent: "space-between" }}>
          <Txt style={{ fontFamily: fonts.display, fontSize: w * 0.07, color: colors.white }}>PadelHunt</Txt>
          <View style={{ alignItems: "center", gap: w * 0.04 }}>
            <MetalCoin size={w * 0.62} tier={tier} initials={initialsOf(c.name)} />
            <Kicker style={{ color: tier ? tierColor(tier) : colors.white, fontSize: w * 0.04 }}>{tier ? `${tier} coin bagged` : "On the hunt"}</Kicker>
            <Txt style={{ fontFamily: fonts.display, fontSize: w * 0.09, lineHeight: w * 0.11, textAlign: "center", color: colors.white }}>{c.name}</Txt>
            <Txt style={{ fontFamily: fonts.bodyBold, fontSize: w * 0.05, color: colors.white }}>
              {visits} {visits === 1 ? "visit" : "visits"}{c.town ? ` · ${c.town}` : ""}
            </Txt>
          </View>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <ClubLogo name={c.name} uri={c.logoUri} size={w * 0.12} ring={gold ? GOLD : colors.white} />
            <Txt style={{ flex: 1, fontFamily: fonts.bodySemi, fontSize: w * 0.045, color: colors.white }} numberOfLines={1}>
              {me.data?.handle ? `@${me.data.handle}` : "Collect every club"}
            </Txt>
          </View>
        </LinearGradient>
      </View>
      {msg ? <Txt style={{ color: colors.orange }}>{msg}</Txt> : null}
      <Button style={{ alignSelf: "stretch" }} label="Share" busy={busy} onPress={share} />
      <Txt v="small" style={{ textAlign: "center" }}>Pick Instagram Stories from the share sheet. Tag the club so they can repost it.</Txt>
    </ScrollView>
  );
}
