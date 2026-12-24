import { HAT_LABEL, HAT_TYPES, RARITIES, SLOTS, SLOT_LABEL } from "@/lib/wardrobe";

export const input = "rounded-md border border-cream/20 bg-cream/5 px-3 py-2 text-sm";
export const select = `${input} bg-ink-900`;

const dateValue = (v: string | null | undefined) => (v ? v.slice(0, 10) : "");

export type ItemValues = {
  id?: number;
  name?: string;
  description?: string | null;
  slot?: string;
  gender?: string | null;
  head?: string | null;
  hat_type?: string | null;
  long_sleeves?: boolean;
  covers_hair?: boolean;
  source?: string;
  bundle_id?: number | null;
  rarity?: string;
  price_coins?: number | null;
  brand?: string | null;
  limited?: boolean;
  stock?: number | null;
  available_from?: string | null;
  available_until?: string | null;
  sort?: number;
  active?: boolean;
};

export type Bundle = { id: number; code: string; name: string };

/** The item form fields shared by "Add an item" and the item page. */
export function ItemFields({ item = {}, bundles }: { item?: ItemValues; bundles: Bundle[] }) {
  return (
    <div className="grid gap-3 md:grid-cols-2">
      <label className="flex flex-col gap-1 text-sm">
        Name (shown in Title Case)
        <input name="name" required defaultValue={item.name} maxLength={60} className={input} />
      </label>
      <label className="flex flex-col gap-1 text-sm">
        Slot
        <select name="slot" defaultValue={item.slot ?? "top"} className={select}>
          {SLOTS.map((s) => (
            <option key={s} value={s}>
              {SLOT_LABEL[s]}
            </option>
          ))}
        </select>
      </label>
      <label className="flex flex-col gap-1 text-sm md:col-span-2">
        Description
        <textarea name="description" defaultValue={item.description ?? ""} maxLength={300} rows={2} className={input} />
      </label>
      <label className="flex flex-col gap-1 text-sm">
        How players get it
        <select name="source" defaultValue={item.source ?? "shop"} className={select}>
          <option value="shop">Shop (coins)</option>
          <option value="prize">Prize (level or quest, Hunter Pro)</option>
          <option value="starter">Starter (free for everyone)</option>
          <option value="exclusive">Exclusive (one player, given by an admin)</option>
        </select>
      </label>
      <label className="flex flex-col gap-1 text-sm">
        Exclusive bundle (exclusive items, or a prize its owner gets too)
        <select name="bundle_id" defaultValue={item.bundle_id ?? ""} className={select}>
          <option value="">Not in a bundle</option>
          {bundles.map((b) => (
            <option key={b.id} value={b.id}>
              {b.code} · {b.name}
            </option>
          ))}
        </select>
      </label>
      <label className="flex flex-col gap-1 text-sm">
        Rarity
        <select name="rarity" defaultValue={item.rarity ?? "common"} className={select}>
          {RARITIES.map((r) => (
            <option key={r} value={r}>
              {r[0].toUpperCase() + r.slice(1)}
            </option>
          ))}
        </select>
      </label>
      <label className="flex flex-col gap-1 text-sm">
        Price in coins (Shop items)
        <input name="price_coins" type="number" min={1} defaultValue={item.price_coins ?? ""} className={input} />
      </label>
      <label className="flex flex-col gap-1 text-sm">
        Head code (heads only, for staff: players never see it)
        <input name="head" defaultValue={item.head ?? ""} maxLength={30} pattern="[a-z0-9\-]{2,30}" className={input} />
      </label>
      <label className="flex flex-col gap-1 text-sm">
        Kind of hat (headwear only: picks the hair under it)
        <select name="hat_type" defaultValue={item.hat_type ?? ""} className={select}>
          <option value="">Not a hat</option>
          {HAT_TYPES.map((h) => (
            <option key={h} value={h}>
              {HAT_LABEL[h]}
            </option>
          ))}
        </select>
      </label>
      <label className="flex flex-col gap-1 text-sm">
        Gender (only if it&apos;s made for one; heads must pick)
        <select name="gender" defaultValue={item.gender ?? ""} className={select}>
          <option value="">Fits everyone</option>
          <option value="female">Female only</option>
          <option value="male">Male only</option>
        </select>
      </label>
      <label className="flex flex-col gap-1 text-sm">
        Brand (typed as in Brand stores, so it joins that store)
        <input name="brand" defaultValue={item.brand ?? ""} maxLength={60} className={input} />
      </label>
      <label className="flex flex-col gap-1 text-sm">
        Stock (limited items, empty for no limit)
        <input name="stock" type="number" min={1} defaultValue={item.stock ?? ""} className={input} />
      </label>
      <label className="flex flex-col gap-1 text-sm">
        On sale from
        <input name="available_from" type="date" defaultValue={dateValue(item.available_from)} className={input} />
      </label>
      <label className="flex flex-col gap-1 text-sm">
        On sale until
        <input name="available_until" type="date" defaultValue={dateValue(item.available_until)} className={input} />
      </label>
      <label className="flex flex-col gap-1 text-sm">
        Order (low first)
        <input name="sort" type="number" defaultValue={item.sort ?? 0} className={input} />
      </label>
      <label className="flex items-center gap-2 self-end text-sm">
        <input name="limited" type="checkbox" defaultChecked={item.limited} />
        Limited edition (shows in the Limited tab)
      </label>
      <label className="flex items-center gap-2 self-end text-sm">
        <input name="long_sleeves" type="checkbox" defaultChecked={item.long_sleeves} />
        Long sleeves (tops: hides whatever is on the wrist)
      </label>
      <label className="flex items-center gap-2 self-end text-sm">
        <input name="covers_hair" type="checkbox" defaultChecked={item.covers_hair} />
        Covers the hair (a hijab: no hat goes with it)
      </label>
    </div>
  );
}
