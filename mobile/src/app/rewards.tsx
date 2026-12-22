import * as Clipboard from "expo-clipboard";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { Keyboard, Linking, Pressable, ScrollView, StyleSheet, useWindowDimensions, View, type TextInputProps } from "react-native";
import Animated from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { getHeldPrizes, getPro, getRewards, getShipments, giveAddress, markRewardUsed, timeLeft, useLoad, type HeldPrize, type Reward, type Shipment } from "@/lib/data";
import { EMBER_TINT } from "@/lib/tint";
import { BackButton, Head } from "@/ui/club";
import { useTopRoom } from "@/ui/club-page";
import { GiftIcon } from "@/ui/club-icons";
import { Field } from "@/ui/Field";
import { Button, ErrorNote, Loading, Txt, tap } from "@/ui/kit";
import { Ember, Grain } from "@/ui/light";
import { Lift } from "@/ui/Lift";
import { cascade, rise } from "@/ui/motion";
import { Rising, noWidow } from "@/ui/quest";
import { colors, fonts } from "@/theme";

const INK = "#1A0C04";
const date = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "long" });
const pounds = (pence: number) => `£${(pence / 100).toFixed(2).replace(/\.00$/, "")}`;

/** Everything you've won that you can spend: tickets with codes, prizes in the post, and prizes held for Pro. */
export default function Rewards() {
  const insets = useSafeAreaInsets();
  const top = useTopRoom();
  const rewards = useLoad(getRewards);
  const posted = useLoad(getShipments);
  const held = useLoad(getHeldPrizes);
  const pro = useLoad(getPro);
  const [busy, setBusy] = useState<number | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [address, setAddress] = useState<Shipment | null>(null);

  const list = rewards.data ?? [];
  const ready = list.filter((r) => r.state === "ready");
  const done = list.filter((r) => r.state !== "ready");
  const parcels = (posted.data ?? []).filter((x) => x.status !== "cancelled");
  const holds = held.data ?? [];
  const saved = pro.data?.saved_pence ?? 0;
  const loading = (rewards.loading && !rewards.data) || (posted.loading && !posted.data) || (held.loading && !held.data);
  const none = !loading && !rewards.error && !list.length && !parcels.length && !holds.length;

  const setUsed = async (r: Reward, used: boolean) => {
    if (r.id == null) return;
    setBusy(r.id);
    setNote(null);
    try {
      await markRewardUsed(r.id, used);
      tap("success");
      rewards.reload();
      pro.reload();
    } catch {
      setNote("Couldn't save that. Check your signal and try again.");
    } finally {
      setBusy(null);
    }
  };

  const lead = holds.length
    ? holds.length === 1
      ? "Go Pro and this is yours to keep."
      : "Go Pro and these are yours to keep."
    : saved > 0
      ? `Pro has saved you ${pounds(saved)} so far.`
      : none
        ? null
        : "Everything you've won, ready to use.";

  return (
    <View style={{ flex: 1, backgroundColor: colors.black }}>
      <Ember />
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingTop: top, paddingHorizontal: 16, paddingBottom: insets.bottom + 32 }}>
        <Txt v="display" accessibilityRole="header">
          Rewards
        </Txt>
        {loading ? <Loading /> : lead ? <Txt style={s.lead}>{lead}</Txt> : null}
        {rewards.error ? (
          <View style={{ marginTop: 18 }}>
            <ErrorNote message={rewards.error} onRetry={rewards.reload} />
          </View>
        ) : null}
        {note ? (
          <Txt accessibilityRole="alert" style={{ marginBottom: 14 }}>
            {noWidow(note)}
          </Txt>
        ) : null}

        {loading ? null : (
          <View style={{ gap: 12 }}>
            {holds.map((h, i) => (
              <Animated.View key={`h${h.id}`} entering={rise(cascade(i))}>
                <Held h={h} main={i === 0} />
              </Animated.View>
            ))}
            {ready.map((r, i) => (
              <Animated.View key={r.code} entering={rise(cascade(i + holds.length))}>
                <Code r={r} orange={i % 2 === 1} busy={busy === r.id} onUsed={() => setUsed(r, true)} />
              </Animated.View>
            ))}
          </View>
        )}

        {!loading && parcels.length ? (
          <>
            <Head>In the post</Head>
            <View style={{ gap: 10 }}>
              {parcels.map((p) => (
                <Parcel key={p.id} p={p} onAddress={() => setAddress(p)} />
              ))}
            </View>
          </>
        ) : null}

        {done.length ? (
          <>
            <Head>Used and gone</Head>
            <View style={{ gap: 10 }}>
              {done.map((r) => (
                <View key={r.code} style={s.line}>
                  <View style={{ flex: 1 }}>
                    <Txt style={{ fontFamily: fonts.bodyMedium, fontSize: 17, color: "#D8CCC5" }}>{noWidow(r.title ?? "")}</Txt>
                    <Txt style={s.sub}>{r.state === "used" ? (r.used_at ? `Used on ${date(r.used_at)}` : "Used") : r.code_expires_at ? `Ran out on ${date(r.code_expires_at)}` : "Ran out"}</Txt>
                  </View>
                  {r.state === "used" ? <Quiet label="Undo" hint="Puts it back with the rest of your codes" off={busy === r.id} onPress={() => setUsed(r, false)} /> : null}
                </View>
              ))}
            </View>
          </>
        ) : null}

        {none ? (
          <View style={{ marginTop: 6 }}>
            <Txt style={[s.lead, { marginTop: 0 }]}>{noWidow("Money off rackets, free grips and more. You win them by levelling up and finishing quests.")}</Txt>
            <View style={s.ghost} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
              <GiftIcon size={40} color="rgba(255,255,255,0.32)" />
              <View style={s.ghostLine} />
            </View>
            <Button label="See what's coming up" onPress={() => router.push("/level-road")} style={{ marginTop: 20 }} />
          </View>
        ) : null}
      </ScrollView>
      <BackButton onPress={() => (router.canGoBack() ? router.back() : router.replace("/me"))} />
      <Address
        key={address?.id ?? 0}
        p={address}
        onClose={() => setAddress(null)}
        onSaved={() => {
          setAddress(null);
          posted.reload();
        }}
      />
    </View>
  );
}

