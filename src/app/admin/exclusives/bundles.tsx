"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ActionForm } from "@/components/action-form";
import { findPlayers, giveBundle, saveBundle, takeBundle, type FoundPlayer } from "./actions";

const input = "rounded-md border border-cream/20 bg-cream/5 px-3 py-2 text-sm";

export type BundleRow = {
  id: number;
  code: string;
  name: string;
  owner: string | null;
  given: string | null;
  items: { id: number; name: string; slot: string; prize: boolean; active: boolean }[];
};

const SHOW = { all: "All bundles", free: "Not given yet", given: "Given" } as const;

/** Every bundle, with one search over codes, names, items and owners. */
export function Bundles({ bundles, canGive }: { bundles: BundleRow[]; canGive: boolean }) {
  const [typed, setTyped] = useState("");
  const [show, setShow] = useState<keyof typeof SHOW>("all");
  const q = typed.trim().toLowerCase();
  const list = bundles.filter(
    (b) =>
      (show === "all" || (show === "given") === Boolean(b.owner)) &&
      [b.code, b.name, b.owner ? `@${b.owner}` : "", ...b.items.map((i) => i.name)].some((t) => t.toLowerCase().includes(q)),
  );
  return (
    <div className="flex max-w-3xl flex-col gap-4">
      <div className="flex flex-wrap gap-3">
        <input
          type="search"
          value={typed}
          onChange={(e) => setTyped(e.target.value)}
          placeholder="Search by code, name, item or @username"
          aria-label="Search bundles"
          className={`${input} min-w-64 flex-1`}
        />
        <select value={show} onChange={(e) => setShow(e.target.value as keyof typeof SHOW)} aria-label="Show" className={`${input} bg-ink-900`}>
          {Object.entries(SHOW).map(([k, label]) => (
            <option key={k} value={k}>
              {label}
            </option>
          ))}
        </select>
      </div>
      <p role="status" className="text-sm text-cream/50">
        {list.length} {list.length === 1 ? "bundle" : "bundles"}
      </p>
      <ul className="flex flex-col gap-3">
        {list.map((b) => (
          <li key={b.id}>
            <BundleCard b={b} canGive={canGive} />
          </li>
        ))}
      </ul>
    </div>
  );
}

