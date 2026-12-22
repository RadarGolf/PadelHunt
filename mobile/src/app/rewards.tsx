import { router, useLocalSearchParams } from "expo-router";
import { Linking, Pressable, ScrollView, TextInput, View } from "react-native";
import * as Clipboard from "expo-clipboard";
import { useState } from "react";
import Animated from "react-native-reanimated";
import { cascade, rise } from "@/ui/motion";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { getHeldPrizes, getPasses, getPro, getRewards, getShipments, giveAddress, markRewardUsed, monthName, timeLeft, useLoad, type Pass, type Reward, type Shipment } from "@/lib/data";
import { BackHeader } from "@/ui/Header";
import { Button, Empty, ErrorNote, Kicker, Loading, Panel, Txt, tap } from "@/ui/kit";
import { colors, fonts, radius } from "@/theme";

export default function Rewards() {
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ tab?: string }>();
  const rewards = useLoad(getRewards);
  const posted = useLoad(getShipments);
  const held = useLoad(getHeldPrizes);
  const pro = useLoad(getPro);
  const passes = useLoad(getPasses);
  const parcels = (posted.data ?? []).filter((x) => x.status !== "cancelled");
  const [copied, setCopied] = useState<string | null>(null);
  const [busy, setBusy] = useState<number | null>(null);
  const list = rewards.data ?? [];
  const ready = list.filter((r) => r.state === "ready");
  const done = list.filter((r) => r.state !== "ready");
  const holds = held.data ?? [];
  const saved = pro.data?.saved_pence ?? 0;
  const live = passes.data?.ready ?? [];
  const later = passes.data?.later ?? [];
  const [picked, setTab] = useState<Tab | null>(null);
  const tab: Tab = picked ?? (params.tab === "codes" || params.tab === "prizes" || params.tab === "passes" ? params.tab : live.length || (!ready.length && !holds.length && !parcels.length) ? "passes" : ready.length ? "codes" : "prizes");

  const setUsed = async (r: Reward, used: boolean) => {
    if (r.id == null) return;
    setBusy(r.id);
    try {
      await markRewardUsed(r.id, used);
      tap("success");
      rewards.reload();
      pro.reload();
    } catch {
      // the list stays as it was; the next pull tries again
    } finally {
      setBusy(null);
    }
  };

  const tabs: { key: Tab; label: string; n: number }[] = [
    { key: "passes", label: "Passes", n: live.length },
    { key: "codes", label: "Codes", n: ready.length },
    { key: "prizes", label: "Prizes", n: holds.length + parcels.filter((x) => x.status === "needs_address").length },
  ];

  return (
    <View style={{ flex: 1, backgroundColor: colors.black }}>
      <BackHeader title="Rewards" />
      <View accessibilityRole="tablist" style={{ flexDirection: "row", gap: 8, paddingHorizontal: 16, paddingBottom: 8 }}>
        {tabs.map((x) => {
          const on = tab === x.key;
          return (
            <Pressable key={x.key} accessibilityRole="tab" accessibilityState={{ selected: on }} accessibilityLabel={x.n ? `${x.label}, ${x.n} ready` : x.label}
              onPress={() => { tap(); setTab(x.key); }}
              style={{ flex: 1, height: 44, borderRadius: radius.pill, alignItems: "center", justifyContent: "center", flexDirection: "row", gap: 6, backgroundColor: on ? colors.white : colors.panel2, borderWidth: 1, borderColor: on ? colors.white : colors.line }}>
              <Txt style={{ fontFamily: fonts.bodyBold, fontSize: 15, color: on ? colors.black : colors.white }}>{x.label}</Txt>
              {x.n ? (
                <View style={{ minWidth: 20, height: 20, borderRadius: 10, paddingHorizontal: 5, backgroundColor: colors.orange, alignItems: "center", justifyContent: "center" }}>
                  <Txt style={{ fontFamily: fonts.monoMedium, fontSize: 11, color: colors.black }}>{x.n}</Txt>
                </View>
              ) : null}
            </Pressable>
          );
        })}
      </View>
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: insets.bottom + 24, gap: 14 }}>
        {tab === "passes" ? (
          <>
            {passes.error ? <ErrorNote message={passes.error} onRetry={passes.reload} /> : null}
            {passes.loading && !passes.data ? <Loading /> : null}
            {live.map((p, i) => (
              <Animated.View key={`${p.kind}-${p.slug}-${p.id ?? ""}`} entering={rise(cascade(i))}>
                <PassCard pass={p} />
              </Animated.View>
            ))}
            {!passes.loading && !live.length ? (
              <Empty title="No passes ready" body="Scan at a club with a perk and its pass shows here for the day. Win a Club Crown and the club's prize lands here too." />
            ) : null}
            {later.length ? (
              <View style={{ gap: 10, marginTop: 8 }}>
                <Kicker style={{ color: colors.grey }}>Next time you visit</Kicker>
                {later.map((p) => (
                  <Pressable key={p.slug} accessibilityRole="button" accessibilityLabel={`${p.title} at ${p.club}`} onPress={() => router.push(`/club/${p.slug}/perk` as never)}>
                    <Panel style={{ gap: 2 }}>
                      <Txt v="h2">{p.title}</Txt>
                      <Txt v="small">{p.club} · scan there to switch it on</Txt>
                    </Panel>
                  </Pressable>
                ))}
              </View>
            ) : null}
          </>
        ) : null}

        {tab === "codes" ? (
          <>
            {rewards.error ? <ErrorNote message={rewards.error} onRetry={rewards.reload} /> : null}
            {rewards.loading && !list.length ? <Loading /> : null}
            {saved > 0 ? (
              <Txt v="h2" style={{ color: colors.orange }}>
                Pro has saved you £{(saved / 100).toFixed(2).replace(/\.00$/, "")}
              </Txt>
            ) : null}
            {!rewards.loading && !list.length ? <Empty title="No codes yet" body="Level up and finish sponsored hunts to earn codes from padel shops." /> : null}
        {ready.map((r, i) => (
          <Animated.View key={r.code} entering={rise(cascade(i))} style={{ backgroundColor: colors.orange, borderRadius: radius.lg, overflow: "hidden" }}>
            <View style={{ padding: 18, gap: 6 }}>
              <Kicker style={{ color: colors.black }}>{r.retailer}</Kicker>
              <Txt style={{ fontFamily: fonts.display, fontSize: 26, lineHeight: 30, color: colors.black }}>{r.title}</Txt>
              {r.details ? <Txt style={{ color: colors.black }}>{r.details}</Txt> : null}
              {r.code_expires_at ? <Txt style={{ color: colors.black, fontSize: 12 }}>Use by {new Date(r.code_expires_at).toLocaleDateString("en-GB")}</Txt> : null}
            </View>
            <View style={{ borderTopWidth: 2, borderStyle: "dashed", borderColor: "rgba(0,0,0,0.35)", padding: 14, backgroundColor: "rgba(0,0,0,0.88)", gap: 10 }}>
              <Txt style={{ fontFamily: fonts.monoMedium, fontSize: 22, letterSpacing: 3, textAlign: "center" }} selectable>
                {r.code}
              </Txt>
              <View style={{ flexDirection: "row", gap: 10 }}>
                <Button
                  label={copied === r.code ? "Copied" : "Copy code"}
                  style={{ flex: 1 }}
                  onPress={async () => {
                    await Clipboard.setStringAsync(r.code!);
                    tap("success");
                    setCopied(r.code);
                  }}
                />
                {r.website_url ? <Button kind="secondary" label="Shop" onPress={() => Linking.openURL(r.website_url!).catch(() => {})} /> : null}
              </View>
              <Button kind="ghost" label="I've used this" busy={busy === r.id} onPress={() => setUsed(r, true)} />
              {r.terms ? <Txt v="small">{r.terms}</Txt> : null}
            </View>
          </Animated.View>
        ))}
        {done.length ? (
          <View style={{ gap: 10, marginTop: 8 }}>
            <Kicker>Used and expired</Kicker>
            {done.map((r) => (
              <Panel key={r.code} style={{ gap: 4, opacity: 0.6 }}>
                <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
                  <Kicker style={{ color: colors.grey }}>{r.retailer}</Kicker>
                  <Txt style={{ fontFamily: fonts.monoMedium, fontSize: 11, color: colors.grey, borderWidth: 1, borderColor: colors.grey, borderRadius: 6, paddingHorizontal: 6 }}>
                    {r.state === "used" ? "Used" : "Expired"}
                  </Txt>
                </View>
                <Txt v="h2">{r.title}</Txt>
                <Txt v="small" selectable>
                  {r.code}
                  {r.state === "used" && r.used_at ? ` · used ${new Date(r.used_at).toLocaleDateString("en-GB")}` : ""}
                </Txt>
                {r.state === "used" ? <Button kind="ghost" label="Not used it yet" busy={busy === r.id} onPress={() => setUsed(r, false)} /> : null}
              </Panel>
            ))}
          </View>
        ) : null}
          </>
        ) : null}

        {tab === "prizes" ? (
          <>
            {holds.length ? (
          <Panel glow style={{ gap: 10 }}>
            <Kicker>Held for you</Kicker>
            {holds.map((h) => (
              <View key={h.id} style={{ gap: 2 }}>
                <Txt v="h2">{h.title}</Txt>
                <Txt v="small">
                  {h.retailer} · {h.level ? `Level ${h.level} prize` : (h.quest ?? "Quest prize")} · goes in {timeLeft(h.holdUntil)}
                </Txt>
              </View>
            ))}
            <Button label="Claim with Hunter Pro" onPress={() => router.push("/pro")} />
          </Panel>
        ) : null}
        {parcels.map((sh) => (
          <ParcelCard key={sh.id} item={sh} onSaved={posted.reload} />
        ))}
            {parcels.map((sh) => (
              <ParcelCard key={sh.id} item={sh} onSaved={posted.reload} />
            ))}
            {!held.loading && !posted.loading && !holds.length && !parcels.length ? (
              <Empty title="No prizes yet" body="Prizes you win, like a posted coin or one held for Hunter Pro, show here." />
            ) : null}
          </>
        ) : null}
      </ScrollView>
    </View>
  );
}

