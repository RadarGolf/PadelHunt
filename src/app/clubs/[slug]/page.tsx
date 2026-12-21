import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getClub, getMapPins } from "@/lib/data/clubs";
import { ClubGallery, ClubLogo } from "@/components/club-gallery";
import { ReviewsSection } from "./reviews";

export async function generateStaticParams() {
  const pins = await getMapPins();
  // Cache Components needs at least one param; unknown clubs still render on demand.
  return pins.length ? pins.map((p) => ({ slug: p.slug })) : [{ slug: "__none__" }];
}

export async function generateMetadata({ params }: PageProps<"/clubs/[slug]">): Promise<Metadata> {
  const club = await getClub((await params).slug);
  if (!club) return { title: "Club not found" };
  return {
    title: club.name,
    description: `${club.name}${club.town ? ` in ${club.town}` : ""}: padel courts, facilities and player ratings on PadelHunt.`,
  };
}

type Club = NonNullable<Awaited<ReturnType<typeof getClub>>>;

export default async function ClubPage({ params }: PageProps<"/clubs/[slug]">) {
  const club = await getClub((await params).slug);
  if (!club) notFound();
  const claimed = club.status === "claimed";
  const facilities = club.club_facilities.flatMap((cf) => (cf.facilities ? [cf.facilities] : []));
  const directions =
    club.lat != null ? `https://www.google.com/maps/dir/?api=1&destination=${club.lat},${club.lng}` : null;
  const approximate = club.location_precision === "district" || club.location_precision === "town";

  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-8 px-4 py-10">
      <nav className="text-sm">
        <Link href="/map" className="text-brand-300">
          ← Back to the map
        </Link>
      </nav>

      <header className="flex flex-col gap-3">
        <div className="flex flex-wrap gap-2">
          {club.partner_status === "active" && <Badge tone="lime">Partner club · scan to collect</Badge>}
          {club.on_chappers_tour && <Badge tone="gold">Chappers Tour</Badge>}
          {!claimed && <Badge tone="grey">Unclaimed</Badge>}
        </div>
        <div className="flex items-center gap-4">
          <ClubLogo media={club.media} name={club.name} />
          <h1 className="text-4xl font-black">{club.name}</h1>
        </div>
        <p className="text-cream/60">
          {(club.postcode && !club.address_line?.toUpperCase().includes(club.postcode.toUpperCase())
            ? [club.address_line, club.postcode]
            : [club.address_line]
          )
            .filter(Boolean)
            .join(", ") || club.town}
          {approximate && <span className="ml-2 text-xs text-cream/40">(approximate location)</span>}
        </p>
        <div className="flex flex-wrap gap-3">
          {directions && (
            <a
              href={directions}
              target="_blank"
              rel="noopener"
              className="rounded-md border border-cream/20 px-4 py-2 text-sm"
            >
              Directions
            </a>
          )}
          {claimed && club.website_url && (
            <a
              href={club.website_url}
              target="_blank"
              rel="noopener"
              className="rounded-md border border-cream/20 px-4 py-2 text-sm"
            >
              Website
            </a>
          )}
          {club.has_booking && club.booking_url && (
            <a
              href={club.booking_url}
              target="_blank"
              rel="noopener"
              className="rounded-md bg-brand-400 btn-chunky px-4 py-2 text-sm font-semibold text-ink-950"
            >
              Book a court
            </a>
          )}
        </div>
      </header>

      <ClubGallery media={club.media} name={club.name} />

      {club.chappers_rating != null && (
        <section
          aria-label="Chappers Rating"
          className="flex items-center gap-4 rounded-lg border border-yellow-400/40 bg-yellow-400/5 p-4"
        >
          <span className="text-4xl font-black text-yellow-300">
            {Number(club.chappers_rating).toFixed(1)}
          </span>
          <div>
            <p className="font-semibold">Chappers Rating</p>
            {club.chappers_episode_url && (
              <a
                href={club.chappers_episode_url}
                target="_blank"
                rel="noopener"
                className="text-sm text-yellow-300 underline"
              >
                Watch the episode
              </a>
            )}
          </div>
        </section>
      )}

      {claimed ? (
        <ClaimedDetails club={club} facilities={facilities} />
      ) : (
        <UnclaimedPanel slug={club.slug} pending={club.status === "claim_pending"} />
      )}

      <ReviewsSection clubId={club.id} slug={club.slug} partner={club.partner_status === "active"} />
    </main>
  );
}

