import { router } from "expo-router";
import { useId, useState } from "react";
import { StyleSheet, View, useWindowDimensions } from "react-native";
import Animated from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Defs, RadialGradient, Rect, Stop } from "react-native-svg";
import { useAuth } from "@/lib/auth";
import { getCollection, getCrownCoins, monthName, useLoad, type Club } from "@/lib/data";
import { COIN_TIERS, inWords } from "@/lib/visit";
import { ClubPage } from "@/ui/club-page";
import { MetalCoin, initialsOf } from "@/ui/coin";
import { Button, Loading, Txt } from "@/ui/kit";
import { Grain } from "@/ui/light";
import { Settle, Sheen, rise } from "@/ui/motion";
import { Crown } from "@/ui/podium";
import { noWidow } from "@/ui/quest";
import { Turn } from "@/ui/turn";
import { SharePreview, type Moment } from "@/ui/SharePicture";
import { colors, fonts } from "@/theme";

type Tier = "bronze" | "silver" | "gold";
/** Each metal lights its own page. */
const LIGHT: Record<Tier | "none", [string, string, string, string]> = {
  bronze: ["#FFCFA0", "#A85A22", "#43200B", "#0A0504"],
  silver: ["#D9DEE5", "#7D848D", "#2D3237", "#08090A"],
  gold: ["#FFE7A8", "#B8862C", "#4B2F08", "#0A0703"],
  none: ["#5A524E", "#38322F", "#1C1817", "#080706"],
};
const cap = (t: string) => t[0]!.toUpperCase() + t.slice(1);

/** Your coin at one club: turn it in your fingers, see how far it is from gold, and share it. */
export default function CoinScreen() {
  const [sharing, setSharing] = useState<Moment | null>(null);
  // The picture sits outside the page, so it covers the page's back button too.
  return (
    <View style={{ flex: 1 }}>
      <ClubPage plan>{(c) => <Coin c={c} onShare={setSharing} />}</ClubPage>
      {sharing ? <SharePreview moment={sharing} onClose={() => setSharing(null)} /> : null}
    </View>
  );
}

