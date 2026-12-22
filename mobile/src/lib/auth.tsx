import type { Session } from "@supabase/supabase-js";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { savedSession, supabase } from "./supabase";

type AuthState = { session: Session | null; ready: boolean };
const AuthContext = createContext<AuthState>({ session: null, ready: false });

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState>({ session: null, ready: false });
  useEffect(() => {
    let live = true;
    // The saved sign-in counts straight away. Refreshing it can take a while, or fail, when there's no signal,
    // and that mustn't send a signed-in player back to the welcome.
    const settle = async (session: Session | null) => {
      const s = session ?? (await savedSession());
      if (live) setState({ session: s, ready: true });
    };
    settle(null);
    supabase.auth
      .getSession()
      .then(({ data }) => settle(data.session))
      .catch(() => settle(null));
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_OUT") setState({ session: null, ready: true });
      else settle(session);
    });
    return () => {
      live = false;
      data.subscription.unsubscribe();
    };
  }, []);
  return <AuthContext.Provider value={state}>{children}</AuthContext.Provider>;
}

export const useAuth = () => useContext(AuthContext);
export const useUserId = () => useAuth().session?.user.id ?? null;

/** Friendly words for Supabase sign-in errors. */
export function authMessage(error: { message?: string; code?: string } | null): string | null {
  if (!error) return null;
  const m = (error.message ?? "").toLowerCase();
  if (m.includes("invalid login")) return "That email and password don't match.";
  if (m.includes("email not confirmed")) return "Check your inbox and tap the link to confirm your email first.";
  if (m.includes("already registered")) return "There's already an account with that email. Sign in instead.";
  if (m.includes("password")) return "Use at least 7 characters for your password.";
  if (m.includes("rate limit")) return "Too many tries. Wait a few minutes and try again.";
  if (m.includes("network")) return "No connection. Check your signal and try again.";
  return "Something went wrong. Try again.";
}