/** One code, on a ticket as big as the prize feels. */
function Code({ r, orange, busy, onUsed }: { r: Reward; orange: boolean; busy: boolean; onUsed: () => void }) {
  const [copied, setCopied] = useState(false);
  const ends = r.code_expires_at ? `Use by ${date(r.code_expires_at)}` : null;
  return (
    <View style={[s.ticket, { backgroundColor: orange ? colors.orangeHot : colors.sand }]}>
      <View style={{ paddingHorizontal: 22, paddingTop: 20, paddingBottom: 18 }}>
        <Txt style={{ fontFamily: fonts.bodySemi, color: INK }}>{r.retailer}</Txt>
        <Txt accessibilityRole="header" style={s.offer}>
          {noWidow(r.title ?? "")}
        </Txt>
        <Txt style={{ color: INK, lineHeight: 21 }}>{[r.details, ends].filter(Boolean).join(". ")}</Txt>
      </View>
      <View style={s.code}>
        <Txt selectable numberOfLines={1} adjustsFontSizeToFit style={{ flex: 1, fontFamily: fonts.bodySemi, fontSize: 23, letterSpacing: 0.6, color: INK }} accessibilityLabel={`Code ${r.code?.split("").join(" ")}`}>
          {r.code}
        </Txt>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={copied ? "Copied" : "Copy the code"}
          onPress={async () => {
            await Clipboard.setStringAsync(r.code!);
            tap("success");
            setCopied(true);
          }}
          style={({ pressed }) => [s.copy, { transform: [{ scale: pressed ? 0.96 : 1 }] }]}
        >
          <Txt style={{ fontFamily: fonts.bodySemi }}>{copied ? "Copied" : "Copy"}</Txt>
        </Pressable>
      </View>
      <View style={{ flexDirection: "row", justifyContent: "space-between", paddingHorizontal: 22, paddingBottom: r.terms ? 2 : 10 }}>
        {r.website_url ? <Quiet ink label="Go to the shop" onPress={() => Linking.openURL(r.website_url!).catch(() => {})} /> : <View />}
        <Quiet ink label="I've used it" off={busy} onPress={onUsed} />
      </View>
      {r.terms ? <Txt style={{ fontSize: 14, lineHeight: 19, color: INK, paddingHorizontal: 22, paddingBottom: 18 }}>{noWidow(r.terms)}</Txt> : null}
    </View>
  );
}

