import { useState } from "react";
import { Pressable, StyleSheet, TextInput, View } from "react-native";
import { useAuth } from "@/lib/auth";
import { getMyReview, submitReview, useLoad, type ReviewInput } from "@/lib/data";
import { colors, fonts, radius } from "@/theme";
import { Star } from "./club";
import { Txt, tap } from "./kit";
import { Lift } from "./Lift";

const SAYS = ["", "Not for me", "It was OK", "Good", "Really good", "I'd go back tomorrow"];
const PARTS = [
  ["courts", "Courts"],
  ["facilities", "Facilities"],
  ["atmosphere", "Atmosphere"],
  ["value", "Value"],
] as const;
const BLANK: ReviewInput = { overall: 0, courts: null, facilities: null, atmosphere: null, value: null, body: "" };

/** Rate a Gold club you've scanned at. Starts from your last review, if there is one. */
export function RateLift({
  clubId,
  slug,
  club,
  open,
  onClose,
  onPosted,
}: {
  clubId: number;
  slug: string;
  club: string;
  open: boolean;
  onClose: () => void;
  onPosted: () => void;
}) {
  const { session } = useAuth();
  const uid = session?.user.id ?? null;
  const mine = useLoad(async () => (uid && open ? getMyReview(clubId, uid) : null), [uid, clubId, open]);
  const [edit, setEdit] = useState<ReviewInput | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [held, setHeld] = useState(false);
  const m = mine.data;
  const r: ReviewInput = edit ?? (m ? { overall: m.overall, courts: m.courts, facilities: m.facilities, atmosphere: m.atmosphere, value: m.value, body: m.body ?? "" } : BLANK);

  const close = () => {
    onClose();
    setHeld(false);
    setMsg(null);
  };
  const send = async () => {
    setBusy(true);
    setMsg(null);
    try {
      const res = await submitReview(slug, r);
      tap("success");
      setEdit(null);
      onPosted();
      if (res.status === "held") setHeld(true);
      else close();
    } catch (e) {
      setMsg(e instanceof Error ? e.message : "Couldn't post that. Try again.");
    } finally {
      setBusy(false);
    }
  };

  if (held)
    return (
      <Lift open={open} onClose={close} title="Thanks for that" done="Done">
        <Txt style={{ fontSize: 17, lineHeight: 24, marginTop: -8, marginBottom: 18 }}>Our team gives your review a quick check, then it goes on the page.</Txt>
      </Lift>
    );
  return (
    <Lift open={open} onClose={close} title={SAYS[r.overall] || `How was ${club}?`} done={m ? "Update review" : "Post review"} onDone={send} busy={busy} off={r.overall < 1}>
      <View style={{ flexDirection: "row", justifyContent: "space-between", marginBottom: 16 }} accessibilityRole="radiogroup" accessibilityLabel="Your rating">
        {[1, 2, 3, 4, 5].map((n) => (
          <Pressable
            key={n}
            hitSlop={6}
            accessibilityRole="radio"
            accessibilityState={{ checked: r.overall === n }}
            accessibilityLabel={`${n} star${n === 1 ? "" : "s"}. ${SAYS[n]}`}
            onPress={() => {
              tap(n === 5 ? "medium" : "light");
              setEdit({ ...r, overall: n });
            }}
          >
            <Star size={52} color={n <= r.overall ? colors.white : "rgba(255,255,255,0.16)"} />
          </Pressable>
        ))}
      </View>
      {PARTS.map(([key, label]) => (
        <View key={key} style={s.part}>
          <Txt style={{ fontSize: 17, width: 108 }}>{label}</Txt>
          <View style={{ flex: 1, flexDirection: "row" }} accessibilityRole="radiogroup" accessibilityLabel={label}>
            {[1, 2, 3, 4, 5].map((n) => (
              <Pressable
                key={n}
                accessibilityRole="radio"
                accessibilityState={{ checked: r[key] === n }}
                accessibilityLabel={`${label}, ${n} of 5`}
                onPress={() => {
                  tap();
                  setEdit({ ...r, [key]: r[key] === n ? null : n });
                }}
                style={{ flex: 1, height: 44, justifyContent: "center", paddingHorizontal: 2.5 }}
              >
                <View style={{ height: 10, borderRadius: 5, backgroundColor: n <= (r[key] ?? 0) ? colors.white : "rgba(255,255,255,0.18)" }} />
              </Pressable>
            ))}
          </View>
        </View>
      ))}
      <TextInput
        value={r.body}
        onChangeText={(body) => setEdit({ ...r, body })}
        placeholder="What should other hunters know?"
        placeholderTextColor={colors.grey}
        accessibilityLabel="Your review, if you want to add one"
        multiline
        maxLength={1500}
        style={s.words}
      />
      {msg ? (
        <Txt accessibilityRole="alert" style={{ marginBottom: 10 }}>
          {msg}
        </Txt>
      ) : null}
    </Lift>
  );
}

const s = StyleSheet.create({
  part: { flexDirection: "row", alignItems: "center", minHeight: 44 },
  words: {
    minHeight: 76,
    maxHeight: 130,
    padding: 14,
    marginTop: 10,
    marginBottom: 14,
    borderRadius: radius.md,
    backgroundColor: "rgba(255,255,255,0.08)",
    color: colors.white,
    fontFamily: fonts.body,
    fontSize: 17,
    textAlignVertical: "top",
  },
});
