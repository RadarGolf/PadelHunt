"use client";

import { useActionState } from "react";
import { saveSetting, type SaveState } from "./actions";

export function SettingRow(props: {
  settingKey: string;
  value: string;
  description: string | null;
  canEdit: boolean;
}) {
  const [state, action, pending] = useActionState<SaveState, FormData>(saveSetting, {});
  return (
    <form
      action={action}
      className="grid gap-2 border-b border-cream/10 py-4 md:grid-cols-[1fr_1fr_auto] md:items-center"
    >
      <div>
        <p className="font-mono text-sm">{props.settingKey}</p>
        {props.description && <p className="text-sm text-cream/60">{props.description}</p>}
      </div>
      <input type="hidden" name="key" value={props.settingKey} />
      <input
        name="value"
        defaultValue={props.value}
        disabled={!props.canEdit}
        aria-label={`Value for ${props.settingKey}`}
        className="rounded-md border border-cream/20 bg-cream/5 px-3 py-2 font-mono text-sm disabled:opacity-60"
      />
      <div className="flex items-center gap-3">
        {props.canEdit && (
          <button
            disabled={pending}
            className="rounded-md bg-brand-400 btn-chunky px-3 py-2 text-sm font-semibold text-ink-950 disabled:opacity-60"
          >
            {pending ? "Saving…" : "Save"}
          </button>
        )}
        {state.ok && <span className="text-sm text-brand-300">Saved</span>}
        {state.error && <span className="text-sm text-red-400">{state.error}</span>}
      </div>
    </form>
  );
}
