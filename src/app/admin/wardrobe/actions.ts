"use server";

import { refresh } from "next/cache";
import { requireStaff } from "@/lib/auth";
import { friendlyError, type FormState } from "@/lib/forms";
import { createClient } from "@/lib/supabase/server";
import { LAYERS, RARITIES, SLOTS, SOURCES, itemSlug, missingBodies, titleCase } from "@/lib/wardrobe";

const text = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const whole = (v: string) => (v === "" ? null : Number.isInteger(Number(v)) ? Number(v) : NaN);
// A date picked in Admin starts at UK midnight (00:00Z in winter; good enough for a drop's day).
const day = (v: string, end = false) =>
  v ? new Date(`${v}T${end ? "23:59:59" : "00:00:00"}Z`).toISOString() : null;

type ItemFields = Record<string, unknown>;

function readItem(form: FormData): { error: string } | { fields: ItemFields } {
  const name = titleCase(text(form, "name"));
  const slot = text(form, "slot");
  const source = text(form, "source");
  const rarity = text(form, "rarity");
  const price = whole(text(form, "price_coins"));
  const stock = whole(text(form, "stock"));
  if (name.length < 2 || name.length > 60) return { error: "The name should be 2 to 60 characters." };
  if (!(SLOTS as readonly string[]).includes(slot)) return { error: "Pick a slot." };
  if (!(SOURCES as readonly string[]).includes(source)) return { error: "Pick how players get it." };
  if (!(RARITIES as readonly string[]).includes(rarity)) return { error: "Pick a rarity." };
  if (Number.isNaN(price) || (price !== null && (price < 1 || price > 1_000_000)))
    return { error: "Price should be whole coins." };
  if (source === "shop" && price === null) return { error: "Shop items need a price in coins." };
  if (Number.isNaN(stock) || (stock !== null && stock < 1))
    return { error: "Stock should be a whole number, or empty." };
  const build = slot === "body" ? text(form, "build") || "athletic" : null;
  const gender = text(form, "gender") || null;
  if (gender && !["female", "male"].includes(gender)) return { error: "Pick a gender, or Fits everyone." };
  if (slot === "body" && !gender) return { error: "A body needs a gender, so outfits switch with it." };
  const from = day(text(form, "available_from"));
  const until = day(text(form, "available_until"), true);
  if (from && until && until <= from) return { error: "The end date should be after the start date." };
  return {
    fields: {
      name,
      slot,
      build,
      gender,
      source,
      rarity,
      price_coins: source === "shop" ? price : null,
      brand: text(form, "brand") || null,
      limited: form.get("limited") === "on",
      stock,
      available_from: from,
      available_until: until,
      description: text(form, "description") || null,
      sort: whole(text(form, "sort")) || 0,
      updated_at: new Date().toISOString(),
    },
  };
}

export async function addItem(_: FormState, form: FormData): Promise<FormState> {
  await requireStaff(["editor"]);
  const read = readItem(form);
  if ("error" in read) return { error: read.error };
  const supabase = await createClient();
  const slug = itemSlug(String(read.fields.name), String(read.fields.slot));
  const { error } = await supabase.from("items").insert({ ...read.fields, slug, active: false } as never);
  if (error) return { error: friendlyError(error, "Couldn't add the item.") };
  refresh();
  return { ok: true, message: `${read.fields.name} added, switched off. Upload its art, then switch it on.` };
}

