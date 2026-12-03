import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { getUserId } from "@/lib/auth";
import { getClub } from "@/lib/data/clubs";
import { ScanClient } from "./scan-client";

// no-referrer: the secret code in this address must not leak to other sites.
export const metadata = { title: "Collect this club", robots: { index: false, follow: false }, referrer: "no-referrer" } satisfies import("next").Metadata;

async function Scan({ params }: { params: PageProps<"/s/[slug]/[code]">["params"] }) {
  const { slug, code } = await params;
  const club = await getClub(slug);
  if (!club) notFound();
  if (!(await getUserId())) {
    redirect(`/sign-in?next=${encodeURIComponent(`/s/${slug}/${code}`)}`);
  }
  return (
    <>
      <h1 className="text-3xl font-black">{club.name}</h1>
      <ScanClient slug={club.slug} code={code} clubName={club.name} />
    </>
  );
}

export default function ScanPage(props: PageProps<"/s/[slug]/[code]">) {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-5 px-4 py-10">
      <p className="text-sm font-bold uppercase tracking-widest text-brand-300">PadelHunt</p>
      <Suspense fallback={<p className="text-cream/60">Loading…</p>}>
        <Scan params={props.params} />
      </Suspense>
    </main>
  );
}
