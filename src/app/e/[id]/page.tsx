import type { Metadata } from "next";
import { Hanken_Grotesk, Michroma } from "next/font/google";
import { connection } from "next/server";
import { cache, Suspense } from "react";
import { cap, LEVELS, money } from "@/lib/club-events";
import { getClub } from "@/lib/data/clubs";
import { mediaUrl } from "@/lib/club-media";
import { clock, longDay } from "@/lib/game-link";
import { createPublicClient } from "@/lib/supabase/public";
import { OpenApp } from "./open-app";
import "../../g/[code]/game.css";

const body = Hanken_Grotesk({ variable: "--font-game", subsets: ["latin"] });
const wordmark = Michroma({ variable: "--font-wordmark", weight: "400", subsets: ["latin"] });

type Link = {
  title: string;
  details: string | null;
  starts_at: string;
  ends_at: string;
  level: string;
  adults_only: boolean;
  price_pence: number | null;
  booking: "link" | "list";
  off: boolean;
  club: string;
  town: string | null;
  slug: string;
};

/** The event behind a link, asked for once per visit. Anyone can see what a club has on, so there's nothing private here. */
const getEvent = cache(async (id: string) => {
  await connection();
  if (!/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id)) return null;
  const { data, error } = await createPublicClient().rpc("event_link", { event: id });
  if (error) throw new Error(`Could not load the event: ${error.message}`);
  const link = data as Link | null;
  if (!link) return null;
  const photo = (await getClub(link.slug))?.media.find((m) => m.kind === "photo")?.path;
  return { ...link, photo: photo ? mediaUrl(photo) : "/court.jpg" };
});

export async function generateMetadata({ params }: PageProps<"/e/[id]">): Promise<Metadata> {
  const e = await getEvent((await params).id);
  if (!e || e.off) return { title: "A padel event", robots: { index: false } };
  const title = `${e.title} at ${e.club}`;
  const description = `${longDay(e.starts_at)} at ${clock(e.starts_at)}. Tap to see the details and save your place.`;
  return { title, description, robots: { index: false }, openGraph: { title, description, siteName: "PadelHunt", images: [e.photo] } };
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

async function Shared({ params }: { params: PageProps<"/e/[id]">["params"] }) {
  const { id } = await params;
  const e = await getEvent(id);
  if (!e) return <Message title="We can’t find this event" line="The club may have taken it down. Ask your friend for a new link." />;
  if (e.off) return <Message title="This one’s off" line={`${e.club} has called it off. Look in the app to see what else is on.`} />;
  if (new Date(e.ends_at) < new Date()) return <Message title="This one’s finished" line="Look in the app to see what the club has on next." />;
  const price = e.booking === "list" ? "free" : money(e.price_pence);
  const facts = [price, LEVELS.find(([k]) => k === e.level)?.[1].toLowerCase(), e.adults_only ? "18 and over" : null].filter((f): f is string => !!f);
  return (
    <main className="game-page">
      <div className="game-photo" style={{ backgroundImage: `linear-gradient(rgba(5,4,4,.6), rgba(5,4,4,.15) 35%, #050404 97%), url(${JSON.stringify(e.photo)})` }} aria-hidden />
      <p className="game-mark">PADELHUNT</p>
      <header className="game-title">
        <p style={{ fontWeight: 600 }}>{`${longDay(e.starts_at)} at ${clock(e.starts_at)}`}</p>
        <h1>{e.title}</h1>
        <p className="game-where">{[e.club, e.town].filter(Boolean).join(", ")}</p>
        <p className="game-soft">{cap(facts.join(", "))}</p>
      </header>
      {e.details ? (
        <section className="game-card">
          <p className="game-soft">{e.details}</p>
        </section>
      ) : null}
      <div style={{ marginTop: 28 }}>
        <OpenApp id={id} />
      </div>
      <p className="game-small" style={{ margin: "16px 20px" }}>
        PadelHunt gives you a coin for every club you play at. It’s free.
      </p>
    </main>
  );
}

/** A club event someone shared, for phones without the app. */
export default function SharedEventPage(props: PageProps<"/e/[id]">) {
  return (
    <div className={`${body.variable} ${wordmark.variable} game-shell`}>
      <Suspense fallback={<p className="game-mark game-page">PADELHUNT</p>}>
        <Shared params={props.params} />
      </Suspense>
    </div>
  );
}
