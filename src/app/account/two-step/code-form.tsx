"use client";

import { ActionForm } from "@/components/action-form";
import { verifyTwoStep } from "./actions";

export function CodeForm({ factorId, next, submit }: { factorId: string; next: string; submit: string }) {
  return (
    <ActionForm action={verifyTwoStep} submit={submit} pendingLabel="Checking…">
      <input type="hidden" name="factor" value={factorId} />
      <input type="hidden" name="next" value={next} />
      <label className="flex flex-col gap-1 text-sm font-medium">
        6-digit code
        <input
          name="code"
          required
          inputMode="numeric"
          autoComplete="one-time-code"
          pattern="[0-9 ]{6,7}"
          maxLength={7}
          className="w-40 rounded-md border border-cream/20 bg-cream/5 px-3 py-2 font-mono text-lg tracking-widest"
        />
      </label>
    </ActionForm>
  );
}
