import { Suspense } from "react";
import { clubFont } from "./tabs";

/** The wide layout the calendar and numbers pages share. */
export function Frame({ children }: { children: React.ReactNode }) {
  return (
    <main className={`${clubFont} mx-auto w-full max-w-[1096px] flex-1 px-4 pb-16 sm:px-6`}>
      <Suspense fallback={<p className="py-10 text-mist">Loading…</p>}>{children}</Suspense>
    </main>
  );
}

export const hot = "club-pill club-pill-hot";
export const quiet = "club-pill";

export const Plus = () => (
  <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden>
    <path d="M12 5v14M5 12h14" />
  </svg>
);
export const Bolt = () => (
  <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" aria-hidden>
    <path d="M13 3L5 13.5h6L10 21l8-10.5h-6z" />
  </svg>
);
