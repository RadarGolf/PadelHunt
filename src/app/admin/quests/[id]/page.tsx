import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { completionCounts, questFormOptions } from "@/lib/admin-quests";
import { requireStaff } from "@/lib/auth";
import { DEFAULT_POSTER_COLOUR, isoToUkDate } from "@/lib/quest-form";
import { describeRule, ruleClubFacts, type QuestRule } from "@/lib/quest-rules";
import { createClient } from "@/lib/supabase/server";
import { deleteQuest } from "../actions";
import { QuestForm, type QuestFormValues } from "../quest-form";

const BLANK: QuestFormValues = {
  title: "",
  slug: "",
  description: "",
  category: "",
  audience: "player",
  coin_style: "metal",
  cadence: "monthly",
  target: 3,
  tier_targets: null,
  starts: "",
  ends: "",
  only_scans_in_window: true,
  published: false,
  pro_only: false,
  badge_id: "",
  reward_id: "",
  sort_order: 50,
  xp: "",
  coins: "",
  clubs: "",
  featured_by: "",
  featured_colour: DEFAULT_POSTER_COLOUR,
  rule: { count: "clubs" },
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
  const rule = (q.rule ?? {}) as QuestRule;
  const { data: matching } = await supabase.rpc("quest_rule_club_count", { rule });
  const facts = ruleClubFacts(rule);
  const values: QuestFormValues = {
    id: q.id,
    title: q.title,
    slug: q.slug,
    description: q.description ?? "",
    category: q.category ?? "",
    audience: q.audience as QuestFormValues["audience"],
    coin_style: q.coin_style as QuestFormValues["coin_style"],
    cadence: q.cadence,
    target: q.target,
    tier_targets: q.tier_targets,
    starts: isoToUkDate(q.starts_at),
    ends: isoToUkDate(q.ends_at, true),
    only_scans_in_window: q.only_scans_in_window,
    published: q.published,
    pro_only: q.pro_only,
    badge_id: q.badge_id ? String(q.badge_id) : "",
    reward_id: q.reward_id ? String(q.reward_id) : "",
    sort_order: q.sort_order,
    xp: q.xp == null ? "" : String(q.xp),
    coins: q.coins == null ? "" : String(q.coins),
    featured_by: q.featured_by ?? "",
    featured_colour: q.featured_colour ?? DEFAULT_POSTER_COLOUR,
    rule,
    clubs: (clubs ?? [])
      .map((c) => c.clubs?.slug)
      .filter(Boolean)
      .join("\n"),
  };
  return (
    <>
      <h1 className="text-2xl font-bold">{q.title}</h1>
      <p className="text-sm text-cream/60">
        {done.get(q.id) ?? 0} players finished
        {rule.club?.quest_list && ` · ${clubs?.length ?? 0} clubs listed`}
        {notPartners > 0 && (
          <span className="text-amber-300">
            {" "}
            · {notPartners} of them aren&apos;t partners yet, so can&apos;t be scanned
          </span>
        )}
      </p>
      <div className="flex max-w-3xl flex-col gap-1 rounded-lg bg-cream/5 p-3 text-sm">
        <p>{describeRule(rule)}</p>
        <p className="text-cream/60">
          {matching ?? 0} partner club{matching === 1 ? " matches" : "s match"} the club types and facts right
          now
          {rule.club?.home || rule.club?.min_miles_from_home || rule.club?.max_miles_from_home
            ? " (before each player's home and distance filters)"
            : ""}
          .
        </p>
        {facts.length > 0 && (
          <p className="text-amber-300">
            Needs club facts that staff fill in on each club&apos;s manage page: {facts.join(", ")}.
          </p>
        )}
      </div>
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
      <Link href="/admin/quests" className="text-sm text-brand-300">
        ← All quests
      </Link>
      <Suspense fallback={<p className="text-cream/60">Loading…</p>}>
        <Editor params={props.params} />
      </Suspense>
    </section>
  );
}
