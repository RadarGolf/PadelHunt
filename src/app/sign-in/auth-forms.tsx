"use client";

import { useActionState, useState } from "react";
import { PASSWORD_MIN, type SignInMode } from "@/lib/password";
import {
  sendEmailLink,
  sendPasswordReset,
  signInWithPassword,
  signUpWithPassword,
  type SignInState,
} from "./actions";

const field = "rounded-md border border-cream/20 bg-cream/5 px-3 py-2";
const primary = "rounded-md bg-brand-400 btn-chunky px-4 py-2 font-semibold text-ink-950 disabled:opacity-60";
const textLink = "text-sm text-brand-300 underline";

const headings: Record<SignInMode, string> = {
  "sign-in": "Sign in to PadelHunt",
  "sign-up": "Join PadelHunt",
  reset: "Set a new password",
  link: "Get a sign-in link",
};

type Action = (state: SignInState, form: FormData) => Promise<SignInState>;

function Status({ state }: { state: SignInState }) {
  if (!state.message) return null;
  return (
    <p
      role={state.status === "error" ? "alert" : "status"}
      className={state.status === "error" ? "text-red-400" : "text-brand-300"}
    >
      {state.message}
    </p>
  );
}

function EmailField({ defaultValue }: { defaultValue?: string }) {
  return (
    <label className="flex flex-col gap-1 text-sm font-medium">
      Email
      <input
        name="email"
        type="email"
        required
        autoComplete="email"
        defaultValue={defaultValue}
        className={`${field} font-normal`}
        placeholder="you@example.com"
      />
    </label>
  );
}

function PasswordField({ newPassword }: { newPassword: boolean }) {
  const [shown, setShown] = useState(false);
  return (
    <div className="flex flex-col gap-1 text-sm font-medium">
      <label htmlFor="password">Password</label>
      <div className="flex gap-2">
        <input
          id="password"
          name="password"
          type={shown ? "text" : "password"}
          required
          minLength={newPassword ? PASSWORD_MIN : undefined}
          maxLength={72}
          autoComplete={newPassword ? "new-password" : "current-password"}
          aria-describedby={newPassword ? "password-hint" : undefined}
          className={`${field} min-w-0 flex-1 font-normal`}
        />
        <button
          type="button"
          onClick={() => setShown((s) => !s)}
          aria-pressed={shown}
          className="rounded-md border border-cream/20 px-3 text-xs font-normal text-cream/70"
        >
          {shown ? "Hide" : "Show"}
        </button>
      </div>
      {newPassword && (
        <p id="password-hint" className="font-normal text-cream/50">
          At least {PASSWORD_MIN} characters.
        </p>
      )}
    </div>
  );
}

function CredentialsForm({
  action,
  next,
  newPassword,
}: {
  action: Action;
  next: string;
  newPassword: boolean;
}) {
  const [state, run, pending] = useActionState<SignInState, FormData>(action, { status: "idle" });
  if (state.status === "sent") return <Status state={state} />;
  return (
    <form action={run} className="flex flex-col gap-3">
      <input type="hidden" name="next" value={next} />
      <EmailField defaultValue={state.email} />
      <PasswordField newPassword={newPassword} />
      <button disabled={pending} className={primary}>
        {pending ? "One moment…" : newPassword ? "Create account" : "Sign in"}
      </button>
      <Status state={state} />
    </form>
  );
}

function EmailOnlyForm({ action, next, submit }: { action: Action; next: string; submit: string }) {
  const [state, run, pending] = useActionState<SignInState, FormData>(action, { status: "idle" });
  return (
    <form action={run} className="flex flex-col gap-3">
      <input type="hidden" name="next" value={next} />
      <EmailField defaultValue={state.email} />
      <button disabled={pending} className={primary}>
        {pending ? "Sending…" : submit}
      </button>
      <Status state={state} />
    </form>
  );
}

/** Sign in, join, reset a password or get an email link, all on one page. */
export function AuthForms({
  next,
  initialMode,
  error,
}: {
  next: string;
  initialMode: SignInMode;
  error?: string;
}) {
  const [mode, setMode] = useState<SignInMode>(initialMode);
  const tab = (m: SignInMode, label: string) => (
    <button
      type="button"
      role="tab"
      aria-selected={mode === m}
      onClick={() => setMode(m)}
      className={`flex-1 rounded-md px-3 py-2 text-sm font-semibold ${mode === m ? "bg-cream/15" : "text-cream/60"}`}
    >
      {label}
    </button>
  );
  return (
    <div className="flex flex-col gap-5">
      <h1 className="text-3xl font-bold">{headings[mode]}</h1>
      {error && (
        <p role="alert" className="rounded-md bg-red-500/10 p-3 text-red-300">
          {error}
        </p>
      )}
      {(mode === "sign-in" || mode === "sign-up") && (
        <div role="tablist" className="flex gap-1 rounded-lg bg-cream/5 p-1">
          {tab("sign-in", "Sign in")}
          {tab("sign-up", "Create account")}
        </div>
      )}
      {mode === "sign-in" && (
        <CredentialsForm key="in" action={signInWithPassword} next={next} newPassword={false} />
      )}
      {mode === "sign-up" && <CredentialsForm key="up" action={signUpWithPassword} next={next} newPassword />}
      {mode === "reset" && (
        <>
          <p className="text-sm text-cream/70">
            Enter your email and we&apos;ll send you a link to choose a new password. This also works if
            you&apos;ve only ever signed in with an email link.
          </p>
          <EmailOnlyForm key="reset" action={sendPasswordReset} next={next} submit="Email me a reset link" />
        </>
      )}
      {mode === "link" && (
        <>
          <p className="text-sm text-cream/70">
            We&apos;ll email you a link that signs you in, no password needed. Open it in this browser.
          </p>
          <EmailOnlyForm key="link" action={sendEmailLink} next={next} submit="Email me a sign-in link" />
        </>
      )}
      <div className="flex flex-wrap gap-x-5 gap-y-2">
        {mode === "sign-in" && (
          <button type="button" onClick={() => setMode("reset")} className={textLink}>
            Forgot password?
          </button>
        )}
        {mode !== "link" && (
          <button type="button" onClick={() => setMode("link")} className={textLink}>
            Email me a sign-in link instead
          </button>
        )}
        {(mode === "reset" || mode === "link") && (
          <button type="button" onClick={() => setMode("sign-in")} className={textLink}>
            Back to sign in
          </button>
        )}
      </div>
    </div>
  );
}
