"use server";

import { refresh } from "next/cache";
import { requireStaff } from "@/lib/auth";
import { friendlyError, type FormState } from "@/lib/forms";
import { parseCodes } from "@/lib/reward-codes";
import { createClient } from "@/lib/supabase/server";

const text = (f: FormData, k: string) => String(f.get(k) ?? "").trim();

export async function addRetailer(_: FormState, form: FormData): Promise<FormState> {
  await requireStaff(["editor"]);
  const name = text(form, "name");
  let website = text(form, "website_url");
  if (website && !/^https?:\/\//i.test(website)) website = `https://${website}`;
  if (name.length < 2) return { error: "Add the retailer's name." };
  const supabase = await createClient();
  const { error } = await supabase.from("retailers").insert({ name, website_url: website || null });
  if (error) return { error: friendlyError(error, "Couldn't add the retailer.") };
  refresh();
  return { ok: true, message: `${name} added.` };
}

export async function addReward(_: FormState, form: FormData): Promise<FormState> {
  await requireStaff(["editor"]);
  const retailerId = Number(form.get("retailer_id"));
  const title = text(form, "title");
  const expires = text(form, "expires_at");
  const coinPrice = parseCoinPrice(text(form, "coin_price"));
  if (coinPrice === undefined) return { error: "Coin price should be a whole number, or empty." };
  if (!Number.isInteger(retailerId) || retailerId <= 0) return { error: "Pick a retailer." };
  if (title.length < 3 || title.length > 80) return { error: "The title should be 3 to 80 characters." };
  const supabase = await createClient();
  const { error } = await supabase.from("rewards").insert({
    retailer_id: retailerId,
    title,
    details: text(form, "details") || null,
    terms: text(form, "terms") || null,
    pro_only: form.get("pro_only") === "on",
    kind: form.get("physical") === "on" ? "physical" : "code",
    coin_price: form.get("physical") === "on" ? null : coinPrice,
    // End of the chosen day, UK time.
    expires_at: expires ? new Date(`${expires}T23:59:59Z`).toISOString() : null,
  });
  if (error) return { error: friendlyError(error, "Couldn't add the reward.") };
  refresh();
  return {
    ok: true,
    message:
      form.get("physical") === "on"
        ? "Posted reward added. Attach it to quests in the Quest Builder, then switch it on."
        : "Reward added. Now upload its codes.",
  };
}

export async function uploadCodes(_: FormState, form: FormData): Promise<FormState> {
  await requireStaff(["editor"]);
  const rewardId = Number(form.get("reward_id"));
  if (!Number.isInteger(rewardId) || rewardId <= 0) return { error: "Pick a reward." };
  const file = form.get("file");
  let body = text(form, "codes");
  if (file instanceof File && file.size > 0) {
    if (file.size > 2_000_000) return { error: "That file is over 2 MB." };
    body += "\n" + (await file.text());
  }
  const { codes, skipped } = parseCodes(body);
  if (!codes.length) return { error: "No codes found. Paste one per line or upload a .csv or .txt file." };
  const supabase = await createClient();
  let added = 0;
  for (let i = 0; i < codes.length; i += 500) {
    const { data, error } = await supabase
      .from("reward_codes")
      .upsert(
        codes.slice(i, i + 500).map((code) => ({ reward_id: rewardId, code })),
        { onConflict: "reward_id,code", ignoreDuplicates: true },
      )
      .select("id");
    if (error) return { error: friendlyError(error, "Couldn't save the codes.") };
    added += data?.length ?? 0;
  }
  refresh();
  const dupes = codes.length - added + skipped;
  return {
    ok: true,
    message: `${added} codes added.${dupes ? ` ${dupes} skipped (duplicates or too short).` : ""}`,
  };
}

export async function toggleReward(form: FormData) {
  await requireStaff(["editor"]);
  const id = Number(form.get("id"));
  if (!Number.isInteger(id)) return;
  const supabase = await createClient();
  const { error } = await supabase
    .from("rewards")
    .update({ active: form.get("active") === "on" })
    .eq("id", id);
  if (error) throw new Error(error.message);
  refresh();
}

/** Empty means "not for sale". Returns undefined when the value isn't usable. */
function parseCoinPrice(v: string): number | null | undefined {
  if (!v) return null;
  const n = Number(v);
  return Number.isInteger(n) && n >= 1 && n <= 1_000_000 ? n : undefined;
}

/** Sets how many coins a player spends to unlock this reward (empty: coins can't buy it). */
export async function setCoinPrice(form: FormData) {
  await requireStaff(["editor"]);
  const id = Number(form.get("id"));
  const price = parseCoinPrice(text(form, "coin_price"));
  if (!Number.isInteger(id) || price === undefined) return;
  const supabase = await createClient();
  const { error } = await supabase.from("rewards").update({ coin_price: price }).eq("id", id);
  if (error) throw new Error(error.message);
  refresh();
}

/** Marks a posted reward as sent (or cancelled). */
export async function markShipment(form: FormData) {
  await requireStaff(["editor"]);
  const id = Number(form.get("id"));
  const status = text(form, "status");
  if (!Number.isInteger(id) || !["shipped", "cancelled", "address_given"].includes(status)) return;
  const supabase = await createClient();
  const { error } = await supabase.rpc("mark_shipment", { shipment: id, new_status: status });
  if (error) throw new Error(error.message);
  refresh();
}
