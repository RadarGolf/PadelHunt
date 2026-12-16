import * as AppleAuthentication from "expo-apple-authentication";
import * as Linking from "expo-linking";
import { router, useLocalSearchParams } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { useEffect, useRef, useState } from "react";
import { Image, KeyboardAvoidingView, Platform, Pressable, ScrollView, View } from "react-native";
import Animated from "react-native-reanimated";
import { Settle, Sheen, rise } from "@/ui/motion";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { authMessage } from "@/lib/auth";
import { authReturn } from "@/lib/auth-return";
import { env } from "@/lib/env";
import { getProfile } from "@/lib/data";
import { setPrefs } from "@/lib/prefs";
import { clearPendingScan, collect, pendingScan } from "@/lib/scanflow";
import { supabase } from "@/lib/supabase";
import { QuestCoin } from "@/ui/coin";
import { Field, type InputRef } from "@/ui/Field";
import { Close } from "@/ui/icons";
import { Button, Kicker, Panel, Txt } from "@/ui/kit";
import { colors, fonts } from "@/theme";

/**
 * Email + password, plus Apple and Google once they're set up
 * (EXPO_PUBLIC_AUTH_PROVIDERS="apple,google" and each provider turned on in Supabase).
 */
export default function SignIn() {
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ mode?: string; reason?: string }>();
  const [mode, setMode] = useState<"in" | "up">(params.mode === "up" ? "up" : "in");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState<null | "confirm" | "reset">(null);
  const pw = useRef<InputRef>(null);

  const after = async (userId: string) => {
    await setPrefs({ introDone: true, guest: false });
    const profile = await getProfile(userId).catch(() => null);
    const scan = pendingScan();
    if (!profile?.handle) {
      router.replace("/home-town");
      return;
    }
    if (scan) {
      clearPendingScan();
      await collect(scan.slug, scan.code);
      return;
    }
    if (router.canGoBack()) router.back();
    else router.replace("/map");
  };

  const submit = async () => {
    setError(null);
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) return setError("Enter your email address.");
    if (password.length < 7) return setError("Use at least 7 characters for your password.");
    setBusy(true);
    try {
      if (mode === "in") {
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

  // Apple: iOS only, native sheet. Google: Supabase's hosted page in an in-app browser.
  const [appleOk, setAppleOk] = useState(false);
  useEffect(() => {
    if (Platform.OS === "ios" && env.authProviders.includes("apple")) {
      AppleAuthentication.isAvailableAsync().then(setAppleOk).catch(() => {});
    }
  }, []);
  const googleOk = env.authProviders.includes("google") && Platform.OS !== "web";

  const apple = async () => {
    setError(null);
    try {
      const cred = await AppleAuthentication.signInAsync({
        requestedScopes: [AppleAuthentication.AppleAuthenticationScope.EMAIL],
      });
      if (!cred.identityToken) return setError("Apple didn't send a sign-in. Try again.");
      setBusy(true);
      const { data, error: e } = await supabase.auth.signInWithIdToken({ provider: "apple", token: cred.identityToken });
      if (e) return setError(authMessage(e));
      if (data.user) await after(data.user.id);
    } catch (e) {
      if ((e as { code?: string }).code !== "ERR_REQUEST_CANCELED") setError("Apple sign-in didn't work. Try again.");
    } finally {
      setBusy(false);
    }
  };

  const google = async () => {
    setError(null);
    setBusy(true);
    try {
      const redirectTo = Linking.createURL("auth");
      const { data, error: e } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: { redirectTo, skipBrowserRedirect: true },
      });
      if (e || !data.url) return setError(authMessage(e) ?? "Google sign-in isn't ready yet.");
      const res = await WebBrowser.openAuthSessionAsync(data.url, redirectTo);
      if (res.type !== "success") return;
      const back = authReturn(res.url);
      if (!back) return setError("Google sign-in didn't finish. Try again.");
      if ("error" in back) return setError("Google sign-in didn't work. Try again.");
      const out = "code" in back ? await supabase.auth.exchangeCodeForSession(back.code) : await supabase.auth.setSession(back);
      if (out.error) return setError(authMessage(out.error));
      if (out.data.user) await after(out.data.user.id);
    } finally {
      setBusy(false);
    }
  };

  const close = () => (router.canGoBack() ? router.back() : router.replace("/map"));

  return (
    <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1, backgroundColor: colors.black }}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingTop: insets.top + 12, paddingBottom: insets.bottom + 24, paddingHorizontal: 20, gap: 18 }}>
        <Pressable onPress={close} accessibilityRole="button" accessibilityLabel="Close" hitSlop={14} style={{ alignSelf: "flex-end" }}>
          <Close color={colors.white} />
        </Pressable>
        <View style={{ alignItems: "center", gap: 12 }}>
          <Settle>
            {params.reason === "scan" ? (
              <QuestCoin slug="first-club" size={96} />
            ) : (
              <View style={{ width: 88, height: 90, alignItems: "center", justifyContent: "center" }}>
                <Image source={require("../../assets/logo-orange.png")} style={{ width: 88, height: 90 }} resizeMode="contain" accessibilityLabel="PadelHunt" />
                <Sheen size={88} delay={500} />
              </View>
            )}
          </Settle>
          <Animated.View entering={rise(80)}>
          <Txt v="display" style={{ textAlign: "center" }}>
            {params.reason === "scan" ? "Keep this coin" : mode === "in" ? "Welcome back" : "Join the hunt"}
          </Txt>
          <Txt v="small" style={{ textAlign: "center" }}>
            {params.reason === "scan"
              ? "Sign in or make an account and we'll bag this club for you straight away."
              : "Your clubs, coins and quests, saved to your account."}
          </Txt>
          </Animated.View>
        </View>

        {sent ? (
          <Panel glow style={{ gap: 8 }}>
            <Kicker>Check your inbox</Kicker>
            <Txt>
              {sent === "confirm"
                ? `We've sent a link to ${email.trim()}. Tap it to confirm, then come back here and sign in.`
                : `We've sent a password reset link to ${email.trim()}.`}
            </Txt>
            <Button kind="secondary" label="Back to sign in" onPress={() => { setSent(null); setMode("in"); }} />
          </Panel>
        ) : (
          <Animated.View entering={rise(160)} style={{ gap: 18 }}>
            {appleOk || googleOk ? (
              <View style={{ gap: 10 }}>
                {appleOk ? (
                  <AppleAuthentication.AppleAuthenticationButton
                    buttonType={AppleAuthentication.AppleAuthenticationButtonType.CONTINUE}
                    buttonStyle={AppleAuthentication.AppleAuthenticationButtonStyle.WHITE}
                    cornerRadius={14}
                    style={{ height: 52 }}
                    onPress={apple}
                  />
                ) : null}
                {googleOk ? <Button kind="secondary" label="Continue with Google" busy={busy} onPress={google} /> : null}
                <Txt v="small" style={{ textAlign: "center" }}>or use your email</Txt>
              </View>
            ) : null}
            <View style={{ flexDirection: "row", gap: 8 }}>
              {(["in", "up"] as const).map((m) => (
                <Pressable
                  key={m}
                  onPress={() => { setMode(m); setError(null); }}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: mode === m }}
                  style={{ flex: 1, height: 44, borderRadius: 12, alignItems: "center", justifyContent: "center", backgroundColor: mode === m ? colors.panel2 : "transparent", borderWidth: 1, borderColor: mode === m ? colors.orange : colors.line }}
                >
                  <Txt style={{ fontFamily: fonts.bodySemi }}>{m === "in" ? "Sign in" : "New account"}</Txt>
                </Pressable>
              ))}
            </View>
            <Field label="Email" value={email} onChangeText={setEmail} autoCapitalize="none" autoComplete="email" keyboardType="email-address" textContentType="emailAddress" returnKeyType="next" onSubmitEditing={() => pw.current?.focus()} placeholder="you@example.com" />
            <Field inputRef={pw} label="Password" value={password} onChangeText={setPassword} secureTextEntry autoComplete={mode === "in" ? "current-password" : "new-password"} textContentType={mode === "in" ? "password" : "newPassword"} returnKeyType="go" onSubmitEditing={submit} placeholder="7 or more characters" />
            {error ? <Txt style={{ color: "#FF8A65" }} accessibilityLiveRegion="polite">{error}</Txt> : null}
            <Button label={mode === "in" ? "Sign in" : "Create account"} busy={busy} onPress={submit} />
            {mode === "in" ? <Button kind="ghost" label="Forgot password?" onPress={forgot} /> : (
              <Txt v="small" style={{ textAlign: "center" }}>By joining you agree to the PadelHunt terms and privacy policy.</Txt>
            )}
          </Animated.View>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
