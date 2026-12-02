"use server";

import { updateTag } from "next/cache";
import { requireStaff } from "@/lib/auth";
import { parseCsvObjects } from "@/lib/csv";
import { CLUBS_TAG } from "@/lib/data/clubs";
import { normalisePostcode } from "@/lib/geo";
import { countyName, lookupPostcodes, type PostcodeInfo } from "@/lib/postcodes";
import { createClient } from "@/lib/supabase/server";

export type ActionState = { message?: string; error?: string };

const slugify = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

/** Makes sure county/region areas exist for these postcodes and returns area slugs per postcode. */
async function ensureAreas(infos: Map<string, PostcodeInfo>) {
  const supabase = await createClient();
  const rows = new Map<string, { kind: "county" | "region"; name: string; slug: string }>();
  for (const info of infos.values()) {
    const county = countyName(info);
    if (county)
      rows.set(`county-${slugify(county)}`, {
        kind: "county",
        name: county,
        slug: `county-${slugify(county)}`,
      });
  }
  if (rows.size) {
    const { error } = await supabase
      .from("areas")
      .upsert([...rows.values()], { onConflict: "slug", ignoreDuplicates: true });
    if (error) throw new Error(`Could not save areas: ${error.message}`);
  }
  return (info: PostcodeInfo) => {
    const county = countyName(info);
    return county ? [`county-${slugify(county)}`] : [];
  };
}

/**
 * CSV import. Columns (header names, any order): name, postcode, lat, lng, address, town,
 * website, google_place_id, slug, courts_note. Rows without lat/lng are located by postcode.
 */
export async function importClubsCsv(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireStaff(["editor"]);
  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) return { error: "Choose a CSV file first." };
  if (file.size > 2_000_000) return { error: "That file is over 2 MB. Split it into smaller files." };

  const records = parseCsvObjects(await file.text());
  if (!records.length) return { error: "The file has no rows." };
  if (!("name" in records[0])) return { error: 'The first row must be headers, including "name".' };

  const postcodes = records
    .map((r) => normalisePostcode(r.postcode ?? ""))
    .filter((p): p is string => !!p?.includes(" "));
  let infos = new Map<string, PostcodeInfo>();
  try {
    infos = await lookupPostcodes(postcodes);
  } catch {
    // Rows that have lat/lng still import; the rest are reported as skipped.
  }
  const areasFor = await ensureAreas(infos);

  const rows = records.map((r) => {
    const pc = normalisePostcode(r.postcode ?? "");
    const info = pc ? infos.get(pc) : undefined;
    const hasCoords = r.lat && r.lng && !Number.isNaN(Number(r.lat)) && !Number.isNaN(Number(r.lng));
    return {
      name: r.name,
      slug: r.slug || undefined,
      google_place_id: r.google_place_id || undefined,
      address: r.address || undefined,
      town: r.town || info?.district || undefined,
      postcode: info?.postcode ?? pc ?? undefined,
      website: r.website || undefined,
      courts_note: r.courts_note || undefined,
      lat: hasCoords ? Number(r.lat) : info?.lat,
      lng: hasCoords ? Number(r.lng) : info?.lng,
      precision: hasCoords ? "exact" : "postcode",
      areas: info ? areasFor(info) : undefined,
      source: "csv",
    };
  });

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("import_clubs", { rows });
  if (error) return { error: `Import failed: ${error.message}` };
  updateTag(CLUBS_TAG);
  const r = data as { inserted: number; updated: number; skipped: number };
  return {
    message: `Imported: ${r.inserted} new, ${r.updated} updated, ${r.skipped} skipped (no name or location found).`,
  };
}

