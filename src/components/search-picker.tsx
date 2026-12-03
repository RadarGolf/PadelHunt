"use client";

import { useId, useRef, useState, useTransition } from "react";

export type PickerOption = { id: number; name: string; note?: string | null };

/** Type-ahead that submits the chosen option's id under `name`. Optionally lets the person clear it. */
export function SearchPicker({
  label,
  name,
  placeholder,
  initial,
  search,
  disabled,
  clearable,
}: {
  label: string;
  name: string;
  placeholder: string;
  initial: PickerOption | null;
  search: (q: string) => Promise<PickerOption[]>;
  disabled?: boolean;
  clearable?: boolean;
}) {
  const [query, setQuery] = useState(initial?.name ?? "");
  const [chosen, setChosen] = useState<PickerOption | null>(initial);
  const [options, setOptions] = useState<PickerOption[]>([]);
  const [open, setOpen] = useState(false);
  const [, start] = useTransition();
  const listId = useId();
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  function find(text: string) {
    if (timer.current) clearTimeout(timer.current);
    const q = text.trim();
    if (q.length < 2) return;
    timer.current = setTimeout(() => start(async () => setOptions(await search(q))), 200);
  }

  const shown = query.trim().length >= 2 && !chosen ? options : [];
  // Empty query with clearable means "none"; otherwise keep the saved choice until a new one is picked.
  const value = chosen?.id ?? (clearable && !query.trim() ? "" : (initial?.id ?? ""));

  return (
    <div className="relative flex flex-col gap-1 text-sm">
      <label htmlFor={`${listId}-input`}>{label}</label>
      <input
        id={`${listId}-input`}
        role="combobox"
        aria-expanded={open && shown.length > 0}
        aria-controls={listId}
        aria-autocomplete="list"
        autoComplete="off"
        disabled={disabled}
        value={query}
        onChange={(e) => {
          setQuery(e.target.value);
          setChosen(null);
          setOpen(true);
          find(e.target.value);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        placeholder={placeholder}
        className="rounded-md border border-white/20 bg-white/5 px-3 py-2 disabled:opacity-60"
      />
      <input type="hidden" name={name} value={value} />
      {open && shown.length > 0 && (
        <ul
          id={listId}
          role="listbox"
          className="absolute top-full z-20 mt-1 w-full overflow-hidden rounded-md border border-white/20 bg-neutral-900 shadow-xl"
        >
          {shown.map((o) => (
            <li
              key={o.id}
              role="option"
              aria-selected={chosen?.id === o.id}
              onMouseDown={(e) => {
                e.preventDefault();
                setChosen(o);
                setQuery(o.name);
                setOpen(false);
              }}
              className="cursor-pointer px-3 py-2 hover:bg-white/10"
            >
              {o.name}
              {o.note && <span className="ml-2 text-xs text-white/50">{o.note}</span>}
            </li>
          ))}
        </ul>
      )}
      {query.trim() && !chosen && query !== initial?.name && (
        <span className="text-xs text-white/50">Pick one from the list.</span>
      )}
    </div>
  );
}
