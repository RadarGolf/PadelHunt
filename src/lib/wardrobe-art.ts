import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import sharp from "sharp";
import type { Database } from "@/lib/database.types";
import { ART_SCALE, ART_SIZES, CANVAS, type Choices } from "@/lib/wardrobe";

/** The biggest file an editor can upload. Vercel stops requests at 4.5 MB, and next.config.ts matches that. */
export const MAX_ART = 4_000_000;

type Cut = { files: Record<(typeof ART_SIZES)[number], Buffer>; box: { x: number; y: number; w: number; h: number } };

/**
 * Turns one full-canvas PNG or WebP into what the app loads: cropped to its art and saved as WebP in three
 * sizes. The same steps as scripts/build-character-art.py, box snapping included.
 */
export async function cutArt(file: Buffer): Promise<Cut | { error: string }> {
  let raw;
  try {
    raw = await sharp(file, { limitInputPixels: 20_000_000 }).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  } catch {
    return { error: "Upload a transparent PNG or WebP." };
  }
  const { data, info } = raw;
  if (info.width !== CANVAS.w || info.height !== CANVAS.h || info.channels !== 4)
    return { error: `The picture must be ${CANVAS.w} × ${CANVAS.h}, with the piece already in place. This one is ${info.width} × ${info.height}.` };
  let [x0, y0, x1, y1] = [CANVAS.w, CANVAS.h, 0, 0];
  for (let y = 0; y < CANVAS.h; y++)
    for (let x = 0; x < CANVAS.w; x++) {
      if (data[(y * CANVAS.w + x) * 4 + 3] <= 3) continue;
      if (x < x0) x0 = x;
      if (x >= x1) x1 = x + 1;
      if (y < y0) y0 = y;
      y1 = y + 1;
    }
  if (!x1) return { error: "That picture is empty." };
  if (x0 === 0 && y0 === 0 && x1 === CANVAS.w && y1 === CANVAS.h) return { error: "That picture has a background. It needs to be transparent." };
  const x = Math.floor(x0 / 17) * 17;
  const y = Math.floor(y0 / 17) * 17;
  const box = { x, y, w: Math.ceil(x1 / 17) * 17 - x, h: Math.ceil(y1 / 17) * 17 - y };
  const art = sharp(data, { raw: { width: CANVAS.w, height: CANVAS.h, channels: 4 } }).extract({ left: x, top: y, width: box.w, height: box.h });
  const files = {} as Cut["files"];
  for (const size of ART_SIZES) {
    const k = ART_SCALE[size];
    files[size] = await art
      .clone()
      .resize(Math.round(box.w * k), Math.round(box.h * k), { fit: "fill" })
      .webp({ quality: 85 })
      .toBuffer();
  }
  return { files, box };
}

/** Removes an uploaded picture's three files. Files that ship with the website stay. */
export async function removeFiles(supabase: SupabaseClient<Database>, path: string): Promise<void> {
  if (path.startsWith("site:") || path.startsWith("app:")) return;
  await supabase.storage.from("wardrobe").remove(ART_SIZES.map((s) => `${s}/${path}.webp`));
}

/** Everything a hunter can be right now: live heads and colours. An exclusive head is one person's, so other items don't need art for it. */
export async function getChoices(supabase: SupabaseClient<Database>): Promise<Choices> {
  const [{ data: heads }, { data: colours }] = await Promise.all([
    supabase.from("items").select("head").eq("slot", "body").eq("active", true).neq("source", "exclusive").order("sort"),
    supabase.from("character_colours").select("kind, code").eq("active", true).order("sort"),
  ]);
  const of = (kind: string) => (colours ?? []).filter((c) => c.kind === kind).map((c) => c.code);
  return {
    heads: [...new Set((heads ?? []).flatMap((h) => (h.head ? [h.head] : [])))],
    skins: of("skin"),
    hair_colours: of("hair"),
    eye_colours: of("eye"),
  };
}