export async function saveItem(_: FormState, form: FormData): Promise<FormState> {
  await requireStaff(["editor"]);
  const id = Number(form.get("id"));
  const read = readItem(form);
  if ("error" in read) return { error: read.error };
  const supabase = await createClient();
  const active = form.get("active") === "on";
  if (active) {
    const { data: art } = await supabase.from("item_art").select("build, gender").eq("item_id", id);
    if (!art?.length) return { error: "Upload its art before switching it on." };
    // Female items need both female bodies, male items both male bodies, unisex all four (Sam, 18 Dec).
    const missing = missingBodies(
      { slot: String(read.fields.slot), gender: (read.fields.gender as string | null) ?? null },
      art,
    );
    if (missing.length) return { error: `It still needs art for ${missing.join(", ")} before it goes live.` };
  }
  const { error } = await supabase
    .from("items")
    .update({ ...read.fields, active } as never)
    .eq("id", id);
  if (error) return { error: friendlyError(error, "Couldn't save the item.") };
  refresh();
  return { ok: true, message: "Saved." };
}

export async function uploadArt(_: FormState, form: FormData): Promise<FormState> {
  await requireStaff(["editor"]);
  const itemId = Number(form.get("item_id"));
  const layer = text(form, "layer");
  const build = text(form, "build") || "any";
  const gender = text(form, "gender") || "any";
  const opacity = Number(text(form, "opacity") || "100") / 100;
  const part = text(form, "part") || "flat";
  const variant = text(form, "variant").toLowerCase();
  const tone = text(form, "tone").toLowerCase();
  const file = form.get("file");
  if (!(LAYERS as readonly string[]).includes(layer)) return { error: "Pick a layer." };
  if (!["any", "athletic", "broad"].includes(build)) return { error: "Pick a build." };
  if (!["any", "female", "male"].includes(gender)) return { error: "Pick a body gender." };
  if (!(opacity > 0 && opacity <= 1)) return { error: "Opacity is 1 to 100%." };
  if (!["flat", "fill", "shade", "line"].includes(part)) return { error: "Pick a part." };
  if (!/^[a-z_-]{0,30}$/.test(variant) || !/^[a-z0-9-]{0,40}$/.test(tone))
    return { error: "Variant and tone are short lower-case codes." };
  if (!(file instanceof File) || !file.size) return { error: "Pick a file." };
  if (file.size > 5_000_000) return { error: "Art files must be under 5 MB." };
  const ext = { "image/png": "png", "image/webp": "webp", "image/svg+xml": "svg" }[file.type];
  if (!ext) return { error: "Upload a PNG, WebP or SVG." };
  const supabase = await createClient();
  const { data: item } = await supabase.from("items").select("slug").eq("id", itemId).maybeSingle();
  if (!item) return { error: "That item doesn't exist." };
  const path = `${item.slug}/${[layer, build, gender, variant || "base", part, tone || "all"].join("_")}_${Date.now()}.${ext}`;
  const up = await supabase.storage
    .from("wardrobe")
    .upload(path, file, { contentType: file.type, upsert: false });
  if (up.error) return { error: "Couldn't upload the file." };
  const { error } = await supabase
    .from("item_art")
    .upsert(
      { item_id: itemId, layer, build, gender, part, variant, tone, path, opacity },
      { onConflict: "item_id,build,gender,layer,variant,part,tone" },
    );
  if (error) return { error: friendlyError(error, "Couldn't save the art.") };
  refresh();
  return { ok: true, message: "Art uploaded. It replaces any stand-in for the same layer, body and part." };
}

export async function removeArt(_: FormState, form: FormData): Promise<FormState> {
  await requireStaff(["editor"]);
  const id = Number(form.get("art_id"));
  const supabase = await createClient();
  const { data: row } = await supabase.from("item_art").select("path").eq("id", id).maybeSingle();
  const { error } = await supabase.from("item_art").delete().eq("id", id);
  if (error) return { error: friendlyError(error, "Couldn't remove the art.") };
  if (row && !row.path.startsWith("app:")) await supabase.storage.from("wardrobe").remove([row.path]);
  refresh();
  return { ok: true, message: "Removed." };
}

