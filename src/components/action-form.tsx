"use client";

import { useActionState } from "react";
import type { FormState } from "@/lib/forms";

type Props = {
  action: (state: FormState, formData: FormData) => Promise<FormState>;
  submit: string;
  pendingLabel?: string;
  className?: string;
  children: React.ReactNode;
};

/** A form that runs a server action and shows its result underneath. */
export function ActionForm({ action, submit, pendingLabel = "Saving…", className, children }: Props) {
  const [state, run, pending] = useActionState<FormState, FormData>(action, {});
  return (
    <form action={run} className={className ?? "flex flex-col gap-3"}>
      {children}
      <div className="flex flex-wrap items-center gap-3">
        <button
          disabled={pending}
          className="rounded-md bg-brand-400 btn-chunky px-4 py-2 text-sm font-semibold text-ink-950 disabled:opacity-60"
        >
          {pending ? pendingLabel : submit}
        </button>
        {state.message && !pending && (
          <p role="status" className="text-sm text-brand-300">
            {state.message}
          </p>
        )}
        {state.error && !pending && (
          <p role="alert" className="text-sm text-red-400">
            {state.error}
          </p>
        )}
      </div>
    </form>
  );
}
