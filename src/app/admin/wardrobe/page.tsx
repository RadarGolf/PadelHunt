import Link from "next/link";
import { Suspense } from "react";
import { ActionForm } from "@/components/action-form";
import { requireStaff } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { SLOT_LABEL, type Slot } from "@/lib/wardrobe";
import { addFeatured, addItem, removeFeatured, saveBrand, setPrize } from "./actions";
import { ItemFields, input, select } from "./fields";

const SOURCE_LABEL: Record<string, string> = { starter: "Starter", shop: "Shop", prize: "Prize" };
const day = (v: string | null) =>
  v ? new Date(v).toLocaleDateString("en-GB", { timeZone: "Europe/London", day: "numeric", month: "short" }) : "";

async function Wardrobe() {
  await requireStaff(["editor"]);
  const supabase = await createClient();
  const [{ data: items }, { data: featured }, { data: quests }, { data: levelItems }, { data: art }, { data: brands }] = await Promise.all([
    supabase
      .from("items")
      .select("id, name, slot, build, gender, source, rarity, price_coins, brand, limited, stock, active, available_until")
      .order("source")
      .order("slot")
      .order("sort")
      .order("name"),
    supabase.from("shop_featured").select("id, item_id, headline, sort, starts_at, ends_at").order("sort"),
    supabase.from("quests").select("id, title, prize_item_id").order("title"),
    supabase.from("level_items").select("level, item_id").order("level"),
    supabase.from("item_art").select("item_id, path"),
    supabase.from("shop_brands").select("id, name, headline, about, colour, sort, active").order("sort").order("id"),
  ]);
  const all = items ?? [];
  const name = new Map(all.map((i) => [i.id, i.name]));
  const shopItems = all.filter((i) => i.source === "shop");
  const prizeItems = all.filter((i) => i.source === "prize");
  const artCount = new Map<number, { total: number; standIn: number }>();
  for (const a of art ?? []) {
    const c = artCount.get(a.item_id) ?? { total: 0, standIn: 0 };
    c.total += 1;
    if (a.path.startsWith("app:")) c.standIn += 1;
    artCount.set(a.item_id, c);
  }
  const questPrizes = (quests ?? []).filter((q) => q.prize_item_id);

  return (
    <>
      <p className="max-w-2xl text-sm text-cream/60">
        Every piece a hunter can wear. Starter items are free for everyone, Shop items cost coins (Hunter Pro only), and
        Prize items come from levels and quests (Hunter Pro only). Art marked &ldquo;stand-in&rdquo; is the Flora test
        art that ships in the app: upload the finished file on the item&apos;s page and it replaces the stand-in.
      </p>

      <section className="flex flex-col gap-2">
        <h2 className="font-semibold">Items ({all.length})</h2>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="text-cream/50">
              <tr>
                <th className="py-2 pr-4 font-medium">Item</th>
                <th className="py-2 pr-4 font-medium">Slot</th>
                <th className="py-2 pr-4 font-medium">Type</th>
                <th className="py-2 pr-4 font-medium">Price</th>
                <th className="py-2 pr-4 font-medium">Art</th>
                <th className="py-2 pr-4 font-medium">Live</th>
              </tr>
            </thead>
            <tbody>
              {all.map((i) => {
                const c = artCount.get(i.id);
                return (
                  <tr key={i.id} className="border-t border-cream/5">
                    <td className="py-2 pr-4">
                      <Link href={`/admin/wardrobe/${i.id}`} className="underline decoration-cream/30 hover:text-brand-300">
                        {i.name}
                      </Link>
                      {i.brand && <span className="ml-2 text-xs text-brand-300">{i.brand}</span>}
                      {i.limited && <span className="ml-2 text-xs text-cream/50">Limited{i.stock ? ` · ${i.stock}` : ""}</span>}
                    </td>
                    <td className="py-2 pr-4 text-cream/70">
                      {SLOT_LABEL[i.slot as Slot] ?? i.slot}
                      {i.build ? ` · ${i.build}` : ""}
                      {i.gender ? ` · ${i.gender} only` : ""}
                    </td>
                    <td className="py-2 pr-4 text-cream/70">
                      {SOURCE_LABEL[i.source]} · {i.rarity}
                    </td>
                    <td className="py-2 pr-4">{i.price_coins ? `${i.price_coins} coins` : ""}</td>
                    <td className="py-2 pr-4 text-cream/70">
                      {!c ? <span className="text-red-400">None</span> : c.standIn === c.total ? "Stand-in" : c.standIn ? "Mixed" : "Final"}
                    </td>
                    <td className="py-2 pr-4">{i.active ? (i.available_until ? `Until ${day(i.available_until)}` : "Yes") : "Off"}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      <section className="flex max-w-3xl flex-col gap-2 rounded-lg border border-cream/10 p-4">
        <h2 className="font-semibold">Add an item</h2>
        <p className="text-sm text-cream/60">It starts switched off. Upload its art on the next page, then switch it on.</p>
        <ActionForm action={addItem} submit="Add item">
          <ItemFields />
        </ActionForm>
      </section>

      <section className="flex max-w-3xl flex-col gap-3 rounded-lg border border-cream/10 p-4">
        <h2 className="font-semibold">Shop carousel</h2>
        <p className="text-sm text-cream/60">
          The items that cycle at the top of the Shop, each shown on its own. Dates are optional: leave them empty to
          keep an item in the carousel until you remove it.
        </p>
        <ul className="flex flex-col gap-2 text-sm">
          {(featured ?? []).map((f) => (
            <li key={f.id} className="flex flex-wrap items-center gap-3 border-t border-cream/5 pt-2">
              <span className="font-medium">{name.get(f.item_id) ?? "Removed item"}</span>
              {f.headline && <span className="text-brand-300">{f.headline}</span>}
              <span className="text-cream/50">
                {f.starts_at || f.ends_at ? `${day(f.starts_at) || "Now"} to ${day(f.ends_at) || "no end"}` : "Always"} · order {f.sort}
              </span>
              <ActionForm action={removeFeatured} submit="Remove" pendingLabel="Removing…" className="ml-auto">
                <input type="hidden" name="id" value={f.id} />
              </ActionForm>
            </li>
          ))}
          {!featured?.length && <li className="text-cream/50">Nothing in the carousel yet.</li>}
        </ul>
        <ActionForm action={addFeatured} submit="Add to carousel" className="grid gap-3 md:grid-cols-2">
          <select name="item_id" required aria-label="Item" className={select}>
            <option value="">Pick a Shop item</option>
            {shopItems.map((i) => (
              <option key={i.id} value={i.id}>
                {i.name}
              </option>
            ))}
          </select>
          <input name="headline" placeholder="Headline, e.g. This Week's Drop" maxLength={60} aria-label="Headline" className={input} />
          <input name="starts_at" type="date" aria-label="From" className={input} />
          <input name="ends_at" type="date" aria-label="Until" className={input} />
          <input name="sort" type="number" placeholder="Order (low first)" aria-label="Order" className={input} />
        </ActionForm>
      </section>

      <section className="flex max-w-3xl flex-col gap-3 rounded-lg border border-cream/10 p-4">
        <h2 className="font-semibold">Brand stores</h2>
        <p className="text-sm text-cream/60">
          Each live brand gets a window at the front of the Shop and its own page, lit in its colour, with the
          player&apos;s hunter wearing the look. A store appears once an item on sale carries the same brand name.
        </p>
        {(brands ?? []).map((b) => (
          <details key={b.id} className="border-t border-cream/5 pt-2 text-sm">
            <summary className="cursor-pointer">
              <span className="font-medium">{b.name}</span>{" "}
              <span className="text-cream/50">
                {b.active ? "Live" : "Off"} · items switched on:{" "}
                {shopItems.filter((i) => i.active && i.brand?.trim().toLowerCase() === b.name.trim().toLowerCase()).length}
              </span>
            </summary>
            <BrandForm brand={b} />
          </details>
        ))}
        <h3 className="mt-2 text-sm font-semibold">Add a brand</h3>
        <BrandForm />
      </section>

      <section className="flex max-w-3xl flex-col gap-3 rounded-lg border border-cream/10 p-4">
        <h2 className="font-semibold">Item prizes</h2>
        <p className="text-sm text-cream/60">
          Hunter Pro players get these when they reach the level or finish the quest. Free players see them greyed out
          on the quest or level, and get them if they go Pro later.
        </p>
        <ul className="flex flex-col gap-1 text-sm">
          {(levelItems ?? []).map((l) => (
            <li key={`l${l.level}-${l.item_id}`}>
              Level {l.level}: <span className="font-medium">{name.get(l.item_id)}</span>
            </li>
          ))}
          {questPrizes.map((q) => (
            <li key={`q${q.id}`}>
              {q.title}: <span className="font-medium">{name.get(q.prize_item_id!)}</span>
            </li>
          ))}
          {!levelItems?.length && !questPrizes.length && <li className="text-cream/50">No item prizes yet.</li>}
        </ul>
        <div className="grid gap-4 md:grid-cols-2">
          <ActionForm action={setPrize} submit="Save level prize">
            <input type="hidden" name="kind" value="level" />
            <input name="target" type="number" min={2} required placeholder="Level" aria-label="Level" className={input} />
            <PrizeSelect items={prizeItems} />
          </ActionForm>
          <ActionForm action={setPrize} submit="Save quest prize">
            <input type="hidden" name="kind" value="quest" />
            <select name="target" required aria-label="Quest" className={select}>
              <option value="">Pick a quest</option>
              {(quests ?? []).map((q) => (
                <option key={q.id} value={q.id}>
                  {q.title}
                </option>
              ))}
            </select>
            <PrizeSelect items={prizeItems} />
          </ActionForm>
        </div>
      </section>
    </>
  );
}

type Brand = {
  id: number;
  name: string;
  headline: string | null;
  about: string | null;
  colour: string;
  sort: number;
  active: boolean;
};

function BrandForm({ brand }: { brand?: Brand }) {
  return (
    <ActionForm action={saveBrand} submit={brand ? "Save store" : "Add store"} className="mt-3 grid gap-3 md:grid-cols-2">
      {brand && <input type="hidden" name="id" value={brand.id} />}
      <input name="name" required minLength={2} maxLength={60} defaultValue={brand?.name} placeholder="Brand name" aria-label="Brand name" className={input} />
      <input name="headline" maxLength={40} defaultValue={brand?.headline ?? ""} placeholder="Window headline, e.g. The Summer Drop" aria-label="Window headline" className={input} />
      <input name="about" maxLength={160} defaultValue={brand?.about ?? ""} placeholder="One line about them" aria-label="One line about them" className={input} />
      <input name="sort" type="number" defaultValue={brand?.sort} placeholder="Order (low first)" aria-label="Order" className={input} />
      <label className="flex items-center gap-2 text-sm">
        <input name="colour" type="color" defaultValue={brand?.colour ?? "#1f8f8a"} />
        Brand colour
      </label>
      <label className="flex items-center gap-2 text-sm">
        <input name="active" type="checkbox" defaultChecked={brand?.active} />
        Live in the Shop
      </label>
    </ActionForm>
  );
}

function PrizeSelect({ items }: { items: { id: number; name: string }[] }) {
  return (
    <select name="item_id" aria-label="Prize item" className={select}>
      <option value="">No item prize (clears it)</option>
      {items.map((i) => (
        <option key={i.id} value={i.id}>
          {i.name}
        </option>
      ))}
    </select>
  );
}

export default function AdminWardrobePage() {
  return (
    <section className="flex flex-col gap-6">
      <h1 className="text-2xl font-bold">Wardrobe</h1>
      <Suspense fallback={<p className="text-cream/60">Loading items…</p>}>
        <Wardrobe />
      </Suspense>
    </section>
  );
}
