import { Hanken_Grotesk } from "next/font/google";
import Link from "next/link";

/** The app's own lettering, for every page of a club's dashboard. */
const hanken = Hanken_Grotesk({ variable: "--font-club", subsets: ["latin"] });
export const clubFont = `${hanken.variable} club-font`;

const pill = "inline-flex min-h-11 items-center rounded-full px-[18px] text-[15px] font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-paper";

/** The top of every dashboard page: whose club it is, and its three parts. */
export function ClubTabs({ slug, name, at }: { slug: string; name: string; at: "calendar" | "numbers" | "page" }) {
  const tabs = [
    ["calendar", "Calendar", `/manage/${slug}/calendar`],
    ["numbers", "Your numbers", `/manage/${slug}/numbers`],
    ["page", "Your page", `/manage/${slug}`],
  ] as const;
  return (
    <header className="flex flex-wrap items-center justify-between gap-4 pt-8 pb-8 print:hidden">
      <div>
        <Link href="/manage" className="text-sm text-mist hover:text-paper">
          Club dashboard
        </Link>
        <p className="text-lg leading-tight font-semibold">{name}</p>
      </div>
      <nav aria-label="Club dashboard" className="-mx-2 flex gap-1.5 max-sm:w-full">
        {tabs.map(([key, label, href]) => (
          <Link key={key} href={href} aria-current={key === at ? "page" : undefined} className={`${pill} max-sm:px-3.5 max-sm:text-sm ${key === at ? "bg-paper text-night" : "text-paper hover:bg-panel-2"}`}>
            {label}
          </Link>
        ))}
      </nav>
    </header>
  );
}

/** A dashboard page's title, what it's for, and its buttons. */
export function PageHead({ title, sub, children }: { title: string; sub: string; children?: React.ReactNode }) {
  return (
    <div className="mb-7 flex flex-wrap items-end justify-between gap-5 print:mb-4">
      <div>
        <h1 className="club-title">{title}</h1>
        <p className="mt-1.5 text-mist print:text-black">{sub}</p>
      </div>
      {children ? <div className="flex flex-wrap gap-2.5 print:hidden">{children}</div> : null}
    </div>
  );
}