/** Prizes wait thirty days for a free player to go Pro. */
const HOLD = 30 * 86_400_000;

function Held({ h, main }: { h: HeldPrize; main: boolean }) {
  const [now] = useState(() => Date.now());
  const left = Math.max(0.02, Math.min(1, (new Date(h.holdUntil).getTime() - now) / HOLD));
  return (
    <View style={[s.held, !main && { backgroundColor: "#120E0D" }]}>
      {main ? (
        <>
          <Rising fill={0.96} tint={EMBER_TINT} />
          <Grain opacity={0.1} />
        </>
      ) : null}
      <Txt accessibilityRole="header" style={{ fontFamily: fonts.display, fontSize: main ? 31 : 23, lineHeight: main ? 34 : 27, letterSpacing: main ? -1.1 : -0.6 }}>
        {noWidow(h.title)}
      </Txt>
      <Txt style={{ color: "#F3E4DA", marginTop: 6 }}>{[h.retailer, h.level ? `from Level ${h.level}` : h.quest ? `from ${h.quest}` : null].filter(Boolean).join(", ")}</Txt>
      <View style={s.drain}>
        <View style={{ width: `${left * 100}%`, height: "100%", borderRadius: 5, backgroundColor: colors.white }} />
      </View>
      <Txt style={{ fontFamily: fonts.bodySemi }}>{`Held for another ${timeLeft(h.holdUntil)}`}</Txt>
      {main ? <Button label="Claim with Hunter Pro" onPress={() => router.push("/pro")} style={{ marginTop: 18, borderRadius: 28 }} /> : null}
    </View>
  );
}

function Parcel({ p, onAddress }: { p: Shipment; onAddress: () => void }) {
  const sub =
    p.status === "needs_address"
      ? "Tell us where to send it"
      : p.status === "shipped"
        ? p.shippedAt
          ? `Posted on ${date(p.shippedAt)}`
          : "On its way"
        : `Going to ${[p.line1, p.postcode].filter(Boolean).join(", ")}`;
  return (
    <View style={s.line}>
      <View style={s.disc}>
        <GiftIcon size={23} color={colors.black} />
      </View>
      <View style={{ flex: 1 }}>
        <Txt style={{ fontFamily: fonts.bodySemi, fontSize: 17, lineHeight: 22 }}>{noWidow(p.title)}</Txt>
        <Txt style={s.sub}>{sub}</Txt>
      </View>
      {p.status === "needs_address" ? <Quiet main label="Add" hint="Add your address" onPress={onAddress} /> : p.status === "address_given" ? <Quiet label="Change" hint="Change your address" onPress={onAddress} /> : null}
    </View>
  );
}

