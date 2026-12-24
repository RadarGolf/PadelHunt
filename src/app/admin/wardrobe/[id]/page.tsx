import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ActionForm } from "@/components/action-form";
import { requireStaff } from "@/lib/auth";
import { publicEnv } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";
import {
  ART_TAGS,
  CANVAS,
  EXPRESSIONS,
  HAT_TYPES,
  LAYERS,
  TAG_LABEL,
  artUrl,
  missingArt,
  pickLayers,
  type ArtRow,
  type ArtTag,
  type HatType,
} from "@/lib/wardrobe";
import { getChoices } from "@/lib/wardrobe-art";
import { removeArt, saveItem, uploadArt } from "../actions";
import { ItemFields, select } from "../fields";

type Look = {
  body: number;
  skin: string;
  hair_colour: string;
  eye_colour: string;
  expression?: string;
  worn: Record<string, number>;
};
type Worn = { id: number; gender: string | null; head: string | null; hat_type: string | null; long_sleeves: boolean; covers_hair: boolean };

/** The item on the starter looks it fits, drawn from the same layers the app uses. */
function Preview({
  art,
  looks,
  item,
  items,
}: {
  art: ArtRow[];
  looks: { name: string; look: Look }[];
  item: Worn & { slot: string };
  items: Map<number, Worn>;
}) {
  return (
    <div className="flex flex-wrap gap-4">
      {looks.map(({ name, look }) => {
        const isHead = item.slot === "body";
        const body = isHead ? item : items.get(look.body);
        if (!body || (item.gender && items.get(look.body)?.gender !== item.gender)) return null;
        const worn: Record<string, number> = isHead ? { ...look.worn } : { ...look.worn, [item.slot]: item.id };
        const on = (slot: string) => (worn[slot] === item.id ? item : items.get(worn[slot]));
        if (item.slot === "wrist" && on("top")?.long_sleeves) return null;
        const layers = pickLayers(art, new Set([body.id, ...Object.values(worn)]), {
          gender: body.gender ?? "any",
          head: body.head ?? "",
          skin: look.skin,
          expression: look.expression ?? "neutral",
          hair_colour: look.hair_colour,
          eye_colour: look.eye_colour,
          hat: (on("headwear")?.hat_type ?? null) as HatType | null,
          long_sleeves: Boolean(on("top")?.long_sleeves),
        });
        return (
          <figure key={name} className="flex flex-col items-center gap-1">
            <div className="relative h-72 w-[10.125rem] overflow-hidden rounded-lg bg-gradient-to-b from-cream/10 to-cream/0">
              {layers.map((l) => (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  key={l.path}
                  src={artUrl(l.path, publicEnv.NEXT_PUBLIC_SUPABASE_URL)}
                  alt=""
                  className="absolute max-w-none"
                  style={{
                    left: `${(l.x / CANVAS.w) * 100}%`,
                    top: `${(l.y / CANVAS.h) * 100}%`,
                    width: `${(l.w / CANVAS.w) * 100}%`,
                    height: `${(l.h / CANVAS.h) * 100}%`,
                  }}
                />
              ))}
            </div>
            <figcaption className="text-xs text-cream/60">{name}</figcaption>
          </figure>
        );
      })}
    </div>
  );
}

const GOES: Record<string, string> = { any: "Everyone", female: "Female", male: "Male" };

