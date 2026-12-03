import Link from "next/link";
import { Suspense } from "react";
import { ActionForm } from "@/components/action-form";
import { getUserId } from "@/lib/auth";
import { getClubReviews } from "@/lib/data/reviews";
import { HOLD_REASON_TEXT, monthLabel, REPORT_REASONS, REVIEW_CATEGORIES, starString } from "@/lib/reviews";
import { createClient } from "@/lib/supabase/server";
import { deleteReview, reportReview, saveReview } from "./actions";

const fmtDate = (d: string) =>
  new Date(d).toLocaleDateString("en-GB", { month: "short", year: "numeric", timeZone: "Europe/London" });

export async function ReviewsSection({
  clubId,
  slug,
  partner,
}: {
  clubId: number;
  slug: string;
  partner: boolean;
}) {
  const { reviews, count, needed, score, categories } = await getClubReviews(clubId, slug);
  return (
    <section aria-labelledby="ratings" className="flex flex-col gap-5 rounded-lg border border-cream/10 p-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 id="ratings" className="text-xl font-bold">
            Player ratings
          </h2>
          <p className="text-sm text-cream/60">
            {count === 0
              ? partner
                ? "No ratings yet. Scan in here, then come back to rate it."
                : "No ratings yet."
              : `${count} rating${count === 1 ? "" : "s"} from players`}
          </p>
        </div>
        {score != null ? (
          <p className="text-right">
            <span className="text-4xl font-black text-brand-300">{score.toFixed(1)}</span>
            <span className="ml-1 text-cream/50">/ 5</span>
          </p>
        ) : count > 0 ? (
          <p className="text-xs sm:max-w-56 sm:text-right text-cream/50">
            The score shows once {needed} players have rated this club.
          </p>
        ) : null}
      </div>

      {categories && (
        <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {REVIEW_CATEGORIES.map((c) =>
            categories[c.key] != null ? (
              <div key={c.key} className="rounded-md bg-cream/5 p-2 text-center">
                <dt className="text-xs text-cream/60">{c.label}</dt>
                <dd className="font-bold">{Number(categories[c.key]).toFixed(1)}</dd>
              </div>
            ) : null,
          )}
        </dl>
      )}

      <Suspense fallback={null}>
        <MyReview clubId={clubId} slug={slug} />
      </Suspense>

      {reviews.length > 0 && (
        <ol className="flex flex-col gap-4">
          {reviews.map((r) => (
            <li key={r.id} className="flex flex-col gap-2 border-t border-cream/10 pt-4">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <span
                  className="text-lg tracking-wider text-brand-300"
                  aria-label={`${r.overall} out of 5 stars`}
                >
                  {starString(r.overall)}
                </span>
                {r.verified_visit && (
                  <span className="rounded-full bg-brand-400/15 px-2 py-0.5 text-xs font-semibold text-brand-300">
                    Verified visit
                  </span>
                )}
                <span className="text-sm text-cream/60">
                  {r.author_handle ? (
                    <Link href={`/u/${r.author_handle}`} className="hover:underline">
                      {r.author_name}
                    </Link>
                  ) : (
                    "A PadelHunt player"
                  )}
                  {" · "}
                  {monthLabel(r.played_month)
                    ? `played ${monthLabel(r.played_month)}`
                    : fmtDate(r.created_at!)}
                </span>
              </div>
              {REVIEW_CATEGORIES.some((c) => r[c.key] != null) && (
                <p className="text-xs text-cream/50">
                  {REVIEW_CATEGORIES.filter((c) => r[c.key] != null)
                    .map((c) => `${c.label} ${r[c.key]}/5`)
                    .join(" · ")}
                </p>
              )}
              {r.body && <p className="whitespace-pre-line text-cream/85">{r.body}</p>}
              {r.reply_body && (
                <div className="ml-4 rounded-md border-l-2 border-brand-400/50 bg-cream/5 p-3 text-sm">
                  <p className="mb-1 text-xs font-semibold text-cream/60">Reply from the club</p>
                  <p className="whitespace-pre-line text-cream/80">{r.reply_body}</p>
                </div>
              )}
              <ReportForm slug={slug} reviewId={r.id!} hasReply={Boolean(r.reply_body)} />
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

function ReportForm({ slug, reviewId, hasReply }: { slug: string; reviewId: number; hasReply: boolean }) {
  return (
    <details className="text-xs text-cream/40">
      <summary className="w-fit cursor-pointer hover:text-cream/70">Report</summary>
      <ActionForm
        action={reportReview}
        submit="Send report"
        pendingLabel="Sending…"
        className="mt-2 flex max-w-md flex-col gap-2"
      >
        <input type="hidden" name="slug" value={slug} />
        <input type="hidden" name="review" value={reviewId} />
        {hasReply && (
          <label className="flex flex-col gap-1">
            What are you reporting?
            <select
              name="target"
              className="rounded-md border border-cream/20 bg-black px-2 py-1 text-sm text-cream"
            >
              <option value="review">The review</option>
              <option value="reply">The club&apos;s reply</option>
            </select>
          </label>
        )}
        <label className="flex flex-col gap-1">
          Reason
          <select
            name="reason"
            required
            className="rounded-md border border-cream/20 bg-black px-2 py-1 text-sm text-cream"
          >
            {REPORT_REASONS.map((r) => (
              <option key={r.value} value={r.value}>
                {r.label}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1">
          Anything else a moderator should know? (optional)
          <textarea
            name="note"
            maxLength={500}
            rows={2}
            className="rounded-md border border-cream/20 bg-cream/5 px-2 py-1 text-sm text-cream"
          />
        </label>
      </ActionForm>
    </details>
  );
}

/** The signed-in player's own review: write, edit or delete it. */
async function MyReview({ clubId, slug }: { clubId: number; slug: string }) {
  const userId = await getUserId();
  if (!userId) {
    return (
      <p className="rounded-md bg-cream/5 p-3 text-sm text-cream/70">
        <Link href={`/sign-in?next=/clubs/${slug}`} className="text-brand-300 underline">
          Sign in
        </Link>{" "}
        to rate this club after you&apos;ve played here.
      </p>
    );
  }
  const supabase = await createClient();
  const [{ data: mine }, { count: scanned }, { count: member }] = await Promise.all([
    supabase
      .from("reviews")
      .select(
        "overall, courts, facilities, atmosphere, value, body, played_month, status, hold_reason, removed_reason",
      )
      .eq("club_id", clubId)
      .eq("user_id", userId)
      .maybeSingle(),
    supabase
      .from("scans")
      .select("id", { count: "exact", head: true })
      .eq("club_id", clubId)
      .eq("user_id", userId)
      .eq("flagged", false),
    supabase
      .from("club_members")
      .select("club_id", { count: "exact", head: true })
      .eq("club_id", clubId)
      .eq("user_id", userId),
  ]);

  if (member) {
    return (
      <p className="rounded-md bg-cream/5 p-3 text-sm text-cream/70">
        You help run this club, so you can&apos;t rate it. You can reply to reviews from{" "}
        <Link href={`/manage/${slug}`} className="text-brand-300 underline">
          your club dashboard
        </Link>
        .
      </p>
    );
  }
  if (mine?.status === "removed") {
    return (
      <p className="rounded-md border border-red-400/30 bg-red-400/5 p-3 text-sm text-red-200">
        A moderator took down your review of this club{mine.removed_reason ? `: ${mine.removed_reason}` : "."}
      </p>
    );
  }
  if (!mine && !scanned) {
    return (
      <p className="rounded-md bg-cream/5 p-3 text-sm text-cream/70">
        Scan the QR stand when you play here, then you can rate the club. Ratings from real visits keep scores
        fair.
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-2">
      {mine?.status === "live" && (
        <p className="text-sm text-brand-300">
          ✓ Your rating is live on this page:{" "}
          <span aria-label={`${mine.overall} out of 5 stars`}>{starString(mine.overall)}</span>
        </p>
      )}
      {mine?.status === "held" && (
        <p className="text-sm text-amber-300">
          Your review is waiting for a moderator
          {mine.hold_reason && HOLD_REASON_TEXT[mine.hold_reason]
            ? `, because ${HOLD_REASON_TEXT[mine.hold_reason]}`
            : ""}
          .
        </p>
      )}
      <details open={!mine} className="rounded-md bg-cream/5 p-4">
        <summary className="cursor-pointer font-semibold">
          {mine ? "Edit your review" : "Rate this club"}
        </summary>
        <ActionForm
          action={saveReview}
          submit={mine ? "Update review" : "Post review"}
          className="mt-3 flex flex-col gap-4"
        >
          <input type="hidden" name="slug" value={slug} />
          <StarPicker name="overall" label="Overall" required value={mine?.overall} />
          <div className="grid gap-3 sm:grid-cols-2">
            {REVIEW_CATEGORIES.map((c) => (
              <StarPicker
                key={c.key}
                name={c.key}
                label={`${c.label} (optional)`}
                value={mine?.[c.key]}
                small
              />
            ))}
          </div>
          <label className="flex flex-col gap-1 text-sm">
            Your review (optional)
            <textarea
              name="body"
              rows={4}
              maxLength={1500}
              defaultValue={mine?.body ?? ""}
              placeholder="What were the courts like? Would you go back?"
              className="rounded-md border border-cream/20 bg-cream/5 px-3 py-2"
            />
          </label>
          <label className="flex w-fit flex-col gap-1 text-sm">
            When did you play? (optional)
            <input
              type="month"
              name="played"
              defaultValue={mine?.played_month?.slice(0, 7) ?? ""}
              className="rounded-md border border-cream/20 bg-cream/5 px-3 py-2"
            />
          </label>
        </ActionForm>
        {mine && (
          <ActionForm
            action={deleteReview}
            submit="Delete my review"
            pendingLabel="Deleting…"
            className="mt-3 flex flex-col gap-2"
          >
            <input type="hidden" name="slug" value={slug} />
          </ActionForm>
        )}
      </details>
    </div>
  );
}

function StarPicker(props: {
  name: string;
  label: string;
  value?: number | null;
  required?: boolean;
  small?: boolean;
}) {
  return (
    <fieldset className="flex flex-col gap-1">
      <legend className="mb-1 text-sm">{props.label}</legend>
      <div className="flex flex-wrap gap-1">
        {!props.required && (
          <label className="cursor-pointer">
            <input
              type="radio"
              name={props.name}
              value=""
              defaultChecked={props.value == null}
              className="peer sr-only"
            />
            <span className="block rounded-md border border-cream/15 px-2 py-1 text-xs text-cream/50 peer-checked:border-cream/50 peer-checked:text-cream peer-focus-visible:ring-2 peer-focus-visible:ring-brand-300">
              Skip
            </span>
          </label>
        )}
        {[1, 2, 3, 4, 5].map((n) => (
          <label key={n} className="cursor-pointer">
            <input
              type="radio"
              name={props.name}
              value={n}
              required={props.required}
              defaultChecked={props.value === n}
              className="peer sr-only"
            />
            <span
              className={`block rounded-md border border-cream/15 ${props.small ? "px-2 py-1 text-xs" : "px-3 py-2 text-sm"} peer-checked:border-brand-300 peer-checked:bg-brand-400 btn-chunky peer-checked:font-bold peer-checked:text-ink-950 peer-focus-visible:ring-2 peer-focus-visible:ring-brand-300`}
            >
              {n}★
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
