import Link from "next/link";
import { Suspense } from "react";
import { requireStaff } from "@/lib/auth";

export const metadata = { title: "Admin", robots: { index: false } };

const nav: { href: string; label: string; soon?: string }[] = [
  { href: "/admin", label: "Overview" },
  { href: "/admin/health", label: "Health" },
  { href: "/admin/clubs", label: "Clubs" },
  { href: "/admin/club-coins", label: "Club Coins" },
  { href: "/admin/claims", label: "Claims" },
  { href: "/admin/invites", label: "Club invites" },
  { href: "/admin/rewards", label: "Rewards" },
  { href: "/admin/pro", label: "Hunter Pro" },
  { href: "/admin/quests", label: "Quests & badges" },
  { href: "/admin/leagues", label: "City Leagues" },
  { href: "/admin/levels", label: "Levels & XP" },
  { href: "/admin/wardrobe", label: "Wardrobe" },
  { href: "/admin/exclusives", label: "Exclusive items" },
  { href: "/admin/coins", label: "Coins & prices" },
  { href: "/admin/reviews", label: "Reviews & reports" },
  { href: "/admin/players", label: "Players" },
  { href: "/admin/waitlist", label: "Waitlist" },
  { href: "/admin/settings", label: "Settings" },
];

async function StaffGate({ children }: { children: React.ReactNode }) {
  const { roles } = await requireStaff();
  return (
    <>
      <p className="mb-6 text-xs uppercase tracking-wide text-cream/40">Signed in as {roles.join(", ")}</p>
      {children}
    </>
  );
}

export default function AdminLayout({ children }: LayoutProps<"/admin">) {
  return (
    <div className="flex min-h-full flex-1 flex-col md:flex-row">
      <aside className="border-b border-cream/10 bg-black/40 p-4 md:w-60 md:border-b-0 md:border-r">
        <Link href="/admin" className="mb-4 block text-lg font-bold">
          PadelHunt admin
        </Link>
        <nav className="flex flex-wrap gap-2 md:flex-col">
          {nav.map((item) => (
            <Link key={item.href} href={item.href} className="rounded px-2 py-1 text-sm hover:bg-cream/10">
              {item.label}
              {item.soon && <span className="ml-2 text-xs text-cream/40">{item.soon}</span>}
            </Link>
          ))}
        </nav>
        <form action="/auth/sign-out" method="post" className="mt-6">
          <button className="text-sm text-cream/60 hover:text-cream">Sign out</button>
        </form>
      </aside>
      <main className="flex-1 p-4 md:p-8">
        <Suspense fallback={<p className="text-cream/60">Checking access…</p>}>
          <StaffGate>{children}</StaffGate>
        </Suspense>
      </main>
    </div>
  );
}
