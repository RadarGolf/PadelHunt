import { redirect } from "next/navigation";
import { Suspense } from "react";
import { ActionForm } from "@/components/action-form";
import { getUserId } from "@/lib/auth";
import { publicEnv } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";
import { addFriend, removeFriend, respondToFriend } from "./actions";
import { CopyLink } from "./copy-link";

export const metadata = { title: "Friends", robots: { index: false } };

const card = "flex flex-col gap-3 rounded-lg border border-cream/10 p-5";

type Friend = {
  user_id: string;
  handle: string | null;
  display_name: string | null;
  home_club: string | null;
};

function Name({ f }: { f: Friend }) {
  return (
    <span className="flex flex-col">
      <span className="font-semibold">{f.display_name || (f.handle ? `@${f.handle}` : "A player")}</span>
      <span className="text-xs text-cream/50">
        {f.display_name && f.handle ? `@${f.handle}` : ""}
        {f.home_club ? `${f.display_name && f.handle ? " · " : ""}plays at ${f.home_club}` : ""}
      </span>
    </span>
  );
}

function Button({
  action,
  userId,
  label,
  accept,
  quiet,
}: {
  action: (form: FormData) => Promise<void>;
  userId: string;
  label: string;
  accept?: boolean;
  quiet?: boolean;
}) {
  return (
    <form action={action}>
      <input type="hidden" name="user_id" value={userId} />
      {accept !== undefined && <input type="hidden" name="accept" value={accept ? "1" : "0"} />}
      <button
        className={
          quiet
            ? "text-sm text-cream/60 underline"
            : "rounded-md bg-brand-400 btn-chunky px-3 py-1.5 text-sm font-semibold text-ink-950"
        }
      >
        {label}
      </button>
    </form>
  );
}

async function Friends({ searchParams }: { searchParams: PageProps<"/friends">["searchParams"] }) {
  const userId = await getUserId();
  if (!userId) redirect("/sign-in?next=/friends");
  const { joined } = await searchParams;
  const supabase = await createClient();
  const [{ data: code }, { data: list }] = await Promise.all([
    supabase.rpc("my_invite_code"),
    supabase.rpc("my_friends"),
  ]);
  const rows = list ?? [];
  const incoming = rows.filter((r) => r.state === "incoming");
  const outgoing = rows.filter((r) => r.state === "outgoing");
  const friends = rows.filter((r) => r.state === "friend");
  const url = code ? new URL(`/invite/${code}`, publicEnv.NEXT_PUBLIC_SITE_URL).toString() : null;

  return (
    <>
      <h1 className="text-3xl font-bold">Friends</h1>
      {typeof joined === "string" && (
        <p role="status" className="rounded-md bg-brand-400/10 p-3 text-sm text-brand-200">
          You and @{joined} are now friends.
        </p>
      )}
      <p className="text-cream/70">
        Friends unlock squad quests: scan the same club together, follow each other to new clubs, and bring
        new hunters in.
      </p>

      <section className={card} aria-labelledby="invite">
        <h2 id="invite" className="text-xl font-bold">
          Invite a friend
        </h2>
        <p className="text-sm text-cream/60">
          Anyone who joins through your link becomes your friend straight away. When they scan their first
          club, it counts towards your invite quests.
        </p>
        {url ? <CopyLink url={url} /> : <p className="text-sm text-red-400">Couldn&apos;t load your link.</p>}
      </section>

      <section className={card} aria-labelledby="add">
        <h2 id="add" className="text-xl font-bold">
          Add by username
        </h2>
        <ActionForm action={addFriend} submit="Send request" pendingLabel="Sending…">
          <input
            name="handle"
            required
            aria-label="Their username"
            placeholder="padel_hunter"
            pattern="@?[A-Za-z0-9_]{3,24}"
            className="rounded-md border border-cream/20 bg-cream/5 px-3 py-2"
          />
        </ActionForm>
      </section>

      {incoming.length > 0 && (
        <section className={card} aria-labelledby="incoming">
          <h2 id="incoming" className="text-xl font-bold">
            Friend requests
          </h2>
          <ul className="flex flex-col gap-3">
            {incoming.map((f) => (
              <li key={f.user_id} className="flex items-center justify-between gap-3">
                <Name f={f} />
                <div className="flex items-center gap-3">
                  <Button action={respondToFriend} userId={f.user_id} accept label="Accept" />
                  <Button action={respondToFriend} userId={f.user_id} accept={false} label="Decline" quiet />
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className={card} aria-labelledby="list">
        <div className="flex items-baseline justify-between">
          <h2 id="list" className="text-xl font-bold">
            Your friends
          </h2>
          <span className="text-3xl font-black text-brand-300">{friends.length}</span>
        </div>
        {friends.length ? (
          <ul className="flex flex-col gap-3">
            {friends.map((f) => (
              <li key={f.user_id} className="flex items-center justify-between gap-3">
                <Name f={f} />
                <Button action={removeFriend} userId={f.user_id} label="Remove" quiet />
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-cream/60">No friends yet. Send your link to the people you play with.</p>
        )}
        {outgoing.length > 0 && (
          <>
            <h3 className="mt-2 text-sm font-semibold text-cream/70">Waiting for them to accept</h3>
            <ul className="flex flex-col gap-3">
              {outgoing.map((f) => (
                <li key={f.user_id} className="flex items-center justify-between gap-3">
                  <Name f={f} />
                  <Button action={removeFriend} userId={f.user_id} label="Cancel" quiet />
                </li>
              ))}
            </ul>
          </>
        )}
      </section>
    </>
  );
}

export default function FriendsPage(props: PageProps<"/friends">) {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-6 px-4 py-10">
      <Suspense fallback={<p className="text-cream/60">Loading…</p>}>
        <Friends searchParams={props.searchParams} />
      </Suspense>
    </main>
  );
}
