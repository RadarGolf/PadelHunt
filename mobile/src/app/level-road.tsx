import { router } from "expo-router";
import { useRef, useState, type ComponentRef, type ReactNode } from "react";
import { Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAuth } from "@/lib/auth";
import { defaultLook, getLevelItems, getWardrobe, type Item, type Wardrobe } from "@/lib/character";
import { getLevelRoad, getPlayer, getPro, getScanXp, timeLeft, useLoad, type RoadStep } from "@/lib/data";
import { Character, ItemArt } from "@/ui/Character";
import { BackButton } from "@/ui/club";
import { Button, ErrorNote, Loading, Txt, tap } from "@/ui/kit";
import { Pool } from "@/ui/light";
import { EASE } from "@/ui/motion";
import { noWidow } from "@/ui/quest";
import { Ticket } from "@/ui/Ticket";
import { colors, fonts } from "@/theme";

const n = (x: number) => x.toLocaleString("en-GB");
/** Where the line runs, from the left of the page. */
const RAIL = 49;
const TOP = 110;

/** The climb: every level, lit up to where you stand. It opens on you, with what's next above. */
export default function LevelRoad() {
  const insets = useSafeAreaInsets();
  const { width: W, height: H } = useWindowDimensions();
  const reduce = useReducedMotion();
  const { session } = useAuth();
  const uid = session?.user.id;
  const data = useLoad(async () => {
    if (!uid) return null;
    const [road, player, pro, xp, wardrobe, items] = await Promise.all([
      getLevelRoad(),
      getPlayer(uid),
      getPro().catch(() => null),
      getScanXp(),
      getWardrobe(uid).catch(() => null),
      getLevelItems().catch(() => new Map<number, number[]>()),
    ]);
    return { road, player, pro: !!pro?.pro, xp: xp.first * (pro?.pro ? pro.multiplier : 1), wardrobe, items };
  }, [uid]);

  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const [me, setMe] = useState<number | null>(null);
  const seen = useSharedValue(0);
  const appear = useAnimatedStyle(() => ({ opacity: seen.value }));
  const placed = useRef(false);
  const place = (y: number) => {
    setMe(y);
    if (placed.current) return;
    placed.current = true;
    scroll.current?.scrollTo({ y: Math.max(0, y + insets.top + TOP - H * 0.5), animated: false });
    seen.set(withTiming(1, { duration: reduce ? 0 : 420, easing: EASE }));
  };

  const d = data.data;
  const steps = d ? [...d.road].reverse() : [];
  const level = d?.player?.level ?? d?.road.filter((x) => x.reached).at(-1)?.level ?? 1;
  const toGo = d?.player?.nextXp != null ? Math.max(0, d.player.nextXp - d.player.xp) : null;
  const look = d?.wardrobe ? defaultLook(d.wardrobe) : null;

  return (
    <View style={{ flex: 1, backgroundColor: colors.black }}>
      {data.error && !d ? (
        <View style={{ padding: 16, paddingTop: insets.top + 76 }}>
          <ErrorNote message={data.error} onRetry={data.reload} />
        </View>
      ) : !steps.length ? (
        <View style={{ paddingTop: H * 0.4 }}>{data.loading ? <Loading /> : null}</View>
      ) : (
        <Animated.View style={[{ flex: 1 }, appear]}>
          <ScrollView ref={scroll} showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingTop: insets.top + TOP, paddingBottom: insets.bottom + 120 }}>
            <View>
              <View style={[s.rail, { top: 26, backgroundColor: colors.panel2 }]} />
              {me != null ? (
                <>
                  <Pool colour="#F16001" strength={0.55} width={W * 1.5} height={420} style={{ left: RAIL - W * 0.75, top: me - 170 }} />
                  <Pool colour="#F16001" strength={0.34} width={150} height={1500} style={{ left: RAIL - 75, top: me - 300 }} />
                  <LinearGradient colors={["#FFC08A", "#F16001", "#C10801"]} locations={[0, 0.14, 1]} style={[s.rail, { top: me + 38 }]} />
                </>
              ) : null}
              {steps.map((x) => {
                const here = x.level === level;
                const items = (d!.items.get(x.level) ?? []).flatMap((id) => d!.wardrobe?.byId.get(id) ?? []).filter((i) => !look || fits(i, d!.wardrobe!, look.body));
                return (
                  <View
                    key={x.level}
                    style={[s.step, here && { marginTop: 10, marginBottom: 18 }]}
                    onLayout={here ? (e) => place(e.nativeEvent.layout.y) : undefined}
                  >
                    {here ? (
                      <View style={s.me} accessible accessibilityLabel={`You're here, level ${level}`}>
                        <LinearGradient colors={["#FFB070", "#F16001"]} style={StyleSheet.absoluteFill} />
                        {d!.wardrobe && look ? <Character wardrobe={d!.wardrobe} look={look} width={76} crop="head" /> : <Txt style={s.number}>{level}</Txt>}
                        <View style={s.ring} />
                      </View>
                    ) : (
                      <View style={[s.node, x.reached && { backgroundColor: colors.orange }]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
                        <Txt style={[s.number, { color: x.reached ? colors.black : "#CBBFB8" }]}>{x.level}</Txt>
                      </View>
                    )}
                    <View style={{ flex: 1, paddingTop: here ? 4 : 2, minHeight: 52, justifyContent: x.reached && !here && !x.prize && !items.length ? "center" : "flex-start" }}>
                      {here ? (
                        <>
                          <Txt accessibilityRole="header" style={{ fontFamily: fonts.display, fontSize: 36, lineHeight: 40, letterSpacing: -1.4 }}>{`Level ${level}`}</Txt>
                          <Txt style={{ fontSize: 17, lineHeight: 23, color: "#EBD9CD", marginTop: 3 }}>
                            {noWidow(toGo == null ? "You've reached the top." : `${n(toGo)} XP to go. One new club gives you ${n(Math.round(d!.xp))}.`)}
                          </Txt>
                          {!d!.pro ? <Button kind="secondary" label="Win prizes with Pro" onPress={() => router.push("/pro")} style={{ height: 50, borderRadius: 25, marginTop: 16, alignSelf: "flex-start" }} /> : null}
                        </>
                      ) : (
                        <>
                          <Txt accessibilityRole="header" style={{ fontFamily: fonts.display, fontSize: 21, lineHeight: 26, letterSpacing: -0.4, paddingTop: x.reached ? 11 : 0 }}>{`Level ${x.level}`}</Txt>
                          {x.reached ? null : (
                            <Txt style={{ fontSize: 15.5, lineHeight: 20, color: "#CBBFB8" }}>{`${n(x.xp_required)} XP${x.coins ? `, pays ${n(x.coins)} coins` : ""}`}</Txt>
                          )}
                        </>
                      )}
                      {x.prize ? <Prize step={x} pro={d!.pro} /> : null}
                      {items.map((i) => (
                        <Won key={i.id} name={i.name} sub={d!.wardrobe!.owned.has(i.id) || (x.reached && d!.pro) ? "In your wardrobe" : d!.pro ? "For your hunter" : "With Hunter Pro"} onPress={d!.wardrobe!.owned.has(i.id) ? () => router.push("/character") : undefined}>
                          {look ? <ItemArt wardrobe={d!.wardrobe!} look={look} item={i} size={62} /> : null}
                        </Won>
                      ))}
                    </View>
                  </View>
                );
              })}
            </View>
          </ScrollView>
          <LinearGradient pointerEvents="none" colors={[colors.black, `${colors.black}00`]} locations={[0.45, 1]} style={{ position: "absolute", left: 0, right: 0, top: 0, height: insets.top + TOP }} />
        </Animated.View>
      )}
      <BackButton onPress={() => (router.canGoBack() ? router.back() : router.replace("/me"))} />
    </View>
  );
}

