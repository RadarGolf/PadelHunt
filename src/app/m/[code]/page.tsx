import type { Metadata } from "next";
import { Hanken_Grotesk, Michroma } from "next/font/google";
import { connection } from "next/server";
import { Suspense } from "react";
import { createPublicClient } from "@/lib/supabase/public";
import "../../g/[code]/game.css";

const body = Hanken_Grotesk({ variable: "--font-game", subsets: ["latin"] });
const wordmark = Michroma({ variable: "--font-wordmark", weight: "400", subsets: ["latin"] });

type Link = { by: string; crew: string; open: boolean };

/** The code in this address is the way in, so it never goes to another site or a search engine. */
export const metadata: Metadata = {
  title: "A Crew Match on PadelHunt",
  description: "You’re asked to play. Open it in the app to join.",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

async function Invite({ params }: { params: PageProps<"/m/[code]">["params"] }) {
  await connection();
  const { code } = await params;
  let link: Link | null = null;
  if (/^[A-Za-z0-9_-]{6,20}$/.test(code)) {
    const { data, error } = await createPublicClient().rpc("match_link", { code });
    if (error) throw new Error(`Could not load the match: ${error.message}`);
    link = data as Link | null;
  }
  const open = !!link?.open;
  return (
    <main className="game-page game-message">
      <p className="game-mark">PADELHUNT</p>
      <h1>{open ? `${link!.by} wants you in a Crew Match` : "This link has ended"}</h1>
      <p>{open ? "Get PadelHunt on your phone, then open this link again to join as a guest." : "Ask them to send you a new one."}</p>
      {open && (
        <a className="game-open" href={`padelhunt://m/${code}`}>
          Open in the app
        </a>
      )}
    </main>
  );
}

/** Where a guest's link opens when they don't have the app yet. */
export default function MatchLinkPage(props: PageProps<"/m/[code]">) {
  return (
    <div className={`${body.variable} ${wordmark.variable} game-shell`}>
      <Suspense fallback={<p className="game-mark game-page">PADELHUNT</p>}>
        <Invite params={props.params} />
      </Suspense>
    </div>
  );
}
