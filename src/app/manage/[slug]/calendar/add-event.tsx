"use client";

import Link from "next/link";
import { useState } from "react";
import { LimitDialog } from "./dialogs";

/** Opens the new event form, or explains the limit when a Basic club has used its two. */
export function AddEvent({ slug, limit, live, href, className, children }: { slug: string; limit: number | null; live: number; href?: string; className: string; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  if (limit == null || live < limit)
    return (
      <Link href={href ?? `/manage/${slug}/calendar/new`} className={className}>
        {children}
      </Link>
    );
  return (
    <>
      <button type="button" className={className} onClick={() => setOpen(true)}>
        {children}
      </button>
      <LimitDialog slug={slug} limit={limit} open={open} onClose={() => setOpen(false)} />
    </>
  );
}