function BundleCard({ b, canGive }: { b: BundleRow; canGive: boolean }) {
  const off = b.items.filter((i) => !i.active).length;
  return (
    <article className="flex flex-col gap-3 rounded-lg border border-cream/10 p-4">
      <header className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <h3 className="font-mono text-lg font-semibold text-brand-300">{b.code}</h3>
        <span className="font-medium">{b.name}</span>
        <span className="ml-auto text-sm text-cream/60">{b.owner ? `Belongs to @${b.owner}, given ${b.given}` : "Not given yet"}</span>
      </header>
      {b.items.length ? (
        <ul className="flex flex-wrap gap-2 text-sm">
          {b.items.map((i) => (
            <li key={i.id}>
              <Link href={`/admin/wardrobe/${i.id}`} className="block rounded border border-cream/15 px-2 py-1 hover:bg-cream/10">
                {i.name} <span className="text-cream/50">{i.slot}{i.prize ? " · also a prize" : ""}</span>
                {!i.active && <span className="text-hunt"> · off</span>}
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-cream/50">No items yet. Add one below before giving this bundle to anyone.</p>
      )}
      {off > 0 && (
        <p className="text-sm text-cream/60">
          Items that are off don&apos;t show in the owner&apos;s app until you switch them on.
        </p>
      )}
      {canGive && !b.owner && b.items.length > 0 && <Give b={b} />}
      <div className="flex flex-col gap-2 text-sm">
        {canGive && b.owner && (
          <details>
            <summary className="cursor-pointer text-cream/70">Take it back from @{b.owner}</summary>
            <p className="my-2 text-cream/60">
              Their hunter goes back to starter items in those places, and their profile picture clears until they next save
              their look.
            </p>
            <ActionForm action={takeBundle} submit={`Take back ${b.code}`} pendingLabel="Taking back…">
              <input type="hidden" name="id" value={b.id} />
            </ActionForm>
          </details>
        )}
        <details>
          <summary className="cursor-pointer text-cream/70">Change the code or name</summary>
          <BundleForm b={b} />
        </details>
      </div>
    </article>
  );
}

export function BundleForm({ b }: { b?: { id: number; code: string; name: string } }) {
  return (
    <ActionForm action={saveBundle} submit={b ? "Save" : "Add bundle"} className="mt-2 grid gap-3 md:grid-cols-2">
      {b && <input type="hidden" name="id" value={b.id} />}
      <label className="flex flex-col gap-1 text-sm">
        Name
        <input name="name" required minLength={2} maxLength={60} defaultValue={b?.name} placeholder="Who or what it's for" className={input} />
      </label>
      <label className="flex flex-col gap-1 text-sm">
        {b ? "Code" : "Code (leave empty and we'll make one)"}
        <input name="code" required={Boolean(b)} maxLength={20} defaultValue={b?.code} placeholder="STAR-01" className={`${input} font-mono uppercase placeholder:normal-case`} />
      </label>
    </ActionForm>
  );
}

/** Finds a player by username, then gives them the bundle. */
function Give({ b }: { b: BundleRow }) {
  const [typed, setTyped] = useState("");
  const [found, setFound] = useState<FoundPlayer[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [player, setPlayer] = useState<FoundPlayer | null>(null);
  const latest = useRef(0);
  const q = typed.trim().replace(/^@/, "");

  useEffect(() => {
    const turn = ++latest.current;
    if (q.length < 2) return;
    const wait = setTimeout(async () => {
      try {
        const list = await findPlayers(q);
        // A slow answer to an earlier search never replaces a newer one.
        if (turn === latest.current) {
          setFound(list);
          setFailed(false);
        }
      } catch {
        if (turn === latest.current) setFailed(true);
      }
    }, 250);
    return () => clearTimeout(wait);
  }, [q]);

  return (
    <div className="flex flex-col gap-3 rounded-md bg-cream/5 p-3">
      <label className="flex flex-col gap-1 text-sm">
        Give it to a player
        <input
          type="search"
          value={typed}
          onChange={(e) => {
            setTyped(e.target.value);
            setPlayer(null);
            setFound(null);
          }}
          placeholder="Search by @username or name"
          autoComplete="off"
          className={input}
        />
      </label>
      {failed && (
        <p role="alert" className="text-sm text-red-400">
          Couldn&apos;t search players. Try again.
        </p>
      )}
      {q.length >= 2 && found && (
        <fieldset className="flex flex-col gap-1">
          <legend className="sr-only">Players found</legend>
          {found.map((p) => (
            <label key={p.id} className="flex cursor-pointer items-center gap-3 rounded px-2 py-1.5 text-sm hover:bg-cream/10">
              <input type="radio" name={`player-${b.id}`} checked={player?.id === p.id} onChange={() => setPlayer(p)} />
              {p.picture ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={p.picture} alt="" className="h-8 w-8 rounded-full bg-cream/10 object-cover" />
              ) : (
                <span aria-hidden className="grid h-8 w-8 place-items-center rounded-full bg-cream/10 text-xs uppercase">
                  {p.handle[0]}
                </span>
              )}
              <span className="font-medium">@{p.handle}</span>
              {p.name && <span className="text-cream/60">{p.name}</span>}
            </label>
          ))}
          {!found.length && <p className="text-sm text-cream/60">No player matches &ldquo;{q}&rdquo;.</p>}
        </fieldset>
      )}
      {player && (
        <ActionForm action={giveBundle} submit={`Give ${b.code} to @${player.handle}`} pendingLabel="Giving…">
          <input type="hidden" name="id" value={b.id} />
          <input type="hidden" name="player" value={player.id} />
        </ActionForm>
      )}
    </div>
  );
}