/** Made for this hunter's body, or for anyone. */
const fits = (i: Item, w: Wardrobe, body: number) => !i.gender || i.gender === w.byId.get(body)?.gender;

function Prize({ step, pro }: { step: RoadStep; pro: boolean }) {
  const p = step.prize!;
  const go = (to: "/rewards" | "/pro") => () => router.push(to);
  const say =
    p.state === "claimed"
      ? "In your Rewards"
      : p.state === "held"
        ? `Held for you, ${timeLeft(p.hold_until!)} left`
        : p.state === "missed"
          ? "This one has gone"
          : `From ${p.retailer}`;
  const mine = p.state === "locked" && pro;
  return (
    <View style={{ marginTop: 12 }}>
      <Ticket
        title={p.title}
        from={say}
        held={!mine}
        ground={colors.black}
        action={p.state === "claimed" ? "See it" : pro || p.state === "missed" ? undefined : p.state === "held" ? "Claim it" : "Go Pro"}
        onPress={p.state === "claimed" ? go("/rewards") : pro || p.state === "missed" ? undefined : go("/pro")}
      />
    </View>
  );
}

function Won({ name, sub, onPress, children }: { name: string; sub: string; onPress?: () => void; children: ReactNode }) {
  return (
    <Pressable
      disabled={!onPress}
      accessibilityRole={onPress ? "button" : undefined}
      accessibilityLabel={`${name}. ${sub}`}
      onPress={() => {
        tap();
        onPress?.();
      }}
      style={({ pressed }) => [s.won, { transform: [{ scale: pressed ? 0.98 : 1 }] }]}
    >
      <View style={{ borderRadius: 18, overflow: "hidden", backgroundColor: "rgba(255,255,255,0.06)" }}>{children}</View>
      <View style={{ flex: 1 }}>
        <Txt style={{ fontFamily: fonts.bodySemi, fontSize: 17, lineHeight: 21, letterSpacing: -0.2 }} numberOfLines={2}>
          {name}
        </Txt>
        <Txt style={{ fontSize: 14.5, lineHeight: 19, color: "#CBBFB8" }}>{sub}</Txt>
      </View>
    </Pressable>
  );
}

const s = StyleSheet.create({
  rail: { position: "absolute", left: RAIL - 4, width: 8, bottom: 0, borderRadius: 4 },
  step: { flexDirection: "row", gap: 18, paddingRight: 18, paddingBottom: 36, alignItems: "flex-start" },
  node: { width: 52, height: 52, marginLeft: RAIL - 26, marginRight: 12, borderRadius: 26, alignItems: "center", justifyContent: "center", backgroundColor: colors.panel2 },
  number: { fontFamily: fonts.bodySemi, fontSize: 20, lineHeight: 26 },
  me: { width: 76, height: 76, marginLeft: RAIL - 38, borderRadius: 38, overflow: "hidden", alignItems: "center", justifyContent: "center" },
  ring: { ...StyleSheet.absoluteFill, borderRadius: 38, borderWidth: 4, borderColor: colors.white },
  won: { flexDirection: "row", alignItems: "center", gap: 14, marginTop: 12, borderRadius: 26, backgroundColor: "#120E0D", padding: 9, paddingRight: 16 },
});
