import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { getUserId } from "@/lib/auth";
import { getClub } from "@/lib/data/clubs";
import { ClaimForm } from "./claim-form";

export const metadata = { title: "Claim your club", robots: { index: false } };

async function Claim({ params }: { params: PageProps<"/clubs/[slug]/claim">["params"] }) {
  const { slug } = await params;
  const club = await getClub(slug);
  if (!club) notFound();
  if (!(await getUserId())) redirect(`/sign-in?next=/clubs/${slug}/claim`);
  if (club.status === "claimed") {
    return <p>This club has already been claimed. If that&apos;s wrong, email us and we&apos;ll sort it out.</p>;
  }
  return (
    <>
      <h1 className="text-3xl font-black">Claim {club.name}</h1>
      <p className="text-cream/70">
        Claiming is free. Once we&apos;ve checked you run the club, you can add photos of your courts, facilities and
        opening hours, and become a partner club players can scan.
      </p>
      <ClaimForm clubId={club.id} />
    </>
  );
}

export default function ClaimPage(props: PageProps<"/clubs/[slug]/claim">) {
  return (
    <main className="mx-auto flex w-full max-w-xl flex-1 flex-col gap-5 px-4 py-10">
      <Link href="/map" className="text-sm text-brand-300">← Back to the map</Link>
      <Suspense fallback={<p className="text-cream/60">Loading…</p>}>
        <Claim params={props.params} />
      </Suspense>
    </main>
  );
}
