import { LinearGradient } from "expo-linear-gradient";
import { router, useLocalSearchParams } from "expo-router";
import { useRef, useState, type ReactNode, type Ref } from "react";
import { Image, KeyboardAvoidingView, Pressable, ScrollView, StyleSheet, TextInput, View, type TextInputProps } from "react-native";
import Animated from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { authMessage } from "@/lib/auth";
import { env } from "@/lib/env";
import { afterSignIn, useSocialSignIn } from "@/lib/social-auth";
import { supabase } from "@/lib/supabase";
import type { InputRef } from "@/ui/Field";
import { Close } from "@/ui/icons";
import { Button, Txt, tap } from "@/ui/kit";
import { Glass } from "@/ui/light";
import { fade, rise } from "@/ui/motion";
import { noWidow } from "@/ui/quest";
import { SocialButtons } from "@/ui/SocialButtons";
import { Wordmark } from "@/ui/Wordmark";
import { colors, fonts, radius } from "@/theme";

/** hello: Google or Apple first. in and up: email, for coming back and for joining. */
type Mode = "hello" | "in" | "up";

/**
 * Signing in, on glass over the same photo as the welcome. Apple and Google show once they're set up
 * (EXPO_PUBLIC_AUTH_PROVIDERS="apple,google" and each provider turned on in Supabase); until then it opens on email.
 */
