import { publicEnv } from "@/lib/env";

/** Club photos, video and logo: limits, file checks and public URLs. Shared by server and browser. */

export const MEDIA_BUCKET = "club-media";
export type MediaKind = "photo" | "video" | "logo";

export const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;
export const VIDEO_TYPES = ["video/mp4", "video/quicktime", "video/webm"] as const;

/** Longest edge after shrinking in the browser. Big enough for a full-width phone screen at 3x. */
export const SHRINK_TO: Record<"photo" | "logo", number> = { photo: 2000, logo: 1000 };

export type MediaLimits = {
  photoMaxMb: number;
  logoMaxMb: number;
  videoMaxMb: number;
  videoMaxSeconds: number;
  /** How many the club's current plan shows. */
  photos: number;
  videos: number;
};

export const DEFAULT_LIMITS: MediaLimits = {
  photoMaxMb: 5,
  logoMaxMb: 2,
  videoMaxMb: 50,
  videoMaxSeconds: 60,
  photos: 0,
  videos: 0,
};

const MB = 1024 * 1024;

export function maxBytes(kind: MediaKind, limits: MediaLimits) {
  const mb = kind === "video" ? limits.videoMaxMb : kind === "logo" ? limits.logoMaxMb : limits.photoMaxMb;
  return mb * MB;
}

export function formatMb(bytes: number) {
  const mb = bytes / MB;
  return `${mb < 10 ? mb.toFixed(1) : Math.round(mb)} MB`;
}

/** First problem with a picked file before it is shrunk or uploaded, or null when it looks fine. */
export function checkPicked(kind: MediaKind, file: { type: string; size: number }, limits: MediaLimits) {
  if (kind === "video") {
    if (!(VIDEO_TYPES as readonly string[]).includes(file.type)) return "Videos must be MP4, MOV or WebM.";
    if (file.size > maxBytes("video", limits))
      return `That video is ${formatMb(file.size)}. The limit is ${limits.videoMaxMb} MB.`;
    return null;
  }
  // Photos are shrunk before upload, so allow big originals in. HEIC is not readable by most browsers.
  if (!file.type.startsWith("image/")) return "Pick a photo (JPG, PNG or WebP).";
  if (/hei[cf]/i.test(file.type)) return "That photo is HEIC. Save it as JPG first, or pick it from Photos.";
  if (file.size > 40 * MB) return `That photo is ${formatMb(file.size)}, too big to open. Try a smaller copy.`;
  return null;
}

/** Problem with the file that would be uploaded (after shrinking), or null. */
export function checkReady(kind: MediaKind, file: { type: string; size: number }, limits: MediaLimits) {
  if (kind !== "video" && !(IMAGE_TYPES as readonly string[]).includes(file.type))
    return "Photos and logos must be JPG, PNG or WebP.";
  const max = maxBytes(kind, limits);
  if (file.size > max) return `That file is ${formatMb(file.size)} even after shrinking. The limit is ${formatMb(max)}.`;
  return null;
}

export function checkVideoLength(seconds: number, limits: MediaLimits) {
  return seconds > limits.videoMaxSeconds + 0.5
    ? `That video is ${Math.round(seconds)} seconds. Keep it to ${limits.videoMaxSeconds} seconds or less.`
    : null;
}

/** Size that fits inside a box of `edge` on its longest side, never enlarged. */
export function fitWithin(width: number, height: number, edge: number) {
  const scale = Math.min(1, edge / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

export function extensionFor(type: string) {
  return (
    { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "video/mp4": "mp4", "video/quicktime": "mov", "video/webm": "webm" }[
      type
    ] ?? "bin"
  );
}

/** Storage path: <club id>/<kind>/<random>.<ext>. The folder is what the upload rules check. */
export function mediaPath(clubId: number, kind: MediaKind, type: string, id: string) {
  return `${clubId}/${kind}/${id}.${extensionFor(type)}`;
}

export function isMediaPath(clubId: number, path: string) {
  return new RegExp(`^${clubId}/(photo|video|logo)/[A-Za-z0-9-]{8,64}\\.(jpg|png|webp|mp4|mov|webm)$`).test(path);
}

export function mediaUrl(path: string) {
  return `${publicEnv.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/${MEDIA_BUCKET}/${path
    .split("/")
    .map(encodeURIComponent)
    .join("/")}`;
}

/** Reads the media.* settings rows into limits for a club on the given tier. */
export function limitsFrom(rows: { key: string; value: unknown }[], tier: string): MediaLimits {
  const get = (k: string, d: number) => {
    const v = Number(rows.find((r) => r.key === k)?.value);
    return Number.isFinite(v) && v >= 0 ? v : d;
  };
  const paid = tier === "basic" || tier === "gold";
  return {
    photoMaxMb: get("media.photo_max_mb", DEFAULT_LIMITS.photoMaxMb),
    logoMaxMb: get("media.logo_max_mb", DEFAULT_LIMITS.logoMaxMb),
    videoMaxMb: get("media.video_max_mb", DEFAULT_LIMITS.videoMaxMb),
    videoMaxSeconds: get("media.video_max_seconds", DEFAULT_LIMITS.videoMaxSeconds),
    photos: paid ? get(`media.photos.${tier}`, tier === "gold" ? 15 : 6) : 0,
    videos: paid ? get(`media.videos.${tier}`, tier === "gold" ? 1 : 0) : 0,
  };
}
