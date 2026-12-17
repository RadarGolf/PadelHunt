import { Suspense } from "react";
import { ActionForm } from "@/components/action-form";
import { requireStaff } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { coinsToPence, packPence, pounds } from "@/lib/wardrobe";
import { adjustCoins, saveCoinValue, saveProduct } from "./actions";

const input = "rounded-md border border-cream/20 bg-cream/5 px-3 py-2 text-sm";

async function Coins() {
  await requireStaff(["admin"]);
  const supabase = await createClient();
  const [{ data: settings }, { data: products }] = await Promise.all([
    supabase.from("settings").select("key, value").in("key", ["shop.pence_per_100_coins", "shop.pack_discount_pct"]),
    supabase.from("coin_products").select("*").order("kind").order("sort"),
  ]);
  const value = (k: string, d: number) => Number(settings?.find((s) => s.key === k)?.value ?? d);
  const pence = value("shop.pence_per_100_coins", 50);
  const defaultDiscount = value("shop.pack_discount_pct", 10);

  return (
    <>
      <p className="max-w-2xl text-sm text-cream/60">
        Coins are earned by playing and spent in the Shop (Hunter Pro only). Players can also buy coin packs, or buy a
        single item for money. The store sets the real price, so after a change here, set the same prices in App Store
        Connect and Google Play. The stores keep 15%.
      </p>

      <section className="flex max-w-xl flex-col gap-2 rounded-lg border border-cream/10 p-4">
        <h2 className="font-semibold">Coin value</h2>
        <ActionForm action={saveCoinValue} submit="Save" className="grid gap-3 md:grid-cols-2">
          <label className="flex flex-col gap-1 text-sm">
            Pence per 100 coins
            <input name="pence_per_100" type="number" min={1} defaultValue={pence} className={input} />
          </label>
          <label className="flex flex-col gap-1 text-sm">
            Pack discount (%)
            <input name="pack_discount_pct" type="number" min={0} max={90} defaultValue={defaultDiscount} className={input} />
          </label>
        </ActionForm>
        <p className="text-sm text-cream/60">
          At this value 300 coins cost {pounds(coinsToPence(300, pence))} and 1,000 coins cost{" "}
          {pounds(coinsToPence(1000, pence))} before any discount.
        </p>
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="font-semibold">Store products</h2>
        <p className="max-w-2xl text-sm text-cream/60">
          Packs show their discount against buying single items. Single-item products top up exactly an item&apos;s
          price and buy it straight away.
        </p>
        <div className="flex flex-col gap-2">
          {(products ?? []).map((p) => {
            const list = coinsToPence(p.coins, pence);
            const discount = p.kind === "pack" ? (p.discount_pct ?? defaultDiscount) : 0;
            const price = p.kind === "pack" ? packPence(p.coins, pence, discount) : list;
            return (
              <ActionForm
                key={p.product_id}
                action={saveProduct}
                submit="Save"
                className="flex flex-wrap items-end gap-3 border-t border-cream/5 pt-2 text-sm"
              >
                <input type="hidden" name="product_id" value={p.product_id} />
                <input type="hidden" name="kind" value={p.kind} />
                <div className="w-40">
                  <p className="font-mono">{p.product_id}</p>
                  <p className="text-cream/50">{p.kind === "pack" ? "Coin pack" : "Single item"}</p>
                </div>
                <label className="flex flex-col gap-1">
                  Coins
                  <input name="coins" type="number" min={1} defaultValue={p.coins} className={`${input} w-28`} />
                </label>
                {p.kind === "pack" && (
                  <>
                    <label className="flex items-center gap-2 pb-2">
                      <input name="discount_on" type="checkbox" defaultChecked={p.discount_pct !== 0} />
                      Discount
                    </label>
                    <label className="flex flex-col gap-1">
                      %
                      <input name="discount_pct" type="number" min={0} max={90} defaultValue={p.discount_pct ?? ""} placeholder={String(defaultDiscount)} className={`${input} w-20`} />
                    </label>
                    <label className="flex flex-col gap-1">
                      Label
                      <input name="label" defaultValue={p.label ?? ""} maxLength={40} placeholder="Popular" className={`${input} w-32`} />
                    </label>
                  </>
                )}
                <label className="flex flex-col gap-1">
                  Order
                  <input name="sort" type="number" defaultValue={p.sort} className={`${input} w-20`} />
                </label>
                <label className="flex items-center gap-2 pb-2">
                  <input name="active" type="checkbox" defaultChecked={p.active} />
                  On sale
                </label>
                <p className="pb-2 text-cream/70">
                  Store price {pounds(price)}
                  {price !== list && <span className="ml-2 text-cream/40 line-through">{pounds(list)}</span>}
                </p>
              </ActionForm>
            );
          })}
        </div>
      </section>

      <section className="flex max-w-3xl flex-col gap-2 rounded-lg border border-cream/10 p-4">
        <h2 className="font-semibold">Add a product</h2>
        <ActionForm action={saveProduct} submit="Add product" className="grid gap-3 md:grid-cols-3">
          <input type="hidden" name="new" value="1" />
          <input type="hidden" name="discount_on" value="on" />
          <input name="product_id" required placeholder="ph_coins_3000" aria-label="Store product ID" className={input} />
          <select name="kind" aria-label="Kind" className={`${input} bg-ink-900`}>
            <option value="pack">Coin pack</option>
            <option value="item">Single item</option>
          </select>
          <input name="coins" type="number" min={1} required placeholder="Coins" aria-label="Coins" className={input} />
          <input name="discount_pct" type="number" min={0} max={90} placeholder={`Discount % (default ${defaultDiscount})`} aria-label="Discount" className={input} />
          <input name="label" maxLength={40} placeholder="Label, e.g. Best value" aria-label="Label" className={input} />
          <input name="sort" type="number" placeholder="Order" aria-label="Order" className={input} />
        </ActionForm>
      </section>

      <section className="flex max-w-md flex-col gap-2 rounded-lg border border-cream/10 p-4">
        <h2 className="font-semibold">Change a player&apos;s coins</h2>
        <p className="text-sm text-cream/60">For support and prizes. Use a minus number to take coins away.</p>
        <ActionForm action={adjustCoins} submit="Save">
          <input name="handle" required placeholder="@handle" aria-label="Player handle" className={input} />
          <input name="amount" type="number" required placeholder="Coins, e.g. 300 or -150" aria-label="Coins" className={input} />
        </ActionForm>
      </section>
    </>
  );
}

export default function AdminCoinsPage() {
  return (
    <section className="flex flex-col gap-6">
      <h1 className="text-2xl font-bold">Coins and prices</h1>
      <Suspense fallback={<p className="text-cream/60">Loading prices…</p>}>
        <Coins />
      </Suspense>
    </section>
  );
}
