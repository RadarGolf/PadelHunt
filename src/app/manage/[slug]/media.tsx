"use client";

import { useRef, useState, useTransition } from "react";
import { createClient } from "@/lib/supabase/client";
import {
  checkPicked,
  checkReady,
  checkVideoLength,
  fitWithin,
  formatMb,
  mediaPath,
  mediaUrl,
  MEDIA_BUCKET,
  SHRINK_TO,
  type MediaKind,
  type MediaLimits,
} from "@/lib/club-media";
import { COIN_METALS, coinState, coinTips, coinUrl, type ClubCoins } from "@/lib/club-coins";
import { addMedia, moveMedia, removeMedia } from "./actions";

export type MediaItem = { id: number; kind: MediaKind; path: string; width: number | null; height: number | null };

type Props = {
  slug: string;
  clubId: number;
  clubName: string;
  tier: string;
  limits: MediaLimits;
  items: MediaItem[];
  coins: ClubCoins | null;
};

const btn = "btn-glow px-5 py-2.5 text-sm font-bold disabled:opacity-50";
const ghost = "btn-quiet px-4 py-2 text-sm font-semibold disabled:opacity-40";
const small = "rounded-lg border border-paper/15 bg-black/75 px-2.5 py-1 text-xs font-semibold backdrop-blur hover:border-paper/40 disabled:opacity-30";

/** Shrinks a photo or logo in the browser and re-encodes it (which also drops location data). */
async function shrink(file: File, kind: "photo" | "logo") {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    throw new Error("Couldn't open that image. Try a JPG or PNG.");
  }
  const { width, height } = fitWithin(bitmap.width, bitmap.height, SHRINK_TO[kind]);
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Your browser couldn't prepare that image.");
  ctx.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();
  const encode = (type: string, quality?: number) =>
    new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, quality));
  let blob = await encode("image/webp", 0.85);
  // Older Safari can't write WebP and falls back to PNG: use JPEG for photos, keep PNG for logos.
  if (!blob || blob.type !== "image/webp") blob = kind === "logo" ? await encode("image/png") : await encode("image/jpeg", 0.85);
  if (!blob) throw new Error("Your browser couldn't prepare that image.");
  return { blob, width, height };
}

function videoInfo(file: File) {
  return new Promise<{ seconds: number; width: number; height: number }>((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const v = document.createElement("video");
    v.preload = "metadata";
    v.onloadedmetadata = () => {
      URL.revokeObjectURL(url);
      resolve({ seconds: v.duration, width: v.videoWidth, height: v.videoHeight });
    };
    v.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Couldn't read that video. Try an MP4."));
    };
    v.src = url;
  });
}

function storageMessage(message: string, kind: MediaKind, limits: MediaLimits) {
  if (/exceeded|too large|maximum allowed size/i.test(message))
    return kind === "video" ? `Videos can be up to ${limits.videoMaxMb} MB.` : "That file is too big.";
  if (/mime|type/i.test(message)) return "That file type isn't allowed.";
  if (/row-level security|unauthori[sz]ed|403/i.test(message)) return "You can't upload to this club. Try signing in again.";
  return "Upload failed. Check your connection and try again.";
}

/** The club's own Coins, made from its logo by the "Club coins" Action. */
function LogoCoins({ logo, coins, clubName }: { logo?: string; coins: ClubCoins | null; clubName: string }) {
  const state = coinState(logo, coins);
  const words = {
    none: "Upload your logo and we’ll strike it into Coins of your own. Until then, your Coins show your club’s initials.",
    making: "We’re making Coins from this logo. They’re usually ready within half an hour.",
    ready: "Players bag bronze on their first visit, silver on their third and gold on their fifth.",
    failed: "We couldn’t make Coins from this file, so players see your initials. Try a PNG with a see-through background.",
  }[state];
  return (
    <div className="flex flex-col gap-2">
      <p className="font-semibold">Your Coins</p>
      <p className="text-sm text-cream/60">{words}</p>
      {state === "ready" && (
        <>
          <div className="-ml-1 flex flex-wrap gap-2">
            {COIN_METALS.map((m) => (
              // eslint-disable-next-line @next/next/no-img-element -- storage URL, already sized
              <img key={m} src={coinUrl(coins!.folder!, m)} alt={`${clubName} ${m} Coin`} width={112} height={112} />
            ))}
          </div>
          {coinTips(coins!.notes).map((t) => (
            <p key={t} className="text-sm text-cream/80">{t}</p>
          ))}
        </>
      )}
    </div>
  );
}

