"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense } from "react";

type Tab = { href: string; label: string; icon: React.ReactNode; match: (p: string) => boolean };

const stroke = {
  width: 24,
  height: 24,
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 2.2,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
  "aria-hidden": true,
};

const TABS: Tab[] = [
  {
    href: "/",
    label: "Home",
    match: (p) => p === "/",
    icon: (
      <svg {...stroke}>
        <path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z" />
      </svg>
    ),
  },
  {
    href: "/map",
    label: "Map",
    match: (p) => p.startsWith("/map") || p.startsWith("/clubs"),
    icon: (
      <svg {...stroke}>
        <path d="M12 21s-7-6.3-7-11a7 7 0 0 1 14 0c0 4.7-7 11-7 11z" />
        <circle cx="12" cy="10" r="2.5" />
      </svg>
    ),
  },
  {
    href: "/quests",
    label: "Quests",
    match: (p) => p.startsWith("/quests"),
    icon: (
      <svg {...stroke}>
        <circle cx="12" cy="9" r="6" />
        <path d="M8.5 14L7 22l5-3 5 3-1.5-8" />
      </svg>
    ),
  },
  {
    href: "/me",
    label: "Profile",
    match: (p) => p.startsWith("/me") || p.startsWith("/friends") || p.startsWith("/account"),
    icon: (
      <svg {...stroke}>
        <circle cx="12" cy="8" r="4" />
        <path d="M4 21a8 8 0 0 1 16 0" />
      </svg>
    ),
  },
];

const ScanIcon = ({ size = 30 }: { size?: number }) => (
  <svg {...stroke} width={size} height={size} strokeWidth={2.4}>
    <path d="M3 8V5a2 2 0 0 1 2-2h3M16 3h3a2 2 0 0 1 2 2v3M21 16v3a2 2 0 0 1-2 2h-3M8 21H5a2 2 0 0 1-2-2v-3" />
    <path d="M7 12h10" />
  </svg>
);

/** Top bar on wide screens, a bottom tab bar with a raised Scan button on phones. Hidden in staff areas. */
export function AppNav({ admin }: { admin?: React.ReactNode }) {
  // The address is only known per request, so the bar first renders with nothing highlighted.
  return (
    <Suspense fallback={<NavBars path="" admin={admin} />}>
      <CurrentNav admin={admin} />
    </Suspense>
  );
}

function CurrentNav({ admin }: { admin?: React.ReactNode }) {
  const path = usePathname() ?? "/";
  // The admin area and the club sign-up journey have their own headers.
  if (["/admin", "/join", "/manage", "/privacy", "/terms", "/waitlist", "/g/", "/e/", "/m/"].some((p) => path.startsWith(p))) return null;
  return <NavBars path={path} admin={admin} />;
}

function NavBars({ path, admin }: { path: string; admin?: React.ReactNode }) {
  const [home, map, quests, me] = TABS;
  const tab = (t: Tab) => {
    const on = t.match(path);
    return (
      <Link
        key={t.href}
        href={t.href}
        aria-current={on ? "page" : undefined}
        className={`flex flex-col items-center justify-center gap-1 font-display text-[11px] tracking-wide uppercase ${
          on ? "bg-ink-700 text-brand-400" : "text-cream"
        }`}
      >
        {t.icon}
        {t.label}
      </Link>
    );
  };
  return (
    <>
      <header className="sticky top-0 z-40 hidden h-[60px] items-center gap-8 border-b-2 border-ink-700 bg-ink-990/95 px-6 backdrop-blur md:flex">
        <Link href="/" className="font-display text-2xl tracking-wide text-brand-400">
          PADELHUNT
        </Link>
        <nav aria-label="Main" className="flex flex-1 items-center gap-6 font-semibold">
          {TABS.map((t) => (
            <Link
              key={t.href}
              href={t.href}
              aria-current={t.match(path) ? "page" : undefined}
              className={t.match(path) ? "text-brand-400" : "text-cream hover:text-brand-300"}
            >
              {t.label}
            </Link>
          ))}
          <Link
            href="/friends"
            className={path.startsWith("/friends") ? "text-brand-400" : "text-cream hover:text-brand-300"}
          >
            Friends
          </Link>
          {admin}
        </nav>
        <Link
          href="/scan"
          className="btn-chunky flex items-center gap-2 rounded-full bg-brand-400 px-5 py-2 font-display text-sm tracking-wide text-cream"
        >
          <ScanIcon size={20} /> SCAN A CLUB
        </Link>
      </header>
      <nav
        aria-label="Main"
        className="fixed inset-x-0 bottom-0 z-40 grid h-[76px] grid-cols-5 border-t-[3px] border-ink-700 bg-ink-900 pb-[env(safe-area-inset-bottom)] md:hidden"
      >
        {tab(home)}
        {tab(map)}
        <Link
          href="/scan"
          aria-label="Scan a club"
          aria-current={path.startsWith("/scan") ? "page" : undefined}
          className="flex flex-col items-center justify-end gap-1 pb-2 font-display text-[11px] tracking-wide text-brand-400"
        >
          <span className="-mt-9 grid h-[70px] w-[70px] place-items-center rounded-full bg-gradient-to-b from-brand-300 to-brand-400 text-cream shadow-[0_5px_0_var(--color-brand-700),0_0_0_5px_var(--color-ink-950)]">
            <ScanIcon />
          </span>
          SCAN
        </Link>
        {tab(quests)}
        {tab(me)}
      </nav>
    </>
  );
}
