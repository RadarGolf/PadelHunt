import { router } from "expo-router";
import { useState } from "react";
import { Pressable, ScrollView, TextInput, View } from "react-native";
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
import { Glow } from "@/ui/fx";
import { BackHeader } from "@/ui/Header";
import { cascade, rise } from "@/ui/motion";
import { Button, ErrorNote, Kicker, Loading, Panel, Txt, tap } from "@/ui/kit";
import { colors, fonts, radius } from "@/theme";

const perks = (x: number) => [
  [`${timesLabel(x)} XP`, x === 2 ? "Every scan and quest pays double, so you level up faster." : `Every scan and quest pays ${timesLabel(x)} the XP, so you level up faster.`],
  ["Partner prizes", "A free item at level 2, then a one-use code from our partner shop every 5 levels."],
  ["Pro quests", "Extra hunts with bigger rewards, only for Hunter Pro."],
  ["Held prizes", "Anything you earned in the last 30 days as a free player is yours the moment you join."],
] as const;

/** Hunter Pro: what you get, the two plans, and your membership once you have it. */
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
  const [busy, setBusy] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const p = pro.data;
  const ready = purchasesReady();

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

  const monthlyLabel = plans.data?.monthly?.product.priceString ? `${plans.data.monthly.product.priceString} a month` : (p?.monthly_label ?? "£4 a month");
  const annualLabel = plans.data?.annual?.product.priceString ? `${plans.data.annual.product.priceString} a year` : (p?.annual_label ?? "£45 a year");

  return (
    <View style={{ flex: 1, backgroundColor: colors.black }}>
      <BackHeader />
      <ScrollView contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: insets.bottom + 30, gap: 14 }}>
        <View style={{ alignItems: "flex-start", gap: 6 }}>
          <Glow size={260} opacity={0.35} style={{ left: -60, top: -90 }} />
          <Kicker>Hunter Pro</Kicker>
          <Txt v="display" style={{ fontSize: 40, lineHeight: 44 }}>
            {p?.pro ? "You're Pro" : "Hunt harder"}
          </Txt>
        </View>

        {pro.error ? <ErrorNote message={pro.error} onRetry={pro.reload} /> : null}
        {pro.loading && !p ? <Loading /> : null}

        {p?.pro ? (
          <Animated.View entering={rise(40)}>
            <Panel glow style={{ gap: 8 }}>
              <Kicker>Your membership</Kicker>
              <Txt v="h2">
                {p.status === "trial" ? "Free month" : p.source === "staff" ? "Given by PadelHunt" : p.period === "year" ? "Yearly" : "Monthly"}
                {p.expires_at
                  ? ` · ${p.will_renew ? "renews" : "ends"} ${new Date(p.expires_at).toLocaleDateString("en-GB", { day: "numeric", month: "long" })}`
                  : ""}
              </Txt>
              {p.status === "grace" ? (
                <Txt v="small" style={{ color: colors.white }}>
                  Your last payment didn&apos;t go through. Check your card in the store to keep Pro.
                </Txt>
              ) : null}
              <Txt v="small">
                {p.saved_pence > 0 ? `Pro has saved you £${(p.saved_pence / 100).toFixed(2).replace(/\.00$/, "")} so far.` : "Your partner prizes land in Rewards."}
              </Txt>
              <View style={{ flexDirection: "row", gap: 10 }}>
                <Button label="Rewards" style={{ flex: 1 }} onPress={() => router.push("/rewards")} />
                <Button kind="secondary" label="Level road" onPress={() => router.push("/level-road")} />
              </View>
              {p.source !== "staff" ? <Button kind="ghost" label="Manage or cancel" onPress={manageSubscription} /> : null}
            </Panel>
          </Animated.View>
        ) : null}

        {!p?.pro && (held.data ?? []).length ? (
          <Animated.View entering={rise(40)}>
            <Panel glow style={{ gap: 8 }}>
              <Kicker>Held for you</Kicker>
              {(held.data ?? []).map((h) => (
                <View key={h.id} style={{ gap: 2 }}>
                  <Txt v="h2">{h.title}</Txt>
                  <Txt v="small">
                    {h.retailer} · {h.level ? `Level ${h.level} prize` : h.quest ?? "Quest prize"} · goes in {timeLeft(h.holdUntil)}
                  </Txt>
                </View>
              ))}
              <Txt v="small" style={{ color: colors.white }}>
                Join Hunter Pro before they go and they&apos;re yours.
              </Txt>
            </Panel>
          </Animated.View>
        ) : null}

        <View style={{ gap: 10 }}>
          {perks(pro.data?.multiplier ?? mult.data ?? 2).map(([title, body], i) => (
            <Animated.View key={title} entering={rise(cascade(i, 80))}>
              <Panel style={{ flexDirection: "row", gap: 12, alignItems: "flex-start" }}>
                <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: colors.orange, marginTop: 7 }} />
                <View style={{ flex: 1, gap: 2 }}>
                  <Txt v="h2">{title}</Txt>
                  <Txt v="small">{body}</Txt>
                </View>
              </Panel>
            </Animated.View>
          ))}
        </View>

        {!p?.pro ? (
          <View style={{ gap: 10 }}>
            <PlanCard
              active={pick === "annual"}
              title="Yearly"
              price={annualLabel}
              sub="Best value: about 3 months free"
              onPress={() => setPick("annual")}
            />
            <PlanCard
              active={pick === "monthly"}
              title="Monthly"
              price={monthlyLabel}
              sub="Got a creator code? Your first month is free."
              onPress={() => setPick("monthly")}
            />

            {ready ? (
              <>
                <TextInput
                  value={code}
                  onChangeText={setCode}
                  placeholder="Creator code (optional)"
                  placeholderTextColor={colors.grey}
                  autoCapitalize="characters"
                  autoCorrect={false}
                  accessibilityLabel="Creator code"
                  style={{
                    height: 52,
                    borderRadius: radius.md,
                    backgroundColor: colors.panel2,
                    borderWidth: 1,
                    borderColor: "rgba(249,249,249,0.14)",
                    color: colors.white,
                    paddingHorizontal: 14,
                    fontFamily: fonts.bodyMedium,
                    fontSize: 16,
                    letterSpacing: 2,
                  }}
                />
                <Button
                  label={pick === "monthly" ? "Go Pro monthly" : "Go Pro for a year"}
                  busy={busy === "buy"}
                  disabled={!!busy || plans.loading || !(pick === "annual" ? plans.data?.annual : plans.data?.monthly)}
                  onPress={buy}
                />
                {plans.error ? <Txt v="small">Couldn&apos;t reach the store. Check your signal and try again.</Txt> : null}
                <View style={{ flexDirection: "row", gap: 10 }}>
                  <Button kind="ghost" label="Restore purchase" busy={busy === "restore"} disabled={!!busy} onPress={restore} style={{ flex: 1 }} />
                  {canRedeemCode() && uid ? (
                    <Button kind="ghost" label="Redeem offer code" disabled={!!busy} onPress={() => redeemCode(uid).then(settle).catch(() => {})} style={{ flex: 1 }} />
                  ) : null}
                </View>
              </>
            ) : (
              <Panel style={{ gap: 4 }}>
                <Kicker>Coming soon</Kicker>
                <Txt v="small" style={{ color: colors.white }}>
                  Hunter Pro opens when PadelHunt arrives in the App Store and Google Play. Your held prizes wait for 30 days.
                </Txt>
              </Panel>
            )}
            {note ? (
              <Txt v="small" style={{ color: colors.white }}>
                {note}
              </Txt>
            ) : null}
            <Txt v="small">
              Payment is taken by Apple or Google. Pro renews automatically until you cancel in your store account. A creator code&apos;s
              free month needs a card and becomes paid unless you cancel at least a day before it ends.
            </Txt>
          </View>
        ) : note ? (
          <Txt v="small" style={{ color: colors.white }}>
            {note}
          </Txt>
        ) : null}
      </ScrollView>
    </View>
  );
}

function PlanCard({ active, title, price, sub, onPress }: { active: boolean; title: string; price: string; sub: string; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ selected: active }}
      accessibilityLabel={`${title}, ${price}. ${sub}`}
      onPress={() => {
        tap();
        onPress();
      }}
    >
    <Panel glow={active} style={{ borderWidth: 2, borderColor: active ? colors.orange : colors.greyDark, padding: 0 }}>
      <View style={{ padding: 16, gap: 2 }}>
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "baseline" }}>
          <Txt v="h2">{title}</Txt>
          <Txt style={{ fontFamily: fonts.bodyBold, color: active ? colors.orange : colors.white }}>{price}</Txt>
        </View>
        <Txt v="small">{sub}</Txt>
      </View>
    </Panel>
    </Pressable>
  );
}
