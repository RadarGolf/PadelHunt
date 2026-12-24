import { Suspense } from "react";
import { ActionForm } from "@/components/action-form";
import { requireStaff } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { SLOT_LABEL, type Slot } from "@/lib/wardrobe";
import { addItem } from "../wardrobe/actions";
import { ItemFields } from "../wardrobe/fields";
import { BundleForm, Bundles, type BundleRow } from "./bundles";

async function Exclusives() {
  const { roles } = await requireStaff(["editor"]);
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("item_bundles")
    .select("id, code, name, owner_id, given_at, items(id, name, slot, source, active)")
    .order("created_at", { ascending: false });
  if (error) throw new Error("Couldn't load the bundles.");
  const owners = [...new Set(data.flatMap((b) => (b.owner_id ? [b.owner_id] : [])))];
  const { data: players } = owners.length
    ? await supabase.from("profiles").select("id, handle").in("id", owners)
    : { data: [] };
  const handle = new Map((players ?? []).map((p) => [p.id, String(p.handle ?? "no username")]));
  const bundles: BundleRow[] = data.map((b) => ({
    id: b.id,
    code: b.code,
    name: b.name,
    owner: b.owner_id ? (handle.get(b.owner_id) ?? "no username") : null,
    given: b.given_at
      ? new Date(b.given_at).toLocaleDateString("en-GB", { timeZone: "Europe/London", day: "numeric", month: "short", year: "numeric" })
      : null,
    items: b.items.map((i) => ({
      id: i.id,
      name: i.name,
      slot: SLOT_LABEL[i.slot as Slot] ?? i.slot,
      prize: i.source === "prize",
      active: i.active,
    })),
  }));

  return (
    <>
      <p className="max-w-2xl text-sm text-cream/60">
        Heads, hair and kit made for one person, such as an influencer. They never show in the Shop or in anyone else&apos;s
        studio. Each bundle has its own code and belongs to one account at a time. The owner can wear it without Hunter Pro,
        and items you add later reach them on their own.
      </p>
      <Bundles bundles={bundles} canGive={roles.includes("admin")} />
      <section className="flex max-w-3xl flex-col gap-1 rounded-lg border border-cream/10 p-4">
        <h2 className="font-semibold">Add a bundle</h2>
        <BundleForm />
      </section>
      {bundles.length > 0 && (
        <details className="max-w-3xl rounded-lg border border-cream/10 p-4">
          <summary className="cursor-pointer font-semibold">Add an item to a bundle</summary>
          <p className="my-3 text-sm text-cream/60">
            It starts switched off. Open it from its bundle to upload the art, then switch it on. For signature kit that fans
            can win too, choose Prize and pick the bundle: its owner gets it straight away.
          </p>
          <ActionForm action={addItem} submit="Add item">
            <ItemFields item={{ source: "exclusive" }} bundles={bundles} />
          </ActionForm>
        </details>
      )}
    </>
  );
}

export default function AdminExclusivesPage() {
  return (
    <section className="flex flex-col gap-6">
      <h1 className="text-2xl font-bold">Exclusive items</h1>
      <Suspense fallback={<p className="text-cream/60">Loading bundles…</p>}>
        <Exclusives />
      </Suspense>
    </section>
  );
}
