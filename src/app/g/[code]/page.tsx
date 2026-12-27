import type { Metadata } from "next";
import { Hanken_Grotesk, Michroma } from "next/font/google";
import { connection } from "next/server";
import { cache, Suspense } from "react";
import { getClub } from "@/lib/data/clubs";
import { clock, isGameCode, longDay, spotsLine, whenLine } from "@/lib/game-link";
import { createPublicClient } from "@/lib/supabase/public";
import { publicEnv } from "@/lib/env";
import { MEDIA_BUCKET } from "@/lib/club-media";
import { SharedGame } from "./shared-game";
import "./game.css";

const body = Hanken_Grotesk({ variable: "--font-game", subsets: ["latin"] });
const wordmark = Michroma({ variable: "--font-wordmark", weight: "400", subsets: ["latin"] });

type Link = {
  club: { slug: string; name: string; town: string | null };
  starts_at: string;
  cancelled: boolean;
  spots: number;
  in: number;
  booking_url: string | null;
};

/** The game behind a link, asked for once per visit. The code is the key, so nobody needs to sign in. */
const getLink = cache(async (code: string) => {
  await connection();
  if (!isGameCode(code)) return null;
  const { data, error } = await createPublicClient().rpc("game_link", { code });
  if (error) throw new Error(`Could not load the game: ${error.message}`);
  const link = data as Link | null;
  if (!link) return null;
  const club = await getClub(link.club.slug);
  const photo = club?.media.find((m) => m.kind === "photo")?.path;
  const city = club?.club_areas.map((a) => a.areas).find((a) => a?.kind === "city")?.slug;
  return {
    ...link,
    photo: photo ? `${publicEnv.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/${MEDIA_BUCKET}/${photo}` : "/court.jpg",
    coin: city ? `/coins/places/${city}-silver-768.webp?v=2` : "/coins/blank.webp",
  };
});

export async function generateMetadata({ params }: PageProps<"/g/[code]">): Promise<Metadata> {
  const link = await getLink((await params).code);
  // The code in this address is the way in, so it never goes to another site or a search engine.
  const quiet = { robots: { index: false, follow: false }, referrer: "no-referrer" } satisfies Metadata;
  if (!link || link.cancelled) return { title: "A padel game", ...quiet };
  const title = `Padel on ${longDay(link.starts_at)} at ${clock(link.starts_at)}`;
  const description = `${[link.club.name, link.club.town].filter(Boolean).join(", ")}. Tap to see who’s in and grab a spot.`;
  return { title, description, openGraph: { title, description, siteName: "PadelHunt", images: [link.photo] }, ...quiet };
}

function Message({ title, line }: { title: string; line: string }) {
  return (
    <main className="game-page game-message">
      <p className="game-mark">PADELHUNT</p>
      <h1>{title}</h1>
      <p>{line}</p>
    </main>
  );
}

async function Shared({ params }: { params: PageProps<"/g/[code]">["params"] }) {
  const { code } = await params;
  const link = await getLink(code);
  if (!link) return <Message title="This link has ended" line="The game’s been played, or the host made a new link. Ask them to send it again." />;
  if (link.cancelled) return <Message title="This game’s off" line="The host has called it off. Message them to find out when the next one is." />;
  const now = new Date();
  if (new Date(link.starts_at) <= now) return <Message title="This one’s started" line="The game is already under way. Ask the host to add you to the next one." />;
  return (
    <SharedGame
      code={code}
      when={whenLine(link.starts_at, now)}
      where={[link.club.name, link.club.town].filter(Boolean).join(", ")}
      spots={spotsLine(link.in, link.spots)}
      full={link.in >= link.spots}
      bookingUrl={link.booking_url}
      photo={link.photo}
      coin={link.coin}
    />
  );
}

/** A game someone shared: anyone with the link can book or tell the host, with no app and no account. */
export default function SharedGamePage(props: PageProps<"/g/[code]">) {
  return (
    <div className={`${body.variable} ${wordmark.variable} game-shell`}>
      <Suspense fallback={<p className="game-mark game-page">PADELHUNT</p>}>
        <Shared params={props.params} />
      </Suspense>
    </div>
  );
}