export default function SignIn() {
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ mode?: string; reason?: string; from?: string }>();
  const scanned = params.reason === "scan";
  const after = (id: string) => afterSignIn(id, params.from === "welcome");
  const social = useSocialSignIn(after);
  const hasSocial = social.appleOk || social.googleOk;
  const [picked, setView] = useState<Mode | null>(params.mode === "up" ? "up" : null);
  // Someone who scanned a stand before joining is most likely new.
  const view = picked ?? (hasSocial ? "hello" : scanned ? "up" : "in");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [shown, setShown] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState<null | "confirm" | "reset">(null);
  const pw = useRef<InputRef>(null);

  const submit = async () => {
    setError(null);
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) return setError("Enter your email address.");
    if (password.length < 7) return setError("Use at least 7 characters for your password.");
    setBusy(true);
    try {
      if (view === "in") {
        const { data, error: e } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
        if (e) return setError(authMessage(e));
        if (data.user) await after(data.user.id);
      } else {
        const { data, error: e } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: { emailRedirectTo: env.siteUrl },
        });
        if (e) return setError(authMessage(e));
        if (data.session && data.user) await after(data.user.id);
        else setSent("confirm");
      }
    } finally {
      setBusy(false);
    }
  };

  const forgot = async () => {
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) return setError("Enter your email first, then tap Forgot password.");
    setBusy(true);
    const { error: e } = await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: `${env.siteUrl}/auth/callback?next=/account/password`,
    });
    setBusy(false);
    if (e) setError(authMessage(e));
    else setSent("reset");
  };

  const close = () => (router.canGoBack() ? router.back() : router.replace("/"));
  const swap = (v: Mode) => {
    tap();
    setError(null);
    setView(v);
  };

  const title = sent ? "Check your inbox" : scanned && view !== "in" ? "Keep this coin" : view === "hello" ? "Welcome back" : view === "in" ? "Sign in" : "Join the hunt";
  const body = sent
    ? sent === "confirm"
      ? `We've sent a link to ${email.trim()}. Tap it, then come back here and sign in.`
      : `We've sent a link to ${email.trim()} to pick a new password.`
    : scanned && view !== "in"
      ? "Join and this club is yours straight away."
      : view === "hello"
        ? "Your clubs and coins\nare where you left them."
        : null;

  return (
    <View style={{ flex: 1, backgroundColor: colors.black }}>
      <Animated.View entering={fade(0, 500)} style={StyleSheet.absoluteFill} pointerEvents="none">
        <Image source={require("../../assets/welcome/court.jpg")} style={{ width: "100%", height: "100%" }} resizeMode="cover" alt="" />
        <LinearGradient colors={["rgba(0,0,0,0.45)", "rgba(0,0,0,0)", "rgba(5,4,4,0.5)", colors.black]} locations={[0, 0.3, 0.7, 1]} style={StyleSheet.absoluteFill} />
      </Animated.View>
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
        <ScrollView keyboardShouldPersistTaps="handled" bounces={false} contentContainerStyle={{ flexGrow: 1, justifyContent: "space-between", paddingTop: insets.top + 12, paddingBottom: Math.max(insets.bottom, 10), gap: 30 }}>
          <View style={s.top}>
            <Wordmark width={184} />
            <Pressable onPress={close} accessibilityRole="button" accessibilityLabel="Close" hitSlop={8}>
              <Glass radius={23} style={s.close}>
                <Close color={colors.white} size={22} />
              </Glass>
            </Pressable>
          </View>
          <Animated.View entering={rise(80)} style={{ marginHorizontal: 10 }}>
            <Glass radius={44} style={s.panel}>
              <Animated.View key={sent ?? view} entering={fade(0, 300)}>
                <Txt v="display" accessibilityRole="header" style={{ fontSize: 31 }}>
                  {title}
                </Txt>
                {body ? (
                  <Txt style={s.body} accessibilityLiveRegion="polite">
                    {noWidow(body)}
                  </Txt>
                ) : null}
                <View style={{ height: 24 }} />
                {sent ? (
                  <Button
                    label="Back to sign in"
                    onPress={() => {
                      setSent(null);
                      swap("in");
                    }}
                  />
                ) : view === "hello" ? (
                  <>
                    <SocialButtons social={social} emailLabel="Use my email" onEmail={() => swap(scanned ? "up" : "in")} />
                    {scanned ? null : <Alt label="I'm new here" onPress={() => swap("up")} />}
                  </>
                ) : (
                  <>
                    <Box label="Email" value={email} onChangeText={setEmail} autoCapitalize="none" autoComplete="email" keyboardType="email-address" textContentType="emailAddress" returnKeyType="next" onSubmitEditing={() => pw.current?.focus()} />
                    <Box
                      inputRef={pw}
                      label="Password"
                      value={password}
                      onChangeText={setPassword}
                      secureTextEntry={!shown}
                      autoComplete={view === "in" ? "current-password" : "new-password"}
                      textContentType={view === "in" ? "password" : "newPassword"}
                      returnKeyType="go"
                      onSubmitEditing={submit}
                      placeholder={view === "up" ? "7 or more characters" : undefined}
                      end={
                        <Pressable onPress={() => setShown((v) => !v)} accessibilityRole="button" accessibilityLabel={shown ? "Hide password" : "Show password"} style={s.show}>
                          <Txt style={{ fontFamily: fonts.bodySemi, fontSize: 15 }}>{shown ? "Hide" : "Show"}</Txt>
                        </Pressable>
                      }
                    />
                    {error ? (
                      <Txt style={{ marginBottom: 12 }} accessibilityLiveRegion="polite">
                        {error}
                      </Txt>
                    ) : null}
                    <Button label={view === "in" ? "Sign in" : "Create my account"} busy={busy} onPress={submit} style={{ marginTop: 6 }} />
                    {view === "in" ? (
                      <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
                        <Alt label="I forgot my password" onPress={forgot} />
                        <Alt label="I'm new here" onPress={() => swap("up")} />
                      </View>
                    ) : (
                      <>
                        <Alt label="I have an account" onPress={() => swap("in")} />
                        <Txt v="small" style={{ textAlign: "center", color: "#CFC5BF" }}>{"By joining you agree to our terms\nand privacy policy."}</Txt>
                      </>
                    )}
                  </>
                )}
              </Animated.View>
            </Glass>
          </Animated.View>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

function Alt({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={s.alt}>
      <Txt style={{ fontFamily: fonts.bodySemi }}>{label}</Txt>
    </Pressable>
  );
}

/** A field with its name inside, above what you type. */
function Box({ label, inputRef, end, ...rest }: TextInputProps & { label: string; inputRef?: Ref<InputRef>; end?: ReactNode }) {
  return (
    <View style={s.box}>
      <View style={{ flex: 1 }}>
        <Txt style={{ fontSize: 13, lineHeight: 17, color: "#CFC5BF", marginLeft: 18, marginTop: 9 }}>{label}</Txt>
        <TextInput ref={inputRef} placeholderTextColor="#A79D97" accessibilityLabel={label} {...rest} style={s.input} />
      </View>
      {end}
    </View>
  );
}

const s = StyleSheet.create({
  top: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingLeft: 24, paddingRight: 16 },
  close: { width: 46, height: 46, alignItems: "center", justifyContent: "center" },
  panel: { paddingHorizontal: 22, paddingTop: 32, paddingBottom: 16 },
  body: { fontSize: 17, lineHeight: 24, color: "#E3D8D1", marginTop: 10 },
  alt: { height: 50, marginTop: 4, alignItems: "center", justifyContent: "center" },
  box: { height: 66, borderRadius: radius.md, backgroundColor: "rgba(255,255,255,0.09)", marginBottom: 12, flexDirection: "row", alignItems: "center" },
  input: { flex: 1, color: colors.white, fontFamily: fonts.bodyMedium, fontSize: 17, paddingHorizontal: 18, paddingVertical: 0 },
  show: { height: 66, paddingHorizontal: 18, justifyContent: "center" },
});
