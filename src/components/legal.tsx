import Link from "next/link";
import { ClubShell } from "@/app/join/club-shell";

/** Who runs PadelHunt. Sam's company owns the brand (decided 16 Dec 2026). */
export const OWNER = {
  company: "PRJCT PDL",
  number: "[company number]",
  address: "[registered address]",
  email: "[contact email]",
};

export const LEGAL_UPDATED = "16 December 2026";

const PAGES = [
  ["/terms", "Terms of use"],
  ["/privacy", "Privacy policy"],
  ["/terms/hunter-pro", "Hunter Pro"],
  ["/terms/prizes", "Prizes and codes"],
  ["/terms/clubs", "Club plans"],
] as const;

/** A legal page in the app's look, with a draft notice until a solicitor has checked the wording. */
export function LegalPage({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <ClubShell>
      <main className="mx-auto flex w-full max-w-2xl flex-col gap-6 px-5 py-10">
        <p className="kicker">PadelHunt</p>
        <h1 className="text-4xl">{title}</h1>
        <p className="rounded-xl border border-[#E85002] px-4 py-3 text-sm">
          Draft for legal review. This wording hasn&apos;t been checked by a solicitor yet and may change before launch.
        </p>
        <p className="text-sm text-[#A7A7A7]">Last updated {LEGAL_UPDATED}</p>
        <div className="legal flex flex-col gap-4 leading-relaxed">{children}</div>
        <nav aria-label="Legal pages" className="mt-6 flex flex-wrap gap-x-5 gap-y-2 border-t border-[#333333] pt-5 text-sm">
          {PAGES.map(([href, label]) => (
            <Link key={href} href={href} className="underline underline-offset-4 hover:text-[#E85002]">
              {label}
            </Link>
          ))}
        </nav>
      </main>
    </ClubShell>
  );
}

export function H2({ children }: { children: React.ReactNode }) {
  return <h2 className="mt-4 text-xl">{children}</h2>;
}

export function List({ items }: { items: React.ReactNode[] }) {
  return (
    <ul className="flex list-disc flex-col gap-2 pl-5">
      {items.map((item, i) => (
        <li key={i}>{item}</li>
      ))}
    </ul>
  );
}

export function Who() {
  return (
    <p>
      PadelHunt is run by {OWNER.company} (company number {OWNER.number}), {OWNER.address}. You can reach us at {OWNER.email}.
    </p>
  );
}