function Address({ p, onClose, onSaved }: { p: Shipment | null; onClose: () => void; onSaved: () => void }) {
  const [f, setF] = useState({ fullName: p?.fullName ?? "", line1: p?.line1 ?? "", line2: p?.line2 ?? "", town: p?.town ?? "", postcode: p?.postcode ?? "" });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(false);
  const ok = f.fullName.trim().length >= 2 && f.line1.trim().length >= 3 && f.town.trim().length >= 2 && f.postcode.trim().length >= 5;
  // With the keyboard up there's only room for the box being typed in.
  const { height: H } = useWindowDimensions();
  const [keys, setKeys] = useState(0);
  useEffect(() => {
    const on = Keyboard.addListener("keyboardDidShow", (e) => setKeys(e.endCoordinates.height));
    const off = Keyboard.addListener("keyboardDidHide", () => setKeys(0));
    return () => {
      on.remove();
      off.remove();
    };
  }, []);
  const save = async () => {
    if (!p) return;
    setBusy(true);
    setErr(false);
    try {
      if (!(await giveAddress(p.id, f))) throw new Error();
      tap("success");
      onSaved();
    } catch {
      setErr(true);
    } finally {
      setBusy(false);
    }
  };
  const field = (k: keyof typeof f, label: string, extra?: TextInputProps) => <Field label={label} value={f[k]} onChangeText={(v) => setF({ ...f, [k]: v })} {...extra} />;
  return (
    <Lift open={!!p} onClose={onClose} title="Where shall we send it?" done="Send it here" onDone={save} busy={busy} off={!ok}>
      <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} style={{ maxHeight: keys ? Math.max(96, Math.min(380, H - keys - 260)) : Math.min(380, H * 0.6), marginBottom: 12 }} contentContainerStyle={{ gap: 14 }}>
        {field("fullName", "Full name", { autoComplete: "name", textContentType: "name" })}
        {field("line1", "Address", { autoComplete: "address-line1", textContentType: "streetAddressLine1" })}
        {field("line2", "Second line, if you need it", { autoComplete: "address-line2", textContentType: "streetAddressLine2" })}
        {field("town", "Town or city", { textContentType: "addressCity" })}
        {field("postcode", "Postcode", { autoCapitalize: "characters", autoComplete: "postal-code", textContentType: "postalCode" })}
      </ScrollView>
      {keys && !err ? null : (
        <Txt accessibilityRole={err ? "alert" : undefined} style={{ color: err ? colors.white : "#CBBFB8", marginBottom: 12 }}>
          {noWidow(err ? "Couldn't save that. Check your signal and try again." : "UK addresses only. Just you and the PadelHunt team can see it.")}
        </Txt>
      )}
    </Lift>
  );
}

/** A small button that never competes with the ticket's own. */
function Quiet({ label, hint, ink, main, off, onPress }: { label: string; hint?: string; ink?: boolean; main?: boolean; off?: boolean; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={hint}
      disabled={off}
      hitSlop={{ left: 8, right: 8 }}
      onPress={() => {
        tap();
        onPress();
      }}
      style={({ pressed }) => [{ minHeight: 44, justifyContent: "center", opacity: off || pressed ? 0.6 : 1 }, !ink && { paddingHorizontal: 18, borderRadius: 22, backgroundColor: main ? colors.white : "rgba(255,255,255,0.12)" }]}
    >
      <Txt style={{ fontFamily: fonts.bodySemi, color: ink ? INK : main ? colors.black : colors.white }}>{label}</Txt>
    </Pressable>
  );
}

const s = StyleSheet.create({
  lead: { fontSize: 17, lineHeight: 24, color: "#EBD9CD", marginTop: 6, marginBottom: 20 },
  ticket: { borderRadius: 34, overflow: "hidden" },
  offer: { fontFamily: fonts.display, fontSize: 33, lineHeight: 35, letterSpacing: -1.3, color: INK, marginTop: 12, marginBottom: 10 },
  code: { flexDirection: "row", alignItems: "center", gap: 14, marginHorizontal: 22, paddingTop: 12, paddingBottom: 4, borderTopWidth: 2, borderStyle: "dashed", borderColor: "rgba(26,12,4,0.35)" },
  copy: { height: 48, paddingHorizontal: 22, borderRadius: 24, justifyContent: "center", backgroundColor: "#140500" },
  held: { borderRadius: 34, overflow: "hidden", padding: 22, backgroundColor: "#1C0A06" },
  drain: { height: 10, borderRadius: 5, backgroundColor: "rgba(255,255,255,0.2)", marginTop: 18, marginBottom: 10, overflow: "hidden" },
  line: { flexDirection: "row", alignItems: "center", gap: 14, minHeight: 72, borderRadius: 26, backgroundColor: "#120E0D", paddingVertical: 12, paddingHorizontal: 16 },
  disc: { width: 46, height: 46, borderRadius: 23, alignItems: "center", justifyContent: "center", backgroundColor: colors.sand },
  sub: { fontSize: 14.5, lineHeight: 19, color: "#CBBFB8", marginTop: 1 },
  ghost: { height: 150, borderRadius: 34, backgroundColor: "rgba(255,255,255,0.05)", alignItems: "center", justifyContent: "center" },
  ghostLine: { position: "absolute", left: 22, right: 22, bottom: 44, borderTopWidth: 2, borderStyle: "dashed", borderColor: "rgba(255,255,255,0.16)" },
});