async function ItemPage({ params }: { params: Promise<{ id: string }> }) {
  await requireStaff(["editor"]);
  const id = Number((await params).id);
  if (!Number.isInteger(id)) notFound();
  const supabase = await createClient();
  const [{ data: item }, { data: lookRows }, choices, { data: bundles }] = await Promise.all([
    supabase.from("items").select("*").eq("id", id).maybeSingle(),
    supabase.from("starter_looks").select("name, look").order("sort"),
    getChoices(supabase),
    supabase.from("item_bundles").select("id, code, name").order("code"),
  ]);
  if (!item) notFound();
  const looks = (lookRows ?? []) as unknown as { name: string; look: Look }[];
  const used = [...new Set([id, ...looks.flatMap((l) => [l.look.body, ...Object.values(l.look.worn)])])];
  const [{ data: art }, { data: wornRows }] = await Promise.all([
    supabase.from("item_art").select("*").or(`item_id.is.null,item_id.in.(${used.join(",")})`).order("id"),
    supabase.from("items").select("id, gender, head, hat_type, long_sleeves, covers_hair").in("id", used),
  ]);
  const all = art ?? [];
  const mine = all.filter((a) => a.item_id === id);
  const missing = missingArt(item, mine, choices);
  const lists: Record<ArtTag, string[]> = { ...choices, expressions: [...EXPRESSIONS], hats: ["none", ...HAT_TYPES] };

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
        <Preview art={all} looks={looks} item={item} items={new Map((wornRows ?? []).map((i) => [i.id, i]))} />
        {missing.length > 0 && (
          <p className="max-w-2xl text-sm text-hunt">
            Still needs art for {missing.slice(0, 6).join("; ")}
            {missing.length > 6 ? ` and ${missing.length - 6} more` : ""}. It can&apos;t go live until every hunter who
            can wear it has a picture.
          </p>
        )}
      </section>

      <section className="flex max-w-3xl flex-col gap-2 rounded-lg border border-cream/10 p-4">
        <h2 className="font-semibold">Details</h2>
        <ActionForm action={saveItem} submit="Save">
          <input type="hidden" name="id" value={item.id} />
          <ItemFields item={item} bundles={bundles ?? []} />
          <label className="flex items-center gap-2 text-sm">
            <input name="active" type="checkbox" defaultChecked={item.active} />
            Live in the app
          </label>
        </ActionForm>
      </section>

      <section className="flex max-w-3xl flex-col gap-3 rounded-lg border border-cream/10 p-4">
        <h2 className="font-semibold">Art ({mine.length} files)</h2>
        <ActionForm action={uploadArt} submit="Upload art" pendingLabel="Uploading…" className="flex flex-col gap-3">
          <input type="hidden" name="item_id" value={item.id} />
          <div className="grid gap-3 md:grid-cols-3">
            <select name="layer" required aria-label="Layer" className={select}>
              <option value="">Layer</option>
              {LAYERS.map((l) => (
                <option key={l} value={l}>
                  {l}
                </option>
              ))}
            </select>
            <select name="gender" defaultValue={item.gender ?? "any"} aria-label="Fits" className={select}>
              <option value="any">Fits everyone</option>
              <option value="female">Female only</option>
              <option value="male">Male only</option>
            </select>
            <input name="file" type="file" required accept="image/png,image/webp" aria-label="File" className="text-sm" />
          </div>
          <details className="text-sm">
            <summary className="cursor-pointer">Only for some hunters</summary>
            <p className="mt-2 text-cream/60">Leave a row empty if the picture is the same for all of them.</p>
            <div className="mt-2 flex flex-col gap-2">
              {ART_TAGS.map((t) => (
                <fieldset key={t} className="flex flex-wrap items-center gap-x-4 gap-y-1">
                  <legend className="float-left w-28 text-cream/60">{TAG_LABEL[t]}</legend>
                  {lists[t].map((v) => (
                    <label key={v} className="flex items-center gap-1.5">
                      <input type="checkbox" name={t} value={v} />
                      {t === "hats" && v === "none" ? "no hat" : v}
                    </label>
                  ))}
                </fieldset>
              ))}
            </div>
          </details>
        </ActionForm>
        <p className="text-sm text-cream/60">
          Upload the full {CANVAS.w} × {CANVAS.h} transparent picture, with the piece already in place on the hunter. It
          is cropped and saved in three sizes for you. Uploading the same layer for the same hunters replaces the old one.
        </p>
        <div className="max-h-96 overflow-auto">
          <table className="w-full text-left text-sm">
            <thead className="text-cream/50">
              <tr>
                <th className="py-2 pr-3 font-medium">Picture</th>
                <th className="py-2 pr-3 font-medium">Layer</th>
                <th className="py-2 pr-3 font-medium">Fits</th>
                <th className="py-2 pr-3 font-medium">Only for</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {mine.map((a) => (
                <tr key={a.id} className="border-t border-cream/5">
                  <td className="py-2 pr-3">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={artUrl(a.path, publicEnv.NEXT_PUBLIC_SUPABASE_URL)}
                      alt=""
                      loading="lazy"
                      className="h-12 w-12 rounded bg-cream/10 object-contain"
                    />
                  </td>
                  <td className="py-2 pr-3">{a.layer}</td>
                  <td className="py-2 pr-3">{GOES[a.gender]}</td>
                  <td className="py-2 pr-3 text-cream/70">
                    {ART_TAGS.filter((t) => a[t].length)
                      .map((t) => `${TAG_LABEL[t]}: ${a[t].join(", ")}`)
                      .join(" · ") || "All"}
                  </td>
                  <td className="py-2">
                    <ActionForm action={removeArt} submit="Remove" pendingLabel="Removing…">
                      <input type="hidden" name="art_id" value={a.id} />
                    </ActionForm>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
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