export async function addFeatured(_: FormState, form: FormData): Promise<FormState> {
  await requireStaff(["editor"]);
  const itemId = Number(form.get("item_id"));
  if (!Number.isInteger(itemId) || itemId <= 0) return { error: "Pick an item." };
  const starts = day(text(form, "starts_at"));
  const ends = day(text(form, "ends_at"), true);
  if (starts && ends && ends <= starts) return { error: "The end date should be after the start date." };
  const supabase = await createClient();
  const { error } = await supabase.from("shop_featured").insert({
    item_id: itemId,
    headline: titleCase(text(form, "headline")) || null,
    sort: whole(text(form, "sort")) || 0,
    starts_at: starts,
    ends_at: ends,
  });
  if (error) return { error: friendlyError(error, "Couldn't add it to the carousel.") };
  refresh();
  return { ok: true, message: "Added to the carousel." };
}

export async function removeFeatured(_: FormState, form: FormData): Promise<FormState> {
  await requireStaff(["editor"]);
  const supabase = await createClient();
  const { error } = await supabase
    .from("shop_featured")
    .delete()
    .eq("id", Number(form.get("id")));
  if (error) return { error: friendlyError(error, "Couldn't remove it.") };
  refresh();
  return { ok: true, message: "Removed from the carousel." };
}

/** Adds a brand store, or saves the one with this id. */
export async function saveBrand(_: FormState, form: FormData): Promise<FormState> {
  await requireStaff(["editor"]);
  const id = text(form, "id") ? Number(form.get("id")) : null;
  const name = text(form, "name");
  const colour = text(form, "colour");
  const headline = text(form, "headline");
  const about = text(form, "about");
  if (name.length < 2 || name.length > 60) return { error: "The brand name should be 2 to 60 characters." };
  if (!/^#[0-9a-f]{6}$/i.test(colour)) return { error: "Pick the brand's colour." };
  if (headline && (headline.length < 2 || headline.length > 40)) return { error: "Keep the headline to 40 characters." };
  if (about && (about.length < 2 || about.length > 160)) return { error: "Keep the line about them to 160 characters." };
  const slug = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  if (slug.length < 2) return { error: "The name needs at least two letters or numbers." };
  const fields = {
    name,
    colour,
    headline: headline || null,
    about: about || null,
    sort: whole(text(form, "sort")) || 0,
    active: form.get("active") === "on",
  };
  const supabase = await createClient();
  // The address stays put when a store is renamed, so links to it keep working.
  const { error } = id
    ? await supabase.from("shop_brands").update(fields).eq("id", id)
    : await supabase.from("shop_brands").insert({ ...fields, slug });
  if (error) return { error: friendlyError(error, "Couldn't save the store. Is there already one with that name?") };
  refresh();
  return { ok: true, message: `${name} saved.` };
}

/** Sets or clears the item prize for a quest or a level. */
export async function setPrize(_: FormState, form: FormData): Promise<FormState> {
  await requireStaff(["editor"]);
  const kind = text(form, "kind");
  const target = Number(form.get("target"));
  const itemId = text(form, "item_id") ? Number(form.get("item_id")) : null;
  if (!Number.isInteger(target) || target <= 0)
    return { error: kind === "level" ? "Pick a level." : "Pick a quest." };
  const supabase = await createClient();
  if (kind === "level") {
    if (target < 2) return { error: "Level prizes start at level 2." };
    const { error } = itemId
      ? await supabase
          .from("level_items")
          .upsert({ level: target, item_id: itemId }, { onConflict: "level,item_id" })
      : await supabase.from("level_items").delete().eq("level", target);
    if (error) return { error: friendlyError(error, "Couldn't save the level prize.") };
  } else {
    const { error } = await supabase.from("quests").update({ prize_item_id: itemId }).eq("id", target);
    if (error) return { error: friendlyError(error, "Couldn't save the quest prize.") };
  }
  refresh();
  return {
    ok: true,
    message: itemId
      ? "Prize set. Hunter Pro players who already qualify get it on their next scan."
      : "Prize removed.",
  };
}
