import type { Session } from "@supabase/supabase-js";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { supabase } from "./supabase";

type AuthState = { session: Session | null; ready: boolean };
const AuthContext = createContext<AuthState>({ session: null, ready: false });

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState>({ session: null, ready: false });
  useEffect(() => {
    supabase.auth
      .getSession()
      .then(({ data }) => setState({ session: data.session, ready: true }))
      .catch(() => setState({ session: null, ready: true }));
    const { data } = supabase.auth.onAuthStateChange((_event, session) => setState({ session, ready: true }));
    return () => data.subscription.unsubscribe();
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