type Tab = "passes" | "codes" | "prizes";

/** A pass to show at a club's desk today: its perk, or the prize for winning its Club Crown. */
function PassCard({ pass: p }: { pass: Pass }) {
  const gold = p.plan === "gold";
  const accent = gold ? colors.gold : colors.orange;
  const crown = p.kind === "crown";
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${p.title} at ${p.club}. Open the pass`}
      onPress={() => router.push((crown ? `/club/${p.slug}/crown` : `/club/${p.slug}/perk`) as never)}
      style={{ borderRadius: radius.lg, borderWidth: 2, borderColor: accent, backgroundColor: gold ? "rgba(242,193,78,0.08)" : "rgba(232,80,2,0.08)", padding: 18, gap: 6 }}>
      <Kicker style={{ color: accent }}>{crown ? `${p.month ? monthName(p.month) : ""} Crown prize` : "Club perk · today"}</Kicker>
      <Txt style={{ fontFamily: fonts.display, fontSize: 24, lineHeight: 30 }}>{p.title}</Txt>
      {p.details ? <Txt v="small" style={{ color: colors.white }}>{p.details}</Txt> : null}
      <Txt v="small">
        {p.club}
        {crown && p.until ? ` · show at the desk by ${new Date(p.until).toLocaleDateString("en-GB", { day: "numeric", month: "long" })}` : " · show at the desk"}
      </Txt>
    </Pressable>
  );
}

/** A posted reward (like the metal coin): asks for an address, then shows where it's going. */
function ParcelCard({ item, onSaved }: { item: Shipment; onSaved: () => void }) {
  const [editing, setEditing] = useState(item.status === "needs_address");
  const [f, setF] = useState({
    fullName: item.fullName ?? "",
    line1: item.line1 ?? "",
    line2: item.line2 ?? "",
    town: item.town ?? "",
    postcode: item.postcode ?? "",
  });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const ok = f.fullName.trim().length >= 2 && f.line1.trim().length >= 3 && f.town.trim().length >= 2 && f.postcode.trim().length >= 5;
  const save = async () => {
    setBusy(true);
    setErr(null);
    try {
      if (await giveAddress(item.id, f)) {
        tap("success");
        setEditing(false);
        onSaved();
      } else setErr("Couldn't save that. Try again.");
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Couldn't save that.");
    } finally {
      setBusy(false);
    }
  };
  const field = (k: keyof typeof f, label: string, extra?: object) => (
    <TextInput
      value={f[k]}
      onChangeText={(v) => setF({ ...f, [k]: v })}
      placeholder={label}
      placeholderTextColor={colors.grey}
      accessibilityLabel={label}
      style={inputStyle}
      {...extra}
    />
  );
  return (
    <Panel glow={item.status === "needs_address"} style={{ gap: 10 }}>
      <Kicker>{item.status === "shipped" ? "On its way" : item.status === "address_given" ? "Getting it ready" : "Posted to you"}</Kicker>
      <Txt style={{ fontFamily: fonts.display, fontSize: 24, lineHeight: 30 }}>{item.title}</Txt>
      {item.details ? <Txt v="small" style={{ color: colors.white }}>{item.details}</Txt> : null}
      {editing ? (
        <View style={{ gap: 8 }}>
          {field("fullName", "Full name", { autoComplete: "name", textContentType: "name" })}
          {field("line1", "Address line 1", { autoComplete: "address-line1", textContentType: "streetAddressLine1" })}
          {field("line2", "Address line 2 (optional)", { autoComplete: "address-line2", textContentType: "streetAddressLine2" })}
          {field("town", "Town or city", { textContentType: "addressCity" })}
          {field("postcode", "Postcode", { autoCapitalize: "characters", autoComplete: "postal-code", textContentType: "postalCode" })}
          {err ? <Txt v="small" style={{ color: colors.white }}>{err}</Txt> : null}
          <Button label="Send it to this address" busy={busy} disabled={!ok} onPress={save} />
          <Txt v="small">Only you and the PadelHunt team can see this address. UK addresses only.</Txt>
        </View>
      ) : (
        <View style={{ gap: 6 }}>
          <Txt v="small" style={{ color: colors.white }}>
            {[item.fullName, item.line1, item.line2, item.town, item.postcode].filter(Boolean).join(", ")}
          </Txt>
          {item.status === "shipped" && item.shippedAt ? (
            <Txt v="small">Posted {new Date(item.shippedAt).toLocaleDateString("en-GB")}</Txt>
          ) : item.status === "address_given" ? (
            <Button kind="ghost" label="Change address" onPress={() => setEditing(true)} />
          ) : null}
        </View>
      )}
    </Panel>
  );
}

const inputStyle = {
  height: 52,
  borderRadius: radius.md,
  backgroundColor: colors.panel2,
  borderWidth: 1,
  borderColor: "rgba(249,249,249,0.14)",
  color: colors.white,
  paddingHorizontal: 14,
  fontFamily: fonts.body,
  fontSize: 16,
} as const;
