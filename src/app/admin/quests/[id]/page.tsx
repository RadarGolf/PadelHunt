import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { completionCounts, questFormOptions } from "@/lib/admin-quests";
import { requireStaff } from "@/lib/auth";
import { isoToUkDate } from "@/lib/quest-form";
import { createClient } from "@/lib/supabase/server";
import { deleteQuest } from "../actions";
import { QuestForm, type QuestFormValues } from "../quest-form";

const BLANK: QuestFormValues = {
  title: "",
  slug: "",
  description: "",
  kind: "clubs",
  cadence: "monthly",
  area_id: "",
  target: 3,
  starts: "",
  ends: "",
  only_scans_in_window: true,
  published: false,
  pro_only: false,
  badge_id: "",
  reward_id: "",
  sort_order: 50,
  xp: "",
  clubs: "",
};

async function Editor({ params }: { params: PageProps<"/admin/quests/[id]">["params"] }) {
  await requireStaff(["editor"]);
  const { id } = await params;
  const options = await questFormOptions();
  if (id === "new") {
    return (
      <>
        <h1 className="text-2xl font-bold">New quest</h1>
        <QuestForm values={BLANK} {...options} />
      </>
    );
  }
  const questId = Number(id);
  if (!Number.isInteger(questId)) notFound();
  const supabase = await createClient();
  const [{ data: q }, { data: clubs }, done] = await Promise.all([
    supabase.from("quests").select("*").eq("id", questId).maybeSingle(),
    supabase.from("quest_clubs").select("clubs ( slug, partner_status )").eq("quest_id", questId),
    completionCounts(),
  ]);
  if (!q) notFound();
  const notPartners = (clubs ?? []).filter((c) => c.clubs && c.clubs.partner_status !== "active").length;
  const values: QuestFormValues = {
    id: q.id,
    title: q.title,
    slug: q.slug,
    description: q.description ?? "",
    kind: q.kind,
    cadence: q.cadence,
    area_id: q.area_id ? String(q.area_id) : "",
    target: q.target,
    starts: isoToUkDate(q.starts_at),
    ends: isoToUkDate(q.ends_at, true),
    only_scans_in_window: q.only_scans_in_window,
    published: q.published,
    pro_only: q.pro_only,
    badge_id: q.badge_id ? String(q.badge_id) : "",
    reward_id: q.reward_id ? String(q.reward_id) : "",
    sort_order: q.sort_order,
    xp: q.xp == null ? "" : String(q.xp),
    clubs: (clubs ?? [])
      .map((c) => c.clubs?.slug)
      .filter(Boolean)
      .join("\n"),
  };
  return (
    <>
      <h1 className="text-2xl font-bold">{q.title}</h1>
      <p className="text-sm text-white/60">
        {done.get(q.id) ?? 0} players finished
        {q.kind === "clubs" && ` · ${clubs?.length ?? 0} clubs listed`}
        {notPartners > 0 && (
          <span className="text-amber-300">
            {" "}
            · {notPartners} of them aren&apos;t partners yet, so can&apos;t be scanned
          </span>
        )}
      </p>
      <QuestForm values={values} {...options} />
      {!q.published && (
        <form action={deleteQuest}>
          <input type="hidden" name="id" value={q.id} />
          <button className="text-sm text-red-300 underline">Delete this draft</button>
        </form>
      )}
    </>
  );
}

export default function QuestEditorPage(props: PageProps<"/admin/quests/[id]">) {
  return (
    <section className="flex flex-col gap-5">
      <Link href="/admin/quests" className="text-sm text-lime-300">
        ← All quests
      </Link>
      <Suspense fallback={<p className="text-white/60">Loading…</p>}>
        <Editor params={props.params} />
      </Suspense>
    </section>
  );
}
