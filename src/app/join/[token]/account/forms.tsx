"use client";

import Link from "next/link";
import { useActionState } from "react";
import { btn, field, label } from "../../ui";
import { joinNewAccount, joinSignedIn, type JoinState } from "./actions";

const ROLES = ["Owner", "General manager", "Club manager", "Marketing", "Head coach", "Other"];

function Details({ name, role }: { name?: string; role?: string }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <label className={label}>
        Your name
        <input name="name" required defaultValue={name} autoComplete="name" className={field} />
      </label>
      <label className={label}>
        Your role at the club
        <select name="role" defaultValue={role && ROLES.includes(role) ? role : "Owner"} className={field}>
          {ROLES.map((r) => (
            <option key={r}>{r}</option>
          ))}
        </select>
      </label>
    </div>
  );
}

function Agree({ clubName }: { clubName: string }) {
  return (
    <label className="flex items-start gap-2.5 text-sm leading-relaxed">
      <input type="checkbox" name="agree" required className="mt-0.5 h-5 w-5 flex-none accent-hunt" />
      <span>
        I run or manage {clubName} and I&apos;m allowed to sign it up.
      </span>
    </label>
  );
}

function Result({ state, pending }: { state: JoinState; pending: boolean }) {
  if (pending || !state.error) return null;
  return <p role="alert" className="text-sm text-red-400">{state.error}</p>;
}

function Review() {
  return (
    <div role="status" className="flex flex-col gap-2 rounded-2xl border border-hunt p-5">
      <span className="text-lg font-semibold">Thanks, we&apos;re checking it&apos;s you</span>
      <span className="text-mist">
        You signed in with a different email from the one we sent this link to, so we&apos;ll do a quick check
        (usually the same day) and email you. Then you can pick a plan and go live.
      </span>
    </div>
  );
}

export function SignedInForm(props: { token: string; clubName: string; email: string; name?: string; role?: string }) {
  const [state, run, pending] = useActionState<JoinState, FormData>(joinSignedIn, {});
  if (state.review) return <Review />;
  return (
    <form action={run} className="flex flex-col gap-5">
      <input type="hidden" name="token" value={props.token} />
      <p className="rounded-xl bg-soot px-4 py-3 text-sm">
        Signed in as <strong>{props.email}</strong>. Not you? Sign out, then open this link again.
      </p>
      <Details name={props.name} role={props.role} />
      <Agree clubName={props.clubName} />
      <button disabled={pending} className={btn}>{pending ? "Claiming…" : `Claim ${props.clubName}`}</button>
      <Result state={state} pending={pending} />
    </form>
  );
}

export function NewAccountForm(props: { token: string; clubName: string; email: string; name?: string }) {
  const [state, run, pending] = useActionState<JoinState, FormData>(joinNewAccount, {});
  if (state.review) return <Review />;
  if (state.sent)
    return (
      <div role="status" className="flex flex-col gap-2 rounded-2xl border border-hunt p-5">
        <span className="text-lg font-semibold">Check your email</span>
        <span className="text-mist">
          We&apos;ve sent a link to <strong className="text-paper">{state.sent}</strong>. Open it on this device and
          you&apos;ll come straight back here to finish. It can take a minute to arrive.
        </span>
      </div>
    );
  return (
    <form action={run} className="flex flex-col gap-5">
      <input type="hidden" name="token" value={props.token} />
      <Details name={props.name} />
      <label className={label}>
        Work email
        <input name="email" type="email" required defaultValue={props.email} autoComplete="email" className={field} />
        <span className="text-[13px] font-normal text-mist">
          Filled in from your invite. Use a different one and we&apos;ll do a quick check before you can go live.
        </span>
      </label>
      <label className={label}>
        Choose a password
        <input name="password" type="password" required minLength={7} autoComplete="new-password" className={field} />
        <span className="text-[13px] font-normal text-mist">At least 7 characters.</span>
      </label>
      <Agree clubName={props.clubName} />
      <button disabled={pending} className={btn}>{pending ? "Creating account…" : "Create account and continue"}</button>
      <Result state={state} pending={pending} />
      <p className="text-sm text-mist">
        Already have a PadelHunt account?{" "}
        <Link href={`/sign-in?next=${encodeURIComponent(`/join/${props.token}/account`)}`} className="text-paper underline">
          Sign in
        </Link>
      </p>
    </form>
  );
}
