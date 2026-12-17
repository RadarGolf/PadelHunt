"use server";

import { refresh } from "next/cache";
import { requireStaff } from "@/lib/auth";
import { friendlyError, type FormState } from "@/lib/forms";
import { createClient } from "@/lib/supabase/server";

const text = (f: FormData, k: string) => String(f.get(k) ?? "").trim();

/** Coin value and the default pack discount (Settings rows, admin only). */
export async function saveCoinValue(_: FormState, form: FormData): Promise<FormState> {
  const { userId } = await requireStaff(["admin"]);
  const pence = Number(text(form, "pence_per_100"));
  const discount = Number(text(form, "pack_discount_pct"));
  if (!Number.isInteger(pence) || pence < 1 || pence > 10_000) return { error: "Coin value should be whole pence per 100 coins." };
  if (!Number.isInteger(discount) || discount < 0 || discount > 90) return { error: "The pack discount should be 0 to 90%." };
  const supabase = await createClient();
  for (const [key, value] of [
    ["shop.pence_per_100_coins", pence],
    ["shop.pack_discount_pct", discount],
  ] as const) {
    const { error } = await supabase.from("settings").update({ value, updated_by: userId }).eq("key", key);
    if (error) return { error: friendlyError(error, "Couldn't save. Only admins can change coin prices.") };
  }
  refresh();
  return { ok: true, message: "Saved. Update the store prices to match the new list." };
}

export async function saveProduct(_: FormState, form: FormData): Promise<FormState> {
  await requireStaff(["admin"]);
  const productId = text(form, "product_id");
  const isNew = form.get("new") === "1";
  const kind = text(form, "kind");
  const coins = Number(text(form, "coins"));
  const discountRaw = text(form, "discount_pct");
  const discount = discountRaw === "" ? null : Number(discountRaw);
  if (!/^[a-z0-9_.]{3,100}$/.test(productId)) return { error: "The store product ID is lower case, like ph_coins_1000." };
  if (!["pack", "item"].includes(kind)) return { error: "Pick pack or single item." };
  if (!Number.isInteger(coins) || coins < 1) return { error: "Coins should be a whole number." };
  if (discount !== null && (!Number.isInteger(discount) || discount < 0 || discount > 90)) return { error: "Discount 0 to 90%." };
  const row = {
    product_id: productId,
    kind,
    coins,
    // Packs always show a discount (Sam, 17 Dec): the toggle switches it on or off for that pack.
    discount_pct: kind === "pack" ? (form.get("discount_on") === "on" ? discount : 0) : null,
    label: text(form, "label") || null,
    active: isNew ? true : form.get("active") === "on",
    sort: Number(text(form, "sort")) || 0,
  };
  const supabase = await createClient();
  const { error } = isNew
    ? await supabase.from("coin_products").insert(row)
    : await supabase.from("coin_products").update(row).eq("product_id", productId);
  if (error) return { error: friendlyError(error, "Couldn't save the product.") };
  refresh();
  return { ok: true, message: isNew ? "Added. Create the same product ID in App Store Connect, Google Play and RevenueCat." : "Saved." };
}

export async function adjustCoins(_: FormState, form: FormData): Promise<FormState> {
  await requireStaff(["admin"]);
  const handle = text(form, "handle").replace(/^@/, "").toLowerCase();
  const amount = Number(text(form, "amount"));
  if (!Number.isInteger(amount) || amount === 0) return { error: "Pick a whole number of coins, minus to take some away." };
  const supabase = await createClient();
  const { data: player } = await supabase.from("profiles").select("id").eq("handle", handle).maybeSingle();
  if (!player) return { error: `No player called @${handle}.` };
  const { data, error } = await supabase.rpc("staff_adjust_coins", { target_user: player.id, amount });
  if (error) return { error: friendlyError(error, "Couldn't change their coins.") };
  refresh();
  return { ok: true, message: `@${handle} now has ${data} coins.` };
}
