import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { ActionForm } from "@/components/action-form";
import { getUserId } from "@/lib/auth";
import { getMyQuests } from "@/lib/data/quests";
import { createClient } from "@/lib/supabase/server";
import { buyReward, retryRewards } from "../actions";

export const metadata = { title: "Your rewards", robots: { index: false } };

const card = "panel flex flex-col gap-3 p-5";

async function Rewards() {
  const userId = await getUserId();
  if (!userId) redirect("/sign-in?next=/me/rewards");
  const supabase = await createClient();
  const [{ data: rewards }, { data: phone }, quests, { data: progress }, { data: shop }] = await Promise.all([
    supabase
      .from("my_rewards")
      .select("code, title, details, terms, expires_at, retailer, website_url")
      .order("assigned_at", { ascending: false }),
    supabase.from("phone_verifications").select("verified_at").eq("user_id", userId).maybeSingle(),
    getMyQuests(),
    supabase.from("my_progress").select("coins").maybeSingle(),
    supabase
      .from("rewards")
      .select("id, title, details, coin_price, retailers ( name )")
      .not("coin_price", "is", null)
      .eq("active", true)
      .order("coin_price"),
  ]);
  const owned = new Set((rewards ?? []).map((r) => r.title));
  const waiting = quests.filter(
    (q) => q.completed_at && (q.reward_result === "needs_phone" || q.reward_result === "out_of_codes"),
  );
  return (
    <>
      <p className="font-mono text-sm text-cream/60">
        <span className="text-ball">{(progress?.coins ?? 0).toLocaleString("en-GB")}</span> coins to spend
      </p>
      {!phone && (
        <p className="panel p-4 text-sm">
          Check your phone number to unlock rewards.{" "}
          <Link href="/me/settings#phone" className="text-brand-300 underline">
            Check it in Settings
          </Link>
        </p>
      )}
      <section className={card} aria-labelledby="rewards">
        <h2 id="rewards" className="text-xl font-bold">
          Your rewards
        </h2>
        {rewards?.length ? (
          <ul className="flex flex-col gap-3">
            {rewards.map((r) => (
              <li key={r.code} className="rounded-md bg-cream/5 p-3">
                <p className="font-semibold">{r.title}</p>
                <p className="text-sm text-cream/60">{r.retailer}</p>
                <p className="mt-2 select-all font-mono text-lg font-bold tracking-wider text-brand-300">
                  {r.code}
                </p>
                {r.details && <p className="mt-1 text-sm text-cream/70">{r.details}</p>}
                {r.expires_at && (
                  <p className="text-xs text-cream/50">
                    Use by {new Date(r.expires_at).toLocaleDateString("en-GB", { timeZone: "Europe/London" })}
                  </p>
                )}
                {r.terms && (
                  <details className="text-xs text-cream/50">
                    <summary className="cursor-pointer">Terms</summary>
                    <p className="whitespace-pre-line">{r.terms}</p>
                  </details>
                )}
                {r.website_url && (
                  <a
                    href={r.website_url}
                    target="_blank"
                    rel="noopener"
                    className="text-sm text-brand-300 underline"
                  >
                    Shop at {r.retailer}
                  </a>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-cream/60">Finish hunts to unlock discount codes from our partner shops.</p>
        )}
        {waiting.length > 0 && phone && (
          <ActionForm action={retryRewards} submit="Check for my rewards" pendingLabel="Checking…">
            <p className="text-sm text-amber-300">
              {waiting.length} reward{waiting.length === 1 ? " is" : "s are"} waiting for new codes from the
              shop.
            </p>
          </ActionForm>
        )}
      </section>

      {!!shop?.length && (
        <section className={card} aria-labelledby="shop">
          <h2 id="shop" className="text-xl font-bold">
            Spend your coins
          </h2>
          <p className="text-sm text-cream/60">
            Unlock discount codes from partner shops. Character outfits are coming later.
          </p>
          <ul className="grid gap-3 sm:grid-cols-2">
            {shop.map((r) => (
              <li key={r.id} className="flex flex-col gap-2 rounded-md bg-cream/5 p-3">
                <p className="font-semibold">{r.title}</p>
                <p className="text-sm text-cream/60">{r.retailers?.name}</p>
                {r.details && <p className="text-xs text-cream/60">{r.details}</p>}
                {owned.has(r.title) ? (
                  <p className="text-sm text-brand-300">✓ Unlocked: see Your rewards</p>
                ) : (
                  <ActionForm
                    action={buyReward}
                    submit={`Unlock for ${r.coin_price} coins`}
                    pendingLabel="Unlocking…"
                  >
                    <input type="hidden" name="reward" value={r.id} />
                  </ActionForm>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}

      {!!shop?.length && (
        <section className={card} aria-labelledby="shop">
          <h2 id="shop" className="text-xl font-bold">
            Spend your coins
          </h2>
          <p className="text-sm text-cream/60">
            Unlock discount codes from partner shops. Character outfits are coming later.
          </p>
          <ul className="grid gap-3 sm:grid-cols-2">
            {shop.map((r) => (
              <li key={r.id} className="flex flex-col gap-2 rounded-md bg-cream/5 p-3">
                <p className="font-semibold">{r.title}</p>
                <p className="text-sm text-cream/60">{r.retailers?.name}</p>
                {r.details && <p className="text-xs text-cream/60">{r.details}</p>}
                {owned.has(r.title) ? (
                  <p className="text-sm text-brand-300">✓ Unlocked: see Your rewards</p>
                ) : (
                  <ActionForm
                    action={buyReward}
                    submit={`Unlock for ${r.coin_price} coins`}
                    pendingLabel="Unlocking…"
                  >
                    <input type="hidden" name="reward" value={r.id} />
                  </ActionForm>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}

export default function RewardsPage() {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-5 px-4 py-10">
      <Link href="/me" className="text-sm text-cream/60 hover:text-cream">
        ← Profile
      </Link>
      <h1 className="text-4xl">Rewards</h1>
      <Suspense fallback={<p className="text-cream/60">Loading…</p>}>
        <Rewards />
      </Suspense>
    </main>
  );
}