/** Moves approximate pins onto their exact postcode and links each club to its county. */
export async function refineLocations(): Promise<ActionState> {
  await requireStaff(["editor"]);
  const supabase = await createClient();
  const { data: clubs, error } = await supabase
    .from("clubs")
    .select("id, slug, name, postcode, location_precision")
    .not("postcode", "is", null);
  if (error) return { error: error.message };

  let infos: Map<string, PostcodeInfo>;
  try {
    infos = await lookupPostcodes(clubs.map((c) => c.postcode!));
  } catch {
    return { error: "The postcode service didn't answer. Try again in a minute." };
  }
  const areasFor = await ensureAreas(infos);

  type Moving = {
    slug: string;
    name: string;
    lat: number;
    lng: number;
    precision: "postcode";
    areas: string[];
  };
  const moving: Moving[] = [];
  const linkOnly: { clubId: number; areas: string[] }[] = [];
  for (const c of clubs) {
    const info = infos.get(c.postcode!.toUpperCase());
    if (!info) continue;
    if (c.location_precision === "district" || c.location_precision === "town") {
      moving.push({
        slug: c.slug,
        name: c.name,
        lat: info.lat,
        lng: info.lng,
        precision: "postcode",
        areas: areasFor(info),
      });
    } else {
      linkOnly.push({ clubId: c.id, areas: areasFor(info) });
    }
  }

  if (moving.length) {
    const { error: e } = await supabase.rpc("import_clubs", { rows: moving });
    if (e) return { error: e.message };
  }
  // Clubs whose pins are already exact only need their county link.
  for (const r of linkOnly) {
    const { data: areas } = await supabase.from("areas").select("id").in("slug", r.areas);
    if (areas?.length) {
      await supabase.from("club_areas").upsert(
        areas.map((a) => ({ club_id: r.clubId, area_id: a.id })),
        {
          onConflict: "club_id,area_id",
          ignoreDuplicates: true,
        },
      );
    }
  }
  const rows = [...moving, ...linkOnly];
  updateTag(CLUBS_TAG);
  const missing = clubs.length - rows.length;
  return {
    message: `Moved ${moving.length} pins to their exact postcode and linked ${rows.length} clubs to their county.${
      missing ? ` ${missing} postcodes weren't recognised.` : ""
    }`,
  };
}

/** Approve (list as unclaimed), reject, or send back to review the ticked clubs. */
export async function reviewClubs(formData: FormData) {
  await requireStaff(["editor"]);
  const decision = String(formData.get("decision"));
  if (!["unclaimed", "rejected", "hidden"].includes(decision)) return;
  const ids = formData
    .getAll("ids")
    .map(Number)
    .filter((n) => Number.isInteger(n) && n > 0);
  if (!ids.length) return;
  const supabase = await createClient();
  const { error } = await supabase.rpc("review_clubs", {
    ids,
    decision: decision as "unclaimed" | "rejected" | "hidden",
  });
  if (error) throw new Error(error.message);
  updateTag(CLUBS_TAG);
}

/** Switches partner status for the ticked clubs. Creates each club's QR code the first time. */
async function setPartners(formData: FormData, active: boolean) {
  await requireStaff(["editor"]);
  const ids = formData
    .getAll("ids")
    .map(Number)
    .filter((n) => Number.isInteger(n) && n > 0);
  const supabase = await createClient();
  for (const id of ids) {
    const { error } = await supabase.rpc("set_partner", { target_club: id, active });
    if (error) throw new Error(error.message);
  }
  if (ids.length) updateTag(CLUBS_TAG);
}

// Separate actions: React replaces a button's name when it has its own formAction.
export async function makePartners(formData: FormData) {
  await setPartners(formData, true);
}

export async function pausePartners(formData: FormData) {
  await setPartners(formData, false);
}

/** Merges a duplicate into the club that stays. Takes slugs, as shown in each club's web address. */
export async function mergeClubs(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireStaff(["editor"]);
  const clean = (v: FormDataEntryValue | null) =>
    String(v ?? "")
      .trim()
      .replace(/^.*\/clubs\//, "")
      .replace(/[/?#].*$/, "");
  const keepSlug = clean(formData.get("keep"));
  const removeSlug = clean(formData.get("remove"));
  if (!keepSlug || !removeSlug) return { error: "Enter both clubs." };
  const supabase = await createClient();
  const { data } = await supabase.from("clubs").select("id, slug, name").in("slug", [keepSlug, removeSlug]);
  const keep = data?.find((c) => c.slug === keepSlug);
  const remove = data?.find((c) => c.slug === removeSlug);
  if (!keep || !remove) return { error: "Couldn't find one of those clubs. Paste the club's page address or its slug." };
  const { error } = await supabase.rpc("merge_clubs", { keep: keep.id, remove: remove.id });
  if (error) return { error: error.message };
  updateTag(CLUBS_TAG);
  return { message: `Merged ${remove.name} into ${keep.name}.` };
}
