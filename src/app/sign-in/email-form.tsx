"use client";

import { useActionState } from "react";
import { sendEmailLink, type SignInState } from "./actions";

export function EmailForm({ next }: { next: string }) {
  const [state, action, pending] = useActionState<SignInState, FormData>(sendEmailLink, { status: "idle" });
  return (
    <form action={action} className="flex flex-col gap-3">
      <input type="hidden" name="next" value={next} />
      <label htmlFor="email" className="text-sm font-medium">
        Email
      </label>
      <input
        id="email"
        name="email"
        type="email"
        required
        autoComplete="email"
        className="rounded-md border border-white/20 bg-white/5 px-3 py-2"
        placeholder="you@example.com"
      />
      <button
        disabled={pending}
        className="rounded-md bg-lime-400 px-4 py-2 font-semibold text-black disabled:opacity-60"
      >
        {pending ? "Sending…" : "Email me a sign-in link"}
      </button>
      {state.message && (
        <p role="status" className={state.status === "error" ? "text-red-400" : "text-lime-300"}>
          {state.message}
        </p>
      )}
    </form>
  );
}
