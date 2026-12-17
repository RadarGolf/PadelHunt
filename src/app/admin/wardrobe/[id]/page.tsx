import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ActionForm } from "@/components/action-form";
import { requireStaff } from "@/lib/auth";
import { publicEnv } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";
import { LAYERS, artUrl, pickLayers, type ArtRow } from "@/lib/wardrobe";
import { removeArt, saveItem, uploadArt } from "../actions";
import { ItemFields, input, select } from "../fields";

type Look = { body: number; skin: string; worn: Record<string, number> };

/** The item worn by each starter body, drawn from the same layers the app uses. */
function Preview({ art, looks, item }: { art: ArtRow[]; looks: { name: string; look: Look }[]; item: { id: number; slot: string } }) {
  return (
    <div className="flex flex-wrap gap-4">
      {looks.map(({ name, look }) => {
        const bodyBuild = art.find((a) => a.item_id === look.body && a.layer === "body")?.build ?? "athletic";
        // A body item replaces the look's body; anything else replaces what the look wears in that slot.
        const isBody = item.slot === "body";
        const worn = isBody ? { ...look.worn } : { ...look.worn, [item.slot]: item.id };
        const ids = new Set([isBody ? item.id : look.body, ...Object.values(worn)]);
        const build = isBody ? (art.find((a) => a.item_id === item.id)?.build ?? bodyBuild) : bodyBuild;
        const layers = pickLayers(
          art.filter((a) => ids.has(a.item_id)),
          { build, tone: look.skin, hat: "headwear" in worn },
        );
        return (
          <figure key={name} className="flex flex-col items-center gap-1">
            <div className="relative h-72 w-40 overflow-hidden rounded-lg bg-gradient-to-b from-cream/10 to-cream/0">
              {layers.map((l) => (
                // eslint-disable-next-line @next/next/no-img-element
                <img key={`${l.item_id}-${l.layer}-${l.part}`} src={artUrl(l.path, publicEnv.NEXT_PUBLIC_SUPABASE_URL)} alt="" className="absolute inset-0 h-full w-full object-contain" />
              ))}
            </div>
            <figcaption className="text-xs text-cream/60">{name}</figcaption>
          </figure>
        );
      })}
    </div>
  );
}

async function ItemPage({ params }: { params: Promise<{ id: string }> }) {
  await requireStaff(["editor"]);
  const id = Number((await params).id);
  if (!Number.isInteger(id)) notFound();
  const supabase = await createClient();
  const [{ data: item }, { data: looks }, { data: art }] = await Promise.all([
    supabase.from("items").select("*").eq("id", id).maybeSingle(),
    supabase.from("starter_looks").select("name, look").order("sort"),
    supabase.from("item_art").select("id, item_id, build, layer, variant, part, tone, path"),
  ]);
  if (!item) notFound();
  const all = (art ?? []) as (ArtRow & { id: number })[];
  const mine = all.filter((a) => a.item_id === id);
  const standIns = mine.filter((a) => a.path.startsWith("app:")).length;

  return (
    <>
      <p>
        <Link href="/admin/wardrobe" className="text-sm text-cream/60 hover:text-cream">
          ← Wardrobe
        </Link>
      </p>
      <h1 className="text-2xl font-bold">{item.name}</h1>

      <section className="flex flex-col gap-2">
        <h2 className="font-semibold">On the starter looks</h2>
        <Preview art={all} looks={(looks ?? []) as { name: string; look: Look }[]} item={item} />
        {standIns > 0 && (
          <p className="max-w-2xl text-sm text-cream/60">
            {standIns === mine.length ? "All" : `${standIns} of ${mine.length}`} of this item&apos;s art is the Flora
            stand-in that ships in the app. Upload the finished file below for the same layer, build and part to replace
            it, with no app update needed.
          </p>
        )}
      </section>

      <section className="flex max-w-3xl flex-col gap-2 rounded-lg border border-cream/10 p-4">
        <h2 className="font-semibold">Details</h2>
        <ActionForm action={saveItem} submit="Save">
          <input type="hidden" name="id" value={item.id} />
          <ItemFields item={item} />
          <label className="flex items-center gap-2 text-sm">
            <input name="active" type="checkbox" defaultChecked={item.active} />
            Live in the app
          </label>
        </ActionForm>
      </section>

      <section className="flex max-w-3xl flex-col gap-3 rounded-lg border border-cream/10 p-4">
        <h2 className="font-semibold">Art ({mine.length} files)</h2>
        <table className="w-full text-left text-sm">
          <thead className="text-cream/50">
            <tr>
              <th className="py-2 pr-3 font-medium">Layer</th>
              <th className="py-2 pr-3 font-medium">Build</th>
              <th className="py-2 pr-3 font-medium">Variant</th>
              <th className="py-2 pr-3 font-medium">Part</th>
              <th className="py-2 pr-3 font-medium">Skin</th>
              <th className="py-2 pr-3 font-medium">File</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {mine.map((a) => (
              <tr key={a.id} className="border-t border-cream/5">
                <td className="py-2 pr-3">{a.layer}</td>
                <td className="py-2 pr-3">{a.build}</td>
                <td className="py-2 pr-3">{a.variant || "base"}</td>
                <td className="py-2 pr-3">{a.part}</td>
                <td className="py-2 pr-3">{a.tone || "all"}</td>
                <td className="py-2 pr-3 text-cream/60">{a.path.startsWith("app:") ? "Stand-in (in app)" : "Uploaded"}</td>
                <td className="py-2">
                  <ActionForm action={removeArt} submit="Remove" pendingLabel="Removing…">
                    <input type="hidden" name="art_id" value={a.id} />
                  </ActionForm>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <ActionForm action={uploadArt} submit="Upload art" pendingLabel="Uploading…" className="grid gap-3 md:grid-cols-3">
          <input type="hidden" name="item_id" value={item.id} />
          <select name="layer" required aria-label="Layer" className={select}>
            <option value="">Layer</option>
            {LAYERS.map((l) => (
              <option key={l} value={l}>
                {l}
              </option>
            ))}
          </select>
          <select name="build" defaultValue="any" aria-label="Build" className={select}>
            <option value="any">Any body</option>
            <option value="athletic">Athletic</option>
            <option value="broad">Broad</option>
          </select>
          <select name="part" defaultValue="flat" aria-label="Part" className={select}>
            <option value="flat">Flat (full colour)</option>
            <option value="fill">Fill (white, tinted in app)</option>
            <option value="shade">Shade (multiply)</option>
            <option value="line">Line</option>
          </select>
          <input name="variant" placeholder="Variant: happy, under_hat…" aria-label="Variant" className={input} />
          <input name="tone" placeholder="Skin code (pre-coloured art only)" aria-label="Skin tone" className={input} />
          <input name="file" type="file" required accept="image/png,image/webp,image/svg+xml" aria-label="File" className="text-sm" />
        </ActionForm>
        <p className="text-sm text-cream/60">
          Files are 1024 × 2048, transparent, on the shared ground line. Fill files are white and take the player&apos;s
          skin or hair colour in the app.
        </p>
      </section>
    </>
  );
}

export default function AdminItemPage(props: PageProps<"/admin/wardrobe/[id]">) {
  return (
    <section className="flex flex-col gap-6">
      <Suspense fallback={<p className="text-cream/60">Loading item…</p>}>
        <ItemPage params={props.params} />
      </Suspense>
    </section>
  );
}
