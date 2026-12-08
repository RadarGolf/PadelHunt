import { mediaUrl } from "@/lib/club-media";

export type PublicMedia = { kind: string; path: string; width: number | null; height: number | null };

/** The club's logo, for beside its name. */
export function ClubLogo({ media, name, className = "size-16" }: { media: PublicMedia[]; name: string; className?: string }) {
  const logo = media.find((m) => m.kind === "logo");
  if (!logo) return null;
  return (
    <span className={`grid shrink-0 place-items-center overflow-hidden rounded-xl border border-cream/15 bg-black ${className}`}>
      {/* eslint-disable-next-line @next/next/no-img-element -- storage URL, already sized */}
      <img src={mediaUrl(logo.path)} alt={`${name} logo`} className="max-h-full max-w-full object-contain p-1.5" />
    </span>
  );
}

/** Swipeable photo strip (cover first) and the club's video, if it has them. */
export function ClubGallery({ media, name }: { media: PublicMedia[]; name: string }) {
  const photos = media.filter((m) => m.kind === "photo");
  const video = media.find((m) => m.kind === "video");
  if (!photos.length && !video) return null;
  return (
    <section aria-label={`Photos of ${name}`} className="flex flex-col gap-3">
      {photos.length > 0 && (
        <ul className="-mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-1">
          {photos.map((p, i) => (
            <li key={p.path} className={`shrink-0 snap-start ${i === 0 ? "w-[85%] sm:w-[70%]" : "w-[70%] sm:w-[45%]"}`}>
              {/* eslint-disable-next-line @next/next/no-img-element -- storage URL, already shrunk */}
              <img
                src={mediaUrl(p.path)}
                alt={`${name}, photo ${i + 1} of ${photos.length}`}
                width={p.width ?? undefined}
                height={p.height ?? undefined}
                loading={i < 2 ? "eager" : "lazy"}
                className="aspect-[4/3] w-full rounded-xl bg-black object-cover"
              />
            </li>
          ))}
        </ul>
      )}
      {video && (
        <video
          src={mediaUrl(video.path)}
          controls
          playsInline
          preload="metadata"
          className="aspect-video w-full rounded-xl bg-black"
        >
          <track kind="captions" />
        </video>
      )}
    </section>
  );
}