export function MediaManager({ slug, clubId, clubName, tier, limits, items, coins }: Props) {
  const [status, setStatus] = useState<string | null>(null);
  const [errors, setErrors] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [pending, startTransition] = useTransition();
  const photoInput = useRef<HTMLInputElement>(null);
  const logoInput = useRef<HTMLInputElement>(null);
  const videoInput = useRef<HTMLInputElement>(null);

  const logo = items.find((i) => i.kind === "logo");
  const photos = items.filter((i) => i.kind === "photo");
  const videos = items.filter((i) => i.kind === "video");
  const photosLeft = Math.max(0, limits.photos - photos.length);
  const videosLeft = Math.max(0, limits.videos - videos.length);
  const working = busy || pending;

  async function uploadOne(kind: MediaKind, file: File): Promise<string | null> {
    const picked = checkPicked(kind, file, limits);
    if (picked) return picked;
    let body: Blob = file;
    let size: { width?: number; height?: number; seconds?: number } = {};
    try {
      if (kind === "video") {
        const info = await videoInfo(file);
        const long = checkVideoLength(info.seconds, limits);
        if (long) return long;
        size = info;
      } else {
        const out = await shrink(file, kind);
        body = out.blob;
        size = { width: out.width, height: out.height };
      }
    } catch (e) {
      return e instanceof Error ? e.message : "Couldn't read that file.";
    }
    const ready = checkReady(kind, { type: body.type || file.type, size: body.size }, limits);
    if (ready) return ready;
    const type = body.type || file.type;
    const path = mediaPath(clubId, kind, type, crypto.randomUUID());
    const { error } = await createClient()
      .storage.from(MEDIA_BUCKET)
      .upload(path, body, { contentType: type, cacheControl: "31536000", upsert: false });
    if (error) return storageMessage(error.message, kind, limits);
    const res = await addMedia(slug, path, size);
    return res.error ?? null;
  }

  async function handle(kind: MediaKind, list: FileList | null) {
    if (!list?.length) return;
    const room = kind === "photo" ? photosLeft : kind === "video" ? videosLeft : 1;
    const files = Array.from(list).slice(0, room);
    const skipped = list.length - files.length;
    setBusy(true);
    setErrors([]);
    const problems: string[] = [];
    for (const [i, f] of files.entries()) {
      setStatus(
        kind === "video"
          ? `Uploading ${formatMb(f.size)} video. This can take a minute…`
          : files.length > 1
            ? `Uploading ${i + 1} of ${files.length}…`
            : `Uploading…`,
      );
      const err = await uploadOne(kind, f);
      if (err) problems.push(`${f.name}: ${err}`);
    }
    if (skipped > 0)
      problems.push(`${skipped} ${skipped === 1 ? "file was" : "files were"} left out: your plan shows ${limits.photos} photos.`);
    setErrors(problems);
    setStatus(problems.length && problems.length >= files.length ? null : "Done.");
    setBusy(false);
  }

  function act(run: () => Promise<{ error?: string }>) {
    setErrors([]);
    setStatus(null);
    startTransition(async () => {
      const res = await run();
      if (res.error) setErrors([res.error]);
    });
  }

  return (
    <div className="flex flex-col gap-6">
      {/* Logo */}
      <div className="flex flex-wrap items-center gap-4">
        <div className="grid size-24 shrink-0 place-items-center overflow-hidden rounded-2xl border border-paper/10 bg-black">
          {logo ? (
            // eslint-disable-next-line @next/next/no-img-element -- storage URL, already sized
            <img src={mediaUrl(logo.path)} alt={`${clubName} logo`} className="max-h-full max-w-full object-contain p-2" />
          ) : (
            <span className="text-xs text-cream/40">No logo</span>
          )}
        </div>
        <div className="flex flex-col gap-2">
          <p className="font-semibold">Logo</p>
          <p className="text-sm text-cream/60">
            PNG with a see-through background works best. Up to {limits.logoMaxMb} MB.
          </p>
          <div>
            <button type="button" className={ghost} disabled={working} onClick={() => logoInput.current?.click()}>
              {logo ? "Replace logo" : "Upload logo"}
            </button>
          </div>
          <input
            ref={logoInput}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            className="sr-only"
            tabIndex={-1}
            aria-label="Choose a logo file"
            onChange={(e) => {
              void handle("logo", e.currentTarget.files);
              e.currentTarget.value = "";
            }}
          />
        </div>
      </div>

      <LogoCoins logo={logo?.path} coins={coins} clubName={clubName} />

      {/* Photos */}
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <p className="font-semibold">
            Photos{" "}
            {limits.photos > 0 && (
              <span className="font-normal text-cream/60">
                · {photos.length} of {limits.photos}
              </span>
            )}
          </p>
          {limits.photos > 0 && (
            <p className="text-sm text-cream/60">
              JPG, PNG or WebP. We shrink big photos for you (up to {limits.photoMaxMb} MB each after that).
            </p>
          )}
        </div>
        {limits.photos === 0 ? (
          <p className="text-sm text-cream/70">
            Photos come with a Basic (6 photos) or Gold (15 photos) plan.
          </p>
        ) : (
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {photos.map((p, i) => (
              <li key={p.id} className="relative overflow-hidden rounded-2xl border border-paper/10 bg-black">
                {/* eslint-disable-next-line @next/next/no-img-element -- storage URL, already shrunk */}
                <img
                  src={mediaUrl(p.path)}
                  alt={`${clubName} photo ${i + 1}`}
                  width={p.width ?? undefined}
                  height={p.height ?? undefined}
                  loading="lazy"
                  className={`aspect-[4/3] w-full object-cover ${i >= limits.photos ? "opacity-40" : ""}`}
                />
                {i === 0 && (
                  <span className="absolute left-2 top-2 rounded-md bg-hunt px-2 py-0.5 font-mono text-[10px] font-medium uppercase tracking-[0.15em] text-black">
                    Cover
                  </span>
                )}
                <div className="absolute inset-x-2 bottom-2 flex gap-1">
                  <button
                    type="button"
                    className={small}
                    disabled={working || i === 0}
                    aria-label={`Move photo ${i + 1} earlier`}
                    onClick={() => act(() => moveMedia(slug, p.id, -1))}
                  >
                    ←
                  </button>
                  <button
                    type="button"
                    className={small}
                    disabled={working || i === photos.length - 1}
                    aria-label={`Move photo ${i + 1} later`}
                    onClick={() => act(() => moveMedia(slug, p.id, 1))}
                  >
                    →
                  </button>
                  <button
                    type="button"
                    className={`${small} ml-auto`}
                    disabled={working}
                    aria-label={`Remove photo ${i + 1}`}
                    onClick={() => act(() => removeMedia(slug, p.id))}
                  >
                    Remove
                  </button>
                </div>
              </li>
            ))}
            {photosLeft > 0 && (
              <li>
                <button
                  type="button"
                  disabled={working}
                  onClick={() => photoInput.current?.click()}
                  className="grid aspect-[4/3] w-full place-items-center rounded-2xl border border-dashed border-paper/20 bg-panel text-sm font-semibold text-paper hover:border-hunt disabled:opacity-50"
                >
                  + Add photos
                  <span className="mt-1 block font-mono text-[11px] font-normal text-mist">{photosLeft} left</span>
                </button>
              </li>
            )}
          </ul>
        )}
        <input
          ref={photoInput}
          type="file"
          accept="image/*"
          multiple
          className="sr-only"
          tabIndex={-1}
          aria-label="Choose photos"
          onChange={(e) => {
            void handle("photo", e.currentTarget.files);
            e.currentTarget.value = "";
          }}
        />
      </div>

      {/* Video */}
      <div className="flex flex-col gap-3">
        <p className="font-semibold">
          Video{" "}
          {limits.videos > 0 && (
            <span className="font-normal text-cream/60">
              · MP4 or MOV, up to {limits.videoMaxSeconds} seconds and {limits.videoMaxMb} MB
            </span>
          )}
        </p>
        {limits.videos > 0 && (
          <div className="flex flex-col gap-1 rounded-2xl border border-cream/10 p-4 text-sm text-cream/80">
            <p className="font-semibold text-paper">Film it upright on a phone (9:16)</p>
            <p>
              Your video plays first in the photo strip at the top of your page, muted, then full screen with sound
              when a player taps it. The middle of the frame shows in the strip, so keep the courts and your sign in
              the band marked below. Sideways videos work too, they just show smaller.
            </p>
          </div>
        )}
        {limits.videos === 0 ? (
          <p className="text-sm text-cream/70">
            {tier === "basic" ? "Upgrade to Gold" : "Gold clubs can"} add a {limits.videoMaxSeconds}-second video to their page.
          </p>
        ) : (
          <>
            {videos.map((v) => {
              const upright = !v.width || !v.height || v.height >= v.width;
              return (
              <div key={v.id} className="flex flex-col gap-2">
                <div className={`relative ${upright ? "aspect-[9/16] w-56" : "aspect-video w-full max-w-xl"} overflow-hidden rounded-2xl bg-black`}>
                  <video src={mediaUrl(v.path)} controls playsInline preload="metadata" className="h-full w-full object-cover">
                    <track kind="captions" />
                  </video>
                  {upright && (
                    <div
                      aria-hidden
                      className="pointer-events-none absolute inset-x-0 top-[19%] h-[62%] border-y-2 border-dashed border-[#F2C14E]"
                    />
                  )}
                </div>
                <p className="text-xs text-cream/60">
                  {upright
                    ? "The dashed band is what shows in the photo strip on your page."
                    : "This video is sideways. It works, but an upright one fills the phone screen."}
                </p>
                <div>
                  <button type="button" className={ghost} disabled={working} onClick={() => act(() => removeMedia(slug, v.id))}>
                    Remove video
                  </button>
                </div>
              </div>
              );
            })}
            {videosLeft > 0 && (
              <div>
                <button type="button" className={btn} disabled={working} onClick={() => videoInput.current?.click()}>
                  Upload a video
                </button>
              </div>
            )}
          </>
        )}
        <input
          ref={videoInput}
          type="file"
          accept="video/mp4,video/quicktime,video/webm"
          className="sr-only"
          tabIndex={-1}
          aria-label="Choose a video"
          onChange={(e) => {
            void handle("video", e.currentTarget.files);
            e.currentTarget.value = "";
          }}
        />
      </div>

      <div aria-live="polite" className="flex flex-col gap-1 text-sm">
        {working && status && <p className="text-cream/80">{status}</p>}
        {!working && status && !errors.length && <p className="text-brand-300">{status}</p>}
        {errors.map((e) => (
          <p key={e} role="alert" className="text-red-400">
            {e}
          </p>
        ))}
      </div>
    </div>
  );
}