function ClaimedDetails({ club, facilities }: { club: Club; facilities: { slug: string; label: string }[] }) {
  const courts = [
    club.indoor_courts ? `${club.indoor_courts} indoor` : null,
    club.outdoor_courts ? `${club.outdoor_courts} outdoor` : null,
  ].filter(Boolean);
  return (
    <section className="flex flex-col gap-4">
      {club.description && <p className="whitespace-pre-line text-cream/80">{club.description}</p>}
      {courts.length > 0 && (
        <p>
          <strong>Courts:</strong> {courts.join(", ")}
        </p>
      )}
      {club.public_phone && (
        <p>
          <strong>Phone:</strong>{" "}
          <a href={`tel:${club.public_phone.replace(/\s+/g, "")}`} className="text-brand-300 underline">
            {club.public_phone}
          </a>
        </p>
      )}
      <OpeningHours hours={club.club_hours} />
      {facilities.length > 0 && (
        <ul className="flex flex-wrap gap-2" aria-label="Facilities">
          {facilities.map((f) => (
            <li key={f.slug} className="rounded-full border border-cream/15 px-3 py-1 text-sm">
              {f.label}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

/** "07:00:00" -> "07:00". */
const hhmm = (t: string | null) => (t ?? "").slice(0, 5);

/** The week's opening hours (0 = Monday), as the club set them in its dashboard. */
function OpeningHours({ hours }: { hours: Club["club_hours"] }) {
  if (!hours.length) return null;
  const byDay = new Map(hours.map((h) => [h.weekday, h]));
  return (
    <section aria-labelledby="hours-heading" className="flex flex-col gap-2">
      <h2 id="hours-heading" className="font-semibold">
        Opening hours
      </h2>
      <dl className="grid max-w-xs grid-cols-[auto_1fr] gap-x-6 gap-y-1 text-sm">
        {DAYS.map((day, i) => {
          const h = byDay.get(i);
          return (
            <div key={day} className="contents">
              <dt className="text-cream/60">{day}</dt>
              <dd>{!h ? "Not set" : h.closed ? "Closed" : `${hhmm(h.opens)} to ${hhmm(h.closes)}`}</dd>
            </div>
          );
        })}
      </dl>
    </section>
  );
}

/** Deliberately bare: the empty look is the reason for clubs to claim. */
function UnclaimedPanel({ slug, pending }: { slug: string; pending: boolean }) {
  return (
    <section className="flex flex-col gap-3 rounded-lg border border-dashed border-cream/20 p-6 text-cream/50">
      <p>No photos, opening hours or facilities yet.</p>
      <p>
        This club hasn&apos;t been claimed. Once it is, players will see courts, facilities, photos and offers
        here.
      </p>
      <div className="mt-2 rounded-md bg-cream/5 p-4 text-cream/80">
        <p className="font-semibold">Run this club?</p>
        <p className="text-sm">Claim it free to add your details and join the PadelHunt map as a partner.</p>
        {pending ? (
          <p className="mt-2 text-sm text-amber-300">A claim for this club is being checked.</p>
        ) : (
          <Link
            href={`/clubs/${slug}/claim`}
            className="mt-3 inline-block rounded-md bg-brand-400 btn-chunky px-4 py-2 text-sm font-semibold text-ink-950"
          >
            Claim this club
          </Link>
        )}
      </div>
    </section>
  );
}

function Badge({ tone, children }: { tone: "lime" | "gold" | "grey"; children: React.ReactNode }) {
  const tones = {
    lime: "bg-brand-400 text-ink-950",
    gold: "bg-yellow-400 text-ink-950",
    grey: "bg-cream/10 text-cream/60",
  };
  return <span className={`rounded-full px-3 py-1 text-xs font-semibold ${tones[tone]}`}>{children}</span>;
}
