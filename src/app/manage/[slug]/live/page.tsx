import Link from "next/link";
import { Michroma } from "next/font/google";
import { Suspense } from "react";
import { requireClubAccess } from "@/lib/manage";
import { JoinHeader, Pin, btn, card, ghost, mono } from "../../../join/ui";
import { Refresher } from "./refresher";

export const metadata = { title: "You're live", robots: { index: false } };

const wordmark = Michroma({ variable: "--font-wordmark", weight: "400", subsets: ["latin"] });

async function Live({ params }: { params: PageProps<"/manage/[slug]/live">["params"] }) {
  const { slug } = await params;
  const { supabase, club } = await requireClubAccess(slug);
  const [{ data: sub }, { data: wantsRaw }] = await Promise.all([
    supabase.from("club_subscriptions").select("tier, status").eq("club_id", club.id).maybeSingle(),
    supabase.rpc("club_wants_summary", { club_slug: club.slug }),
  ]);
  const wants = (wantsRaw as { count?: number } | null)?.count ?? 0;
  const live = sub?.status === "active" && club.partner_status === "active";

  if (!live)
    return (
      <main className="mx-auto flex w-full max-w-xl flex-col gap-5 px-6 py-16" aria-live="polite">
        <h1 className="text-3xl">Confirming your payment…</h1>
        <p className="text-lg text-mist">
          This usually takes a few seconds. You can leave this page; we&apos;ll switch {club.name} on as soon as
          Stripe confirms, and email your receipt.
        </p>
        <Refresher />
        <Link href={`/manage/${club.slug}`} className={`${ghost} self-start`}>Go to my club page</Link>
      </main>
    );

  return (
    <main className="mx-auto flex w-full max-w-[1080px] flex-col gap-9 px-6 pt-12 pb-14">
      <section className="flex flex-wrap items-center gap-8">
        <div className="flex min-w-0 flex-[999_1_440px] flex-col gap-4">
          <span className="self-start rounded-full bg-hunt px-3 py-1 font-mono text-xs text-night">
            LIVE · {sub?.tier === "gold" ? "GOLD" : "BASIC"}
          </span>
          <h1 className="text-4xl leading-[1.04] sm:text-[52px]">{club.name} is on the map.</h1>
          <p className="text-lg leading-relaxed text-mist">
            {wants > 0 ? `We've just told the ${wants} ${wants === 1 ? "player" : "players"} who asked for you. ` : ""}
            Put your QR stand on the desk so players can scan in and collect you next time they play.
          </p>
        </div>
        <div className="flex min-w-0 flex-[1_1_220px] justify-center">
          <Pin live className="h-[184px] w-[150px]" />
        </div>
      </section>
      <div className="grid grid-cols-[repeat(auto-fit,minmax(280px,1fr))] gap-5">
        <div className={`${card} flex flex-col gap-3.5`}>
          <span className={mono}>1 · QR STAND</span>
          <p className="text-[15px] leading-relaxed">Your club&apos;s own code on an A5 stand. Print it and put it where players check in.</p>
          <a href={`/manage/${club.slug}/stand`} className={`${btn} mt-auto`}>Download the stand (PDF)</a>
        </div>
        <div className={`${card} flex flex-col gap-3.5`}>
          <span className={mono}>2 · TELL YOUR MEMBERS</span>
          <p className="text-[15px] leading-relaxed">
            Post that you&apos;re on PadelHunt: &ldquo;Come and collect us. Scan the stand at reception next time you
            play.&rdquo;
          </p>
        </div>
        <div className={`${card} flex flex-col gap-3.5`}>
          <span className={mono}>3 · FINISH YOUR PAGE</span>
          <p className="text-[15px] leading-relaxed">Add your description, booking link, Instagram, opening hours and facilities.</p>
          <Link href={`/manage/${club.slug}`} className={`${ghost} mt-auto`}>Go to my club page</Link>
        </div>
      </div>
    </main>
  );
}

export default function LivePage(props: PageProps<"/manage/[slug]/live">) {
  return (
    <div className={`${wordmark.variable} join-shell flex min-h-dvh flex-1 flex-col bg-night text-paper`}>
      <JoinHeader step={4} />
      <Suspense fallback={<p className="px-6 py-16 text-mist">Loading…</p>}>
        <Live params={props.params} />
      </Suspense>
    </div>
  );
}
