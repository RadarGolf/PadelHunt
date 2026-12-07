import { redirect } from "next/navigation";
import { Suspense } from "react";
import { getInvite } from "@/lib/club-join-data";
import { createClient } from "@/lib/supabase/server";
import { DeadLink, JoinHeader, card, mono } from "../../ui";
import { NewAccountForm, SignedInForm } from "./forms";

export const metadata = { title: "Claim your club", robots: { index: false, follow: false } };

async function Account({ params }: { params: PageProps<"/join/[token]/account">["params"] }) {
  const { token } = await params;
  const invite = await getInvite(token);
  if (!invite) return <DeadLink state="missing" />;
  if (invite.state === "expired" || invite.state === "revoked") return <DeadLink state={invite.state} />;
  if (invite.member) redirect(`/join/${token}/plan`);
  if (invite.state === "claimed") return <DeadLink state="claimed" />;

  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  const user = data.user;
  const meta = (user?.user_metadata ?? {}) as { full_name?: string; club_role?: string };
  const { club, wants } = invite;

  return (
    <main className="mx-auto flex w-full max-w-[1080px] flex-wrap items-start gap-8 px-6 pt-10 pb-14">
      <section className={`${card} flex min-w-0 flex-[999_1_520px] flex-col gap-5`}>
        <div className="flex flex-col gap-2">
          <h1 className="text-[34px]">Claim {club.name}</h1>
          <p className="text-mist">
            Your invite went to <span className="text-paper">{invite.email}</span>. Sign up with that address and you
            can go live straight away.
          </p>
        </div>
        {user ? (
          <SignedInForm token={token} clubName={club.name} email={user.email ?? ""} name={meta.full_name ?? invite.contact_name ?? undefined} role={meta.club_role} />
        ) : (
          <NewAccountForm token={token} clubName={club.name} email={invite.email} name={invite.contact_name ?? undefined} />
        )}
      </section>
      <aside className="flex min-w-0 flex-[1_1_300px] flex-col gap-4">
        <div className={`${card} flex flex-col gap-3 p-6`}>
          <span className={mono}>YOUR CLUB</span>
          <span className="text-xl font-bold">{club.name}</span>
          {club.town && <span className="text-sm text-mist">{club.town}</span>}
          {wants > 0 && (
            <div className="flex items-baseline gap-2 pt-1.5">
              <span className="font-mono text-4xl text-hunt">{wants}</span>
              <span className="text-sm text-mist">{wants === 1 ? "player waiting" : "players waiting"} to collect you</span>
            </div>
          )}
        </div>
        <div className={`${card} flex flex-col gap-3.5 p-6`}>
          <span className={mono}>NEXT</span>
          <ol className="flex list-decimal flex-col gap-2.5 pl-5 text-[15px] leading-snug">
            <li>Pick Basic or Gold (or stay free)</li>
            <li>Pay securely with Stripe</li>
            <li>Add photos and links, and you&apos;re live</li>
          </ol>
          <span className="text-[13px] text-mist">Stop at any point and come back to this link. Your progress is saved.</span>
        </div>
      </aside>
    </main>
  );
}

export default function AccountPage(props: PageProps<"/join/[token]/account">) {
  return (
    <>
      <JoinHeader step={0} />
      <Suspense fallback={<p className="px-6 py-16 text-mist">Loading…</p>}>
        <Account params={props.params} />
      </Suspense>
    </>
  );
}
