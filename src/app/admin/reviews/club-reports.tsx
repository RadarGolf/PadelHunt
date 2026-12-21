import Link from "next/link";
import { ActionForm } from "@/components/action-form";
import { requireStaff } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { handleClubReport } from "./actions";

const input = "rounded-md border border-cream/20 bg-cream/5 px-3 py-2 text-sm";
const REASONS: Record<string, string> = {
  wrong_info: "Wrong info",
  qr_missing: "QR missing or not scanning",
  closed: "Closed or moved",
  media: "Photo or video",
  other: "Something else",
};
const STATUS: Record<string, string> = {
  new: "New",
  checking: "Checking",
  sent_to_club: "With the club",
  fixed: "Fixed",
  dismissed: "Dismissed",
};
const when = (v: string) =>
  new Date(v).toLocaleDateString("en-GB", { timeZone: "Europe/London", day: "numeric", month: "short" });

/**
 * Player reports about club pages (wrong hours, missing QR, closed…). Staff send them to the club,
 * fix them themselves, or dismiss them. The club never sees who reported.
 */
export async function ClubReports() {
  await requireStaff(["moderator", "editor"]);
  const supabase = await createClient();
  const [{ data: open }, { data: recent }] = await Promise.all([
    supabase
      .from("club_reports")
      .select("id, reason, note, status, club_message, created_at, updated_at, user_id, clubs ( slug, name )")
      .in("status", ["new", "checking", "sent_to_club"])
      .order("created_at"),
    supabase
      .from("club_reports")
      .select("id, reason, status, updated_at, clubs ( slug, name )")
      .in("status", ["fixed", "dismissed"])
      .order("updated_at", { ascending: false })
      .limit(20),
  ]);
  const ids = [...new Set((open ?? []).map((r) => r.user_id).filter(Boolean))] as string[];
  const { data: who } = ids.length ? await supabase.from("profiles").select("id, handle").in("id", ids) : { data: [] };
  const handle = (id: string | null) => who?.find((p) => p.id === id)?.handle;

  return (
    <>
      <section className="flex flex-col gap-4">
        <h2 className="text-lg font-semibold">
          Club reports <span className="text-cream/50">({open?.length ?? 0})</span>
        </h2>
        {!open?.length && <p className="text-cream/60">Nothing waiting. Reports players send from club pages show up here.</p>}
        {(open ?? []).map((r) => (
          <article key={r.id} className="flex flex-col gap-3 rounded-lg border border-cream/10 p-4">
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <span
                className={`rounded-full px-2 py-0.5 text-xs font-semibold ${r.status === "new" ? "bg-amber-400 text-ink-950" : "bg-cream/10"}`}
              >
                {STATUS[r.status] ?? r.status}
              </span>
              <span className="font-semibold">{REASONS[r.reason] ?? r.reason}</span>
              {r.clubs && (
                <Link href={`/clubs/${r.clubs.slug}`} className="text-brand-300 underline">
                  {r.clubs.name}
                </Link>
              )}
              <span className="text-cream/50">
                {handle(r.user_id) ? `by @${handle(r.user_id)}` : "by a player"} · {when(r.created_at)}
              </span>
            </div>
            {r.note && <p className="whitespace-pre-line rounded-md bg-cream/5 p-3 text-sm">{r.note}</p>}
            {r.status === "sent_to_club" && (
              <p className="text-xs text-cream/70">
                Sent to the club {when(r.updated_at)}: “{r.club_message}”. It clears when they tick it off.
              </p>
            )}
            <div className="flex flex-col gap-3 md:flex-row md:items-start">
              {r.status !== "sent_to_club" && (
                <ActionForm action={handleClubReport} submit="Send to club" pendingLabel="Sending…" className="flex flex-1 flex-col gap-2">
                  <input type="hidden" name="id" value={r.id} />
                  <input type="hidden" name="status" value="sent_to_club" />
                  <input
                    name="message"
                    required
                    maxLength={500}
                    defaultValue={r.note ?? ""}
                    placeholder="What the club should check (they won't see who sent it)"
                    aria-label="Message to the club"
                    className={input}
                  />
                </ActionForm>
              )}
              <div className="flex flex-wrap items-start gap-2">
                {r.clubs && (
                  <Link href={`/manage/${r.clubs.slug}`} className="btn-quiet px-3 py-2 text-sm">
                    Fix it myself
                  </Link>
                )}
                <ActionForm action={handleClubReport} submit="Mark fixed" pendingLabel="Saving…">
                  <input type="hidden" name="id" value={r.id} />
                  <input type="hidden" name="status" value="fixed" />
                </ActionForm>
                <ActionForm action={handleClubReport} submit="Dismiss" pendingLabel="Saving…">
                  <input type="hidden" name="id" value={r.id} />
                  <input type="hidden" name="status" value="dismissed" />
                </ActionForm>
              </div>
            </div>
          </article>
        ))}
      </section>
      {recent?.length ? (
        <section className="flex flex-col gap-2">
          <h2 className="text-lg font-semibold">Recently closed</h2>
          <ul className="flex flex-col gap-1 text-sm text-cream/70">
            {recent.map((r) => (
              <li key={r.id}>
                {when(r.updated_at)} · {r.clubs?.name ?? "A club"} · {REASONS[r.reason] ?? r.reason} · {STATUS[r.status]}
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </>
  );
}
