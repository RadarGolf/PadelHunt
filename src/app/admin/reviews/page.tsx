import Link from "next/link";
import { Suspense } from "react";
import { ActionForm } from "@/components/action-form";
import { requireStaff } from "@/lib/auth";
import { HOLD_REASON_TEXT, REPORT_REASONS, starString } from "@/lib/reviews";
import { createClient } from "@/lib/supabase/server";
import { approveItem, releaseAccount, removeItem } from "./actions";
import { ClubReports } from "./club-reports";
import { CrewNames } from "./crew-names";

const reasonLabel = (r: string) => REPORT_REASONS.find((x) => x.value === r)?.label ?? r;
const input = "rounded-md border border-cream/20 bg-cream/5 px-3 py-2 text-sm";

type Item = {
  key: string;
  target: "review" | "reply" | "profile";
  review?: number;
  profile?: string;
  slug?: string;
  where: string;
  stars?: number;
  text: string | null;
  status: "held" | "live";
  holdReason: string | null;
  author: string;
  authorId: string | null;
  reports: { reason: string; note: string | null }[];
};

async function Queue() {
  await requireStaff(["moderator"]);
  const supabase = await createClient();
  const [
    { data: reports },
    { data: heldReviews },
    { data: heldReplies },
    { data: hiddenProfiles },
    { data: heldAccounts },
  ] = await Promise.all([
    supabase
      .from("reports")
      .select("target_type, review_id, profile_id, reason, note")
      .eq("status", "open")
      .order("created_at"),
    supabase.from("reviews").select("id").eq("status", "held"),
    supabase.from("review_replies").select("review_id").eq("status", "held"),
    supabase.from("profiles").select("id").not("public_hidden_at", "is", null),
    supabase
      .from("profile_holds")
      .select("id, handle, display_name, held_at, held_reason")
      .not("held_at", "is", null)
      .order("held_at", { ascending: false }),
  ]);

  // Everything held, plus anything with an open report even if it's still live.
  const reviewIds = new Set<number>([
    ...(heldReviews ?? []).map((r) => r.id),
    ...(reports ?? []).filter((r) => r.target_type === "review").map((r) => r.review_id!),
  ]);
  const replyIds = new Set<number>([
    ...(heldReplies ?? []).map((r) => r.review_id),
    ...(reports ?? []).filter((r) => r.target_type === "reply").map((r) => r.review_id!),
  ]);
  const profileIds = new Set<string>([
    ...(hiddenProfiles ?? []).map((p) => p.id),
    ...(reports ?? []).filter((r) => r.target_type === "profile").map((r) => r.profile_id!),
  ]);

  const [{ data: reviews }, { data: replies }, { data: profiles }] = await Promise.all([
    reviewIds.size
      ? supabase
          .from("reviews")
          .select("id, overall, body, status, hold_reason, user_id, clubs ( slug, name )")
          .in("id", [...reviewIds])
      : Promise.resolve({ data: [] as never[] }),
    replyIds.size
      ? supabase
          .from("review_replies")
          .select("review_id, body, status, hold_reason, user_id, clubs ( slug, name )")
          .in("review_id", [...replyIds])
      : Promise.resolve({ data: [] as never[] }),
    profileIds.size
      ? supabase
          .from("profiles")
          .select("id, handle, display_name, bio, public_hidden_at")
          .in("id", [...profileIds])
      : Promise.resolve({ data: [] as never[] }),
  ]);
  const authorIds = [
    ...new Set([...(reviews ?? []), ...(replies ?? [])].map((r) => r.user_id).filter(Boolean)),
  ] as string[];
  const { data: authors } = authorIds.length
    ? await supabase.from("profiles").select("id, handle, display_name").in("id", authorIds)
    : { data: [] };
  const nameOf = (id: string | null) => {
    const p = authors?.find((a) => a.id === id);
    return p?.handle ? `@${p.handle}` : (p?.display_name ?? "Player without a username");
  };
  const reportsFor = (t: string, review?: number, profile?: string) =>
    (reports ?? []).filter(
      (r) => r.target_type === t && (t === "profile" ? r.profile_id === profile : r.review_id === review),
    );

  const items: Item[] = [
    ...(reviews ?? [])
      .filter((r) => r.status !== "removed")
      .map((r) => ({
        key: `review-${r.id}`,
        target: "review" as const,
        review: r.id,
        slug: r.clubs?.slug,
        where: `Review of ${r.clubs?.name ?? "a club"}`,
        stars: r.overall,
        text: r.body,
        status: r.status as "held" | "live",
        holdReason: r.hold_reason,
        author: nameOf(r.user_id),
        authorId: r.user_id,
        reports: reportsFor("review", r.id),
      })),
    ...(replies ?? [])
      .filter((r) => r.status !== "removed")
      .map((r) => ({
        key: `reply-${r.review_id}`,
        target: "reply" as const,
        review: r.review_id,
        slug: r.clubs?.slug,
        where: `${r.clubs?.name ?? "A club"}'s reply to a review`,
        text: r.body,
        status: r.status as "held" | "live",
        holdReason: r.hold_reason,
        author: nameOf(r.user_id),
        authorId: r.user_id,
        reports: reportsFor("reply", r.review_id),
      })),
    ...(profiles ?? []).map((p) => ({
      key: `profile-${p.id}`,
      target: "profile" as const,
      profile: p.id,
      where: "Player profile",
      text: [p.handle && `@${p.handle}`, p.display_name, p.bio].filter(Boolean).join(" · ") || null,
      status: (p.public_hidden_at ? "held" : "live") as "held" | "live",
      holdReason: p.public_hidden_at ? "reports" : null,
      author: p.handle ? `@${p.handle}` : "Player without a username",
      authorId: p.id,
      reports: reportsFor("profile", undefined, p.id),
    })),
  ].sort((a, b) =>
    a.status === b.status ? b.reports.length - a.reports.length : a.status === "held" ? -1 : 1,
  );

  return (
    <>
      <section className="flex flex-col gap-4">
        <h2 className="text-lg font-semibold">
          To check <span className="text-cream/50">({items.length})</span>
        </h2>
        {items.length === 0 && (
          <p className="text-cream/60">Nothing waiting. Held and reported reviews show up here.</p>
        )}
        {items.map((it) => (
          <article key={it.key} className="flex flex-col gap-3 rounded-lg border border-cream/10 p-4">
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <span
                className={`rounded-full px-2 py-0.5 text-xs font-semibold ${it.status === "held" ? "bg-amber-400 text-ink-950" : "bg-cream/10"}`}
              >
                {it.status === "held" ? "Hidden" : "Still live"}
              </span>
              <span className="font-semibold">{it.where}</span>
              {it.slug && (
                <Link href={`/clubs/${it.slug}`} className="text-brand-300 underline">
                  open club
                </Link>
              )}
              <span className="text-cream/50">by {it.author}</span>
            </div>
            {it.stars != null && <p className="tracking-wider text-brand-300">{starString(it.stars)}</p>}
            {it.text && <p className="whitespace-pre-line rounded-md bg-cream/5 p-3 text-sm">{it.text}</p>}
            {it.holdReason && (
              <p className="text-xs text-amber-300">
                Held because {HOLD_REASON_TEXT[it.holdReason] ?? it.holdReason}.
              </p>
            )}
            {it.reports.length > 0 && (
              <ul className="text-xs text-cream/70">
                {it.reports.map((r, i) => (
                  <li key={i}>
                    Report: {reasonLabel(r.reason)}
                    {r.note && <span className="text-cream/50"> · “{r.note}”</span>}
                  </li>
                ))}
              </ul>
            )}
            <div className="flex flex-col gap-3 md:flex-row md:items-start">
              <ActionForm
                action={approveItem}
                submit={it.status === "held" ? "Approve and show" : "Keep it"}
                pendingLabel="Saving…"
              >
                <TargetFields it={it} />
              </ActionForm>
              <ActionForm
                action={removeItem}
                submit="Remove"
                pendingLabel="Removing…"
                className="flex flex-1 flex-col gap-2"
              >
                <TargetFields it={it} />
                <input
                  name="reason"
                  required
                  maxLength={300}
                  placeholder="Reason the author will see"
                  aria-label="Reason for removing"
                  className={input}
                />
                <label className="flex items-center gap-2 text-xs text-cream/70">
                  <input type="checkbox" name="hold_account" /> Also put the author&apos;s account on hold
                </label>
              </ActionForm>
            </div>
          </article>
        ))}
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold">Accounts on hold</h2>
        <p className="text-sm text-cream/60">
          Held accounts can still play, but can&apos;t post reviews, replies or reports.
        </p>
        {heldAccounts?.length ? (
          <ul className="flex flex-col gap-2">
            {heldAccounts.map((a) => (
              <li key={a.id} className="flex flex-wrap items-center gap-3 rounded-md bg-cream/5 p-3 text-sm">
                <span className="font-semibold">
                  {a.handle ? `@${a.handle}` : (a.display_name ?? "Player")}
                </span>
                <span className="text-cream/60">{a.held_reason}</span>
                <ActionForm
                  action={releaseAccount}
                  submit="Release"
                  pendingLabel="Releasing…"
                  className="ml-auto"
                >
                  <input type="hidden" name="user" value={a.id} />
                </ActionForm>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-cream/60">None.</p>
        )}
      </section>
    </>
  );
}

function TargetFields({ it }: { it: Item }) {
  return (
    <>
      <input type="hidden" name="target" value={it.target} />
      {it.review != null && <input type="hidden" name="review" value={it.review} />}
      {it.profile && <input type="hidden" name="profile" value={it.profile} />}
      {it.slug && <input type="hidden" name="slug" value={it.slug} />}
    </>
  );
}

async function Tabbed({ searchParams }: { searchParams: PageProps<"/admin/reviews">["searchParams"] }) {
  const { tab: asked } = await searchParams;
  const tab = asked === "clubs" || asked === "crews" ? asked : "reviews";
  const link = (key: string, label: string) => (
    <Link
      href={key === "reviews" ? "/admin/reviews" : `/admin/reviews?tab=${key}`}
      aria-current={tab === key ? "page" : undefined}
      className={`rounded-full px-4 py-1.5 text-sm font-semibold ${tab === key ? "bg-cream text-ink-950" : "bg-cream/10"}`}
    >
      {label}
    </Link>
  );
  return (
    <>
      <nav aria-label="Queues" className="flex gap-2">
        {link("reviews", "Reviews and profiles")}
        {link("clubs", "Club reports")}
        {link("crews", "Crew names")}
      </nav>
      {tab === "clubs" ? <ClubReports /> : tab === "crews" ? <CrewNames /> : <Queue />}
    </>
  );
}

export default function ReviewsAdminPage(props: PageProps<"/admin/reviews">) {
  return (
    <section className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-bold">Reviews and reports</h1>
        <p className="text-cream/60">
          Reviews with links, contact details or bad language wait here automatically, as does anything
          reported by enough players. Club reports are players telling us a club page is wrong. Crew
          names are ones a crew member has reported.
        </p>
      </div>
      <Suspense fallback={<p className="text-cream/60">Loading the queue…</p>}>
        <Tabbed searchParams={props.searchParams} />
      </Suspense>
    </section>
  );
}
