import { router } from "expo-router";
import { useEffect, useState } from "react";
import { Pressable, ScrollView, StyleSheet, TextInput, View } from "react-native";
import Animated from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAuth } from "@/lib/auth";
import { claimHeldPrizes, getHeldPrizes, getPro, getProMultiplier, timeLeft, timesLabel, useLoad } from "@/lib/data";
import {
  buyPlan,
  canRedeemCode,
  getPlans,
  manageSubscription,
  purchasesReady,
  redeemCode,
  restorePlans,
} from "@/lib/purchases";
import { count } from "@/lib/usage";
import { splitPrice, yearSaving } from "@/lib/price";
import { BackHeader } from "@/ui/Header";
import { CheckIcon } from "@/ui/icons";
import { Button, ErrorNote, Loading, Txt, tap } from "@/ui/kit";
import { Ember, Grain } from "@/ui/light";
import { rise } from "@/ui/motion";
import { noWidow } from "@/ui/quest";
import { colors, fonts, radius } from "@/theme";

/** Hunter Pro (Orange glow, Sam 21 Dec): one lit card, a plain Free one, and your membership once you have it. */
export default function ProScreen() {
  const insets = useSafeAreaInsets();
  const { session } = useAuth();
  const uid = session?.user.id ?? null;
  const pro = useLoad(() => (uid ? getPro() : Promise.resolve(null)), [uid]);
  const mult = useLoad(getProMultiplier, []);
  const held = useLoad(() => (uid ? getHeldPrizes() : Promise.resolve([])), [uid]);
  const plans = useLoad(() => (uid && purchasesReady() ? getPlans(uid) : Promise.resolve(null)), [uid]);
  const [pick, setPick] = useState<"annual" | "monthly">("annual");
  const [code, setCode] = useState("");
  const [coded, setCoded] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  useEffect(() => count("pro_view"), []);
  const p = pro.data;
  const ready = purchasesReady();
  const x = p?.multiplier ?? mult.data ?? 2;

  // The store tells our server; give it a few seconds to arrive, then hand out held prizes.
  const settle = async () => {
    for (let i = 0; i < 6; i++) {
      const now = await getPro().catch(() => null);
      if (now?.pro) {
        const given = await claimHeldPrizes().catch(() => 0);
        tap("success");
        setNote(given ? `Welcome to Hunter Pro. ${given} held ${given === 1 ? "prize is" : "prizes are"} now in your rewards.` : "Welcome to Hunter Pro.");
        pro.reload();
        held.reload();
        return;
      }
      await new Promise((r) => setTimeout(r, 1500));
    }
    setNote("Payment done. Your Pro will switch on in a minute or two; pull down on Me to refresh.");
  };

  const buy = async () => {
    if (!uid) return router.push("/sign-in");
    const pkg = pick === "annual" ? plans.data?.annual : plans.data?.monthly;
    if (!pkg) return;
    count("pro_start");
    setBusy("buy");
    setNote(null);
    try {
      if ((await buyPlan(uid, pkg, code)) === "bought") await settle();
    } catch (e) {
      setNote(e instanceof Error ? e.message : "The purchase didn't go through.");
    } finally {
      setBusy(null);
    }
  };

  const restore = async () => {
    if (!uid) return;
    setBusy("restore");
    setNote(null);
    try {
      await restorePlans(uid);
      await settle();
    } catch {
      setNote("Couldn't find a Hunter Pro purchase on this store account.");
    } finally {
      setBusy(null);
    }
  };

  const monthly = plans.data?.monthly?.product.priceString ? `${plans.data.monthly.product.priceString} a month` : (p?.monthly_label ?? "£4 a month");
  const annual = plans.data?.annual?.product.priceString ? `${plans.data.annual.product.priceString} a year` : (p?.annual_label ?? "£45 a year");
  const [price, per] = splitPrice(pick === "annual" ? annual : monthly);
  const saving = yearSaving(monthly, annual);
  const holds = held.data ?? [];

  return (
    <View style={{ flex: 1, backgroundColor: colors.black }}>
      <Ember strength={0.7} />
      <BackHeader clear />
      <ScrollView contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: insets.bottom + 30 }} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets>
        <Txt v="display" style={{ fontSize: 38, letterSpacing: -1.5, textAlign: "center" }} accessibilityRole="header">
          {p?.pro ? "You’re Pro" : "Hunt with Pro"}
        </Txt>
        <Txt style={{ textAlign: "center", color: colors.sand, marginTop: 6, marginBottom: 20 }}>
          {p?.pro ? `Every scan and Quest pays you ${x === 2 ? "double" : timesLabel(x)}.` : `Same map and same clubs, ${x === 2 ? "twice" : timesLabel(x)} the XP.`}
        </Txt>

        {pro.error ? <ErrorNote message={pro.error} onRetry={pro.reload} /> : null}
        {pro.loading && !p && uid ? (
          <Loading />
        ) : p?.pro ? (
          <Animated.View entering={rise(40)} style={s.lit}>
            <Grain opacity={0.1} />
            <View style={s.line}>
              <Txt style={s.name}>Pro</Txt>
              <Txt style={s.per}>{p.status === "trial" ? "Free month" : p.source === "staff" ? "From PadelHunt" : p.period === "year" ? "Yearly" : "Monthly"}</Txt>
            </View>
            <Txt style={s.member}>
              {p.expires_at ? `${p.will_renew ? "Renews" : "Ends"} ${new Date(p.expires_at).toLocaleDateString("en-GB", { day: "numeric", month: "long" })}` : "All yours"}
            </Txt>
            {p.status === "grace" ? <Txt style={[s.ink, { marginTop: 4 }]}>Your last payment didn&apos;t go through. Check your card in the store to keep Pro.</Txt> : null}
            {p.saved_pence > 0 ? <Txt style={[s.ink, { marginTop: 4, marginBottom: 6 }]}>Pro has saved you £{(p.saved_pence / 100).toFixed(2).replace(/\.00$/, "")} so far.</Txt> : null}
            <Ticks x={x} />
            <Button label="Codes and prizes" onPress={() => router.push("/rewards")} />
          </Animated.View>
        ) : (
          <Animated.View entering={rise(40)} style={s.lit}>
            <Grain opacity={0.1} />
            <View style={s.line}>
              <Txt style={s.name}>Pro</Txt>
              <Txt style={s.per}>{per}</Txt>
            </View>
            <Txt style={s.price} accessibilityLabel={`${price} ${per}`}>
              {price}
            </Txt>
            <Ticks x={x} />
            {ready ? (
              <Button
                label={pick === "monthly" && code.trim() ? "Go Pro with your code" : "Go Pro"}
                busy={busy === "buy"}
                disabled={!!busy || plans.loading || (!!uid && !(pick === "annual" ? plans.data?.annual : plans.data?.monthly))}
                onPress={buy}
              />
            ) : (
              <View style={s.soon} accessible>
                <Txt style={{ fontFamily: fonts.bodySemi, fontSize: 17, textAlign: "center" }}>Opens when the app launches</Txt>
              </View>
            )}
          </Animated.View>
        )}

        {note ? (
          <Txt style={{ marginTop: 14, textAlign: "center" }} accessibilityLiveRegion="polite">
            {note}
          </Txt>
        ) : null}

        {!p?.pro && !(pro.loading && !p && uid) ? (
          <>
            {plans.error ? <Txt style={{ marginTop: 14, textAlign: "center" }}>Couldn&apos;t reach the store. Check your signal and try again.</Txt> : null}
            <View style={s.switch} accessibilityRole="radiogroup" accessibilityLabel="Billing">
              {(["annual", "monthly"] as const).map((k) => {
                const on = pick === k;
                const label = k === "annual" ? "Yearly" : "Monthly";
                return (
                  <Pressable
                    key={k}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: on }}
                    accessibilityLabel={`${label}, ${k === "annual" ? annual : monthly}`}
                    onPress={() => {
                      tap();
                      setPick(k);
                    }}
                    style={[s.side, on && { backgroundColor: colors.white }]}
                  >
                    <Txt style={{ fontFamily: fonts.bodySemi, color: on ? colors.black : colors.white }}>{label}</Txt>
                  </Pressable>
                );
              })}
            </View>
            <Txt style={{ textAlign: "center", color: colors.sand, fontSize: 15, marginTop: 10 }}>
              {pick === "monthly" ? "Your first month is free with a creator code." : saving ? `Saves ${saving} on paying monthly.` : "One payment for the year."}
            </Txt>

            {holds.length ? (
              <View style={s.dark}>
                <Txt v="h2">{holds.length === 1 ? "A prize is held for you" : `${holds.length} prizes are held for you`}</Txt>
                {holds.map((h) => (
                  <View key={h.id} style={{ marginTop: 10 }}>
                    <Txt>{h.title}</Txt>
                    <Txt v="small">
                      {h.retailer}, {h.level ? `Level ${h.level} prize` : (h.quest ?? "Quest prize")}. Goes in {timeLeft(h.holdUntil)}.
                    </Txt>
                  </View>
                ))}
                <Txt style={{ color: colors.sand, marginTop: 12 }}>Go Pro before then and {holds.length === 1 ? "it’s" : "they’re"} yours.</Txt>
              </View>
            ) : null}

            <View style={s.dark}>
              <Txt v="h2">Free</Txt>
              <Txt style={{ color: colors.sand, marginTop: 4 }}>{noWidow("Every club, every Crown, the Shop and all the open Quests.")}</Txt>
            </View>

            {ready ? (
              <View style={{ marginTop: 8 }}>
                {coded ? (
                  <TextInput
                    value={code}
                    onChangeText={setCode}
                    placeholder="Creator code"
                    placeholderTextColor={colors.grey}
                    autoCapitalize="characters"
                    autoCorrect={false}
                    autoFocus
                    accessibilityLabel="Creator code"
                    style={s.input}
                  />
                ) : (
                  <Button
                    kind="ghost"
                    label="Got a creator code?"
                    onPress={() => {
                      setCoded(true);
                      setPick("monthly");
                    }}
                  />
                )}
                <Button kind="ghost" label="Restore a purchase" busy={busy === "restore"} disabled={!!busy} onPress={restore} />
                {canRedeemCode() && uid ? <Button kind="ghost" label="Redeem an offer code" disabled={!!busy} onPress={() => redeemCode(uid).then(settle).catch(() => {})} /> : null}
              </View>
            ) : null}

            <Txt v="small" style={{ marginTop: 18, textAlign: "center", paddingHorizontal: 8 }}>
              Apple or Google takes the payment. Pro renews on its own until you cancel in your store account. A creator code&apos;s free month needs a card, and becomes paid unless you cancel at least a day before it ends.
            </Txt>
          </>
        ) : p?.pro ? (
          <View style={{ marginTop: 10, gap: 4 }}>
            <Button kind="secondary" label="See the Level road" onPress={() => router.push("/level-road")} />
            {p.source !== "staff" ? <Button kind="ghost" label="Manage or cancel" onPress={manageSubscription} /> : null}
          </View>
        ) : null}
      </ScrollView>
    </View>
  );
}

