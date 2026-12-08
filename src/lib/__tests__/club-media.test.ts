import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/env", () => ({ publicEnv: { NEXT_PUBLIC_SUPABASE_URL: "https://x.supabase.co" } }));

const {
  checkPicked,
  checkReady,
  checkVideoLength,
  DEFAULT_LIMITS,
  fitWithin,
  isMediaPath,
  limitsFrom,
  mediaPath,
  mediaUrl,
} = await import("@/lib/club-media");

const MB = 1024 * 1024;
const gold = { ...DEFAULT_LIMITS, photos: 15, videos: 1 };

describe("club media checks", () => {
  it("refuses videos of the wrong type or over the size limit", () => {
    expect(checkPicked("video", { type: "video/avi", size: MB }, gold)).toMatch(/MP4/);
    expect(checkPicked("video", { type: "video/mp4", size: 51 * MB }, gold)).toMatch(/limit is 50 MB/);
    expect(checkPicked("video", { type: "video/mp4", size: 49 * MB }, gold)).toBeNull();
  });

  it("lets big photo originals in (they get shrunk) but not HEIC or non-images", () => {
    expect(checkPicked("photo", { type: "image/jpeg", size: 12 * MB }, gold)).toBeNull();
    expect(checkPicked("photo", { type: "image/heic", size: MB }, gold)).toMatch(/HEIC/);
    expect(checkPicked("photo", { type: "application/pdf", size: MB }, gold)).toMatch(/photo/);
  });

  it("checks the shrunk file against the per-kind limit", () => {
    expect(checkReady("photo", { type: "image/webp", size: 4 * MB }, gold)).toBeNull();
    expect(checkReady("photo", { type: "image/webp", size: 6 * MB }, gold)).toMatch(/5\.0 MB/);
    expect(checkReady("logo", { type: "image/png", size: 3 * MB }, gold)).toMatch(/2\.0 MB/);
    expect(checkReady("logo", { type: "image/gif", size: 1000 }, gold)).toMatch(/JPG, PNG or WebP/);
  });

  it("checks video length", () => {
    expect(checkVideoLength(60.3, gold)).toBeNull();
    expect(checkVideoLength(75, gold)).toMatch(/75 seconds/);
  });

  it("shrinks to fit without enlarging", () => {
    expect(fitWithin(4000, 3000, 2000)).toEqual({ width: 2000, height: 1500 });
    expect(fitWithin(800, 600, 2000)).toEqual({ width: 800, height: 600 });
  });

  it("builds and recognises storage paths", () => {
    const p = mediaPath(42, "photo", "image/webp", "a1b2c3d4-e5f6");
    expect(p).toBe("42/photo/a1b2c3d4-e5f6.webp");
    expect(isMediaPath(42, p)).toBe(true);
    expect(isMediaPath(43, p)).toBe(false);
    expect(isMediaPath(42, "42/photo/../../x.webp")).toBe(false);
    expect(mediaUrl(p)).toBe("https://x.supabase.co/storage/v1/object/public/club-media/42/photo/a1b2c3d4-e5f6.webp");
  });

  it("reads plan allowances from settings", () => {
    const rows = [
      { key: "media.photos.basic", value: 6 },
      { key: "media.photos.gold", value: 15 },
      { key: "media.videos.gold", value: 1 },
      { key: "media.photo_max_mb", value: 8 },
    ];
    expect(limitsFrom(rows, "inactive")).toMatchObject({ photos: 0, videos: 0 });
    expect(limitsFrom(rows, "basic")).toMatchObject({ photos: 6, videos: 0, photoMaxMb: 8 });
    expect(limitsFrom(rows, "gold")).toMatchObject({ photos: 15, videos: 1 });
  });
});
