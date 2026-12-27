import * as AppleAuthentication from "expo-apple-authentication";
import * as Linking from "expo-linking";
import { router } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { useEffect, useState } from "react";
import { Platform } from "react-native";
import { authMessage } from "./auth";
import { authReturn } from "./auth-return";
import { getProfile } from "./data";
import { env } from "./env";
import { setPrefs } from "./prefs";
import { clearPendingScan, collect, pendingScan } from "./scanflow";
import { supabase } from "./supabase";

/**
 * Where a player goes once signed in. A new account has no username yet, so it carries on with the
 * welcome (Home town, Make your hunter, Free or Pro), which marks itself done at the end. A returning player goes back to where they were.
 */
export async function afterSignIn(userId: string, fromWelcome = false) {
  const profile = await getProfile(userId).catch(() => null);
  const scan = pendingScan();
  if (!profile?.handle) {
    router.replace({ pathname: "/home-town", params: { first: "1" } });
    return;
  }
  await setPrefs({ introDone: true, guest: false });
  if (scan) {
    clearPendingScan();
    await collect(scan.slug, scan.code);
    return;
  }
  // A returning player has already been through the first map visit on some phone.
  await setPrefs({ tourDone: true, locAsked: true });
  if (router.canGoBack() && !fromWelcome) return router.back();
  if (router.canDismiss()) router.dismissAll();
  router.replace("/home");
}

/**
 * Apple (iOS, native sheet) and Google (Supabase's hosted page in an in-app browser). Each shows only
 * once it's set up: EXPO_PUBLIC_AUTH_PROVIDERS="apple,google" and the provider turned on in Supabase.
 */
export function useSocialSignIn(onUser: (userId: string) => Promise<void> = (id) => afterSignIn(id)) {
  const [appleOk, setAppleOk] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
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
      if (data.user) await onUser(data.user.id);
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
      if (out.data.user) await onUser(out.data.user.id);
    } finally {
      setBusy(false);
    }
  };

  return { appleOk, googleOk, apple, google, busy, error, setError };
}