function Coin({ c, onShare }: { c: Club; onShare: (m: Moment) => void }) {
  const insets = useSafeAreaInsets();
  const { width: W, height: H } = useWindowDimensions();
  const { session } = useAuth();
  const uid = session?.user.id;
  const mine = useLoad(async () => (uid ? ((await getCollection()).find((x) => x.slug === c.slug) ?? null) : null), [c.slug, uid]);
  const crowns = useLoad(async () => (uid ? ((await getCrownCoins()).find((x) => x.slug === c.slug) ?? null) : null), [c.slug, uid]);
  if (mine.loading && !mine.data) return <Loading />;
  const m = mine.data;
  const tier = m?.tier ?? null;
  const visits = m?.visits ?? 0;
  const k = Math.min(W / 402, H / 850, 1.15);
  const coin = 270 * k;
  const when = m?.first ? new Date(m.first).toLocaleDateString("en-GB", { day: "numeric", month: "long" }) : null;
  const facts = tier ? `${when ? `Bagged on ${when}, ` : ""}${inWords(visits)} ${visits === 1 ? "visit" : "visits"}` : "Scan the stand on the desk to bag it";
  // How far along the track the light has come: a half for silver, all of it for gold.
  const along = visits >= 5 ? 1 : visits >= 3 ? 0.5 + ((visits - 3) / 2) * 0.5 : visits >= 1 ? ((visits - 1) / 2) * 0.5 : 0;

  return (
    <View style={{ flex: 1, backgroundColor: "#050404" }}>
      <View style={{ height: H, backgroundColor: LIGHT[tier ?? "none"][3] }}>
        <CoinLight tier={tier} />
        <View style={{ alignItems: "center", marginTop: 128 * k + insets.top * 0.4 }}>
          <Settle>
            <Turn size={coin}>
              <MetalCoin size={coin} tier={tier} initials={initialsOf(c.name)} club={c.slug} />
              {tier ? <Sheen size={coin * 0.8} delay={700} /> : null}
            </Turn>
          </Settle>
        </View>
        <Animated.View entering={rise(160, 700)} style={{ alignItems: "center", marginTop: 40 * k, paddingHorizontal: 24 }}>
          <Txt
            accessibilityRole="header"
            style={{ fontFamily: fonts.display, fontSize: 35 * k, lineHeight: 39 * k, letterSpacing: -1.4, textAlign: "center" }}
            numberOfLines={2}
            adjustsFontSizeToFit
          >
            {tier ? `${cap(tier)} at\n${c.name}` : `Not bagged yet:\n${c.name}`}
          </Txt>
          <Txt style={{ fontSize: 17, lineHeight: 24, color: "#E3DEDB", textAlign: "center", marginTop: 10 }}>{noWidow(facts)}</Txt>
        </Animated.View>
      </View>

      <View pointerEvents="box-none" style={[s.foot, { paddingBottom: insets.bottom + 14 }]}>
        {crowns.data ? (
          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 10, marginBottom: 22 }}>
            <Crown size={26} />
            <Txt style={{ fontFamily: fonts.bodySemi }}>
              {crowns.data.wins === 1 ? `${monthName(crowns.data.last_month)} Crown winner` : `${cap(inWords(crowns.data.wins))} Crowns won here`}
            </Txt>
          </View>
        ) : null}
        <View style={s.track}>
          <View style={s.line}>
            <View style={{ width: `${along * 100}%`, height: "100%", borderRadius: 3, backgroundColor: colors.white }} />
          </View>
          {COIN_TIERS.map((t) => {
            const done = visits >= t.at;
            const left = t.at - visits;
            const next = !done && COIN_TIERS.find((x) => x.at > visits)?.tier === t.tier;
            return (
              <View key={t.tier} style={{ width: 104, alignItems: "center", gap: 8 }} accessible accessibilityLabel={`${cap(t.tier)}, ${done ? "done" : `${left} to go`}`}>
                <View style={{ borderRadius: 40, backgroundColor: LIGHT[tier ?? "none"][3] }}>
                  <View style={{ opacity: done ? 1 : 0.4 }}>
                    <MetalCoin size={72} tier={t.tier} club={c.slug} />
                  </View>
                </View>
                <Txt style={{ fontSize: 15, lineHeight: 20, color: done ? colors.white : "#CFC8C4" }}>
                  {next ? `${cap(inWords(left))} to go` : t.at === 1 ? "First visit" : t.at === 3 ? "Third visit" : "Fifth visit"}
                </Txt>
              </View>
            );
          })}
        </View>
        <Button label={tier ? "Share my Coin" : "Scan to bag it"} style={{ borderRadius: 28 }} onPress={() => (tier ? onShare({ kind: "club", club: c.name, slug: c.slug, visits, kept: true }) : router.push("/scan"))} />
      </View>
    </View>
  );
}

function CoinLight({ tier }: { tier: Tier | null }) {
  const id = `coin${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  const [a, b, d, e] = LIGHT[tier ?? "none"];
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Svg width="100%" height="100%" viewBox="0 0 100 100" preserveAspectRatio="none">
        <Defs>
          <RadialGradient id={id} gradientUnits="userSpaceOnUse" cx={50} cy={31} fx={50} fy={31} r={58}>
            <Stop offset="0" stopColor={a} />
            <Stop offset="0.3" stopColor={b} />
            <Stop offset="0.62" stopColor={d} />
            <Stop offset="1" stopColor={e} />
          </RadialGradient>
        </Defs>
        <Rect width={100} height={100} fill={`url(#${id})`} />
      </Svg>
      <Grain opacity={0.07} />
    </View>
  );
}

const s = StyleSheet.create({
  foot: { position: "absolute", left: 0, right: 0, bottom: 0, paddingHorizontal: 18 },
  track: { flexDirection: "row", justifyContent: "space-between", marginBottom: 26 },
  line: { position: "absolute", left: 52, right: 52, top: 33, height: 6, borderRadius: 3, backgroundColor: "rgba(255,255,255,0.18)" },
});