function Ticks({ x }: { x: number }) {
  return (
    <View style={{ marginTop: 10, marginBottom: 20, gap: 13 }}>
      {[`${x === 2 ? "Double" : timesLabel(x)} XP on every scan`, "Partner shop prizes and codes", "Free kit as you Level up", "Limited edition Pro Quests"].map((t) => (
        <View key={t} style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
          <CheckIcon color={INK} />
          <Txt style={[s.ink, { flex: 1 }]}>{t}</Txt>
        </View>
      ))}
    </View>
  );
}

const INK = "#120500";
const s = StyleSheet.create({
  /** The lit card: orange, brightest at its own edges, as if the light were inside it. */
  lit: { borderRadius: radius.xl, padding: 24, backgroundColor: colors.orange, boxShadow: "inset 0 0 60px 16px #FFB36B, inset 0 0 0 1px #FFD0A0, 0 0 70px rgba(241,96,1,0.35)", overflow: "hidden" },
  line: { flexDirection: "row", justifyContent: "space-between", alignItems: "baseline" },
  name: { fontFamily: fonts.bodySemi, fontSize: 22, color: INK },
  per: { fontFamily: fonts.bodySemi, color: INK },
  price: { fontFamily: fonts.display, fontSize: 68, lineHeight: 74, letterSpacing: -3.4, color: INK },
  member: { fontFamily: fonts.display, fontSize: 34, lineHeight: 40, letterSpacing: -1.2, color: INK, marginTop: 4 },
  ink: { fontFamily: fonts.bodyMedium, fontSize: 16, lineHeight: 21, color: INK },
  soon: { height: 56, borderRadius: radius.md, backgroundColor: "#1A0B04", alignItems: "center", justifyContent: "center" },
  switch: { flexDirection: "row", gap: 4, padding: 5, marginTop: 14, borderRadius: radius.pill, backgroundColor: "rgba(255,255,255,0.09)" },
  side: { flex: 1, height: 48, borderRadius: radius.pill, alignItems: "center", justifyContent: "center" },
  dark: { backgroundColor: colors.card, borderRadius: radius.xl, paddingHorizontal: 24, paddingVertical: 20, marginTop: 14 },
  input: { height: 56, borderRadius: radius.md, backgroundColor: colors.panel2, color: colors.white, paddingHorizontal: 18, fontFamily: fonts.monoMedium, fontSize: 18, letterSpacing: 2, marginTop: 8 },
});
