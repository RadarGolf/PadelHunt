"use client";

import { useId, useRef, useState, useTransition } from "react";
import { searchHomeTowns, type HomeTown } from "@/app/welcome/actions";

/** Type-ahead over the ready-made towns, cities and counties. Submits the chosen area's id as `home_area_id`. */
export function HomeTownPicker({ initial, disabled }: { initial: HomeTown | null; disabled?: boolean }) {
  const [query, setQuery] = useState(initial?.name ?? "");
  const [chosen, setChosen] = useState<HomeTown | null>(initial);
  const [options, setOptions] = useState<HomeTown[]>([]);
  const [open, setOpen] = useState(false);
  const [, start] = useTransition();
  const listId = useId();

  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  function search(text: string) {
    if (timer.current) clearTimeout(timer.current);
    const q = text.trim();
    if (q.length < 2) return;
    timer.current = setTimeout(() => start(async () => setOptions(await searchHomeTowns(q))), 200);
  }

  const shown = query.trim().length >= 2 && !chosen ? options : [];

  return (
    <div className="relative flex flex-col gap-1 text-sm">
      <label htmlFor={`${listId}-input`}>Home town or city</label>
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
          search(e.target.value);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        placeholder="Start typing, e.g. Manchester"
        className="rounded-md border border-white/20 bg-white/5 px-3 py-2 disabled:opacity-60"
      />
      <input type="hidden" name="home_area_id" value={chosen?.id ?? ""} />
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
              <span className="ml-2 text-xs text-white/50">
                {o.kind === "county" ? "county" : (o.parent ?? "town or city")}
              </span>
            </li>
          ))}
        </ul>
      )}
      {query && !chosen && query !== initial?.name && (
        <span className="text-xs text-white/50">Pick one from the list.</span>
      )}
    </div>
  );
}
